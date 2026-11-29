"""Historical facts from saved fills and broker ledgers, with Decimal arithmetic.

Each broker is calculated on its own first. Two ledgers cannot be merged row by
row (each has its own running balance), so the combined view adds up finished
per-broker facts instead.
"""
from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace

from app.core import trading
from app.schemas.trading import BrokerSummary, HistoryDashboard, LedgerEntry, PerformanceDay, Trade, TradePage


def amount(value):
    return Decimal(str(value or 0))


def trade_day(t):
    return datetime.fromisoformat(t["traded_at"].replace("Z", "+00:00")).astimezone(trading.IST).date().isoformat()


def broker_of(row):
    return row.get("broker") or "zerodha"


def read_ledger(owner, year, view="all"):
    rows, offset = [], 0
    while True:
        batch = trading.execute(trading.scoped(trading.supabase_admin.table("trading_ledger").select("*")
            .eq("owner_email", owner), view).gte("posting_date", f"{year}-01-01")
            .lt("posting_date", f"{year+1}-01-01").order("posting_date")
            .order("source_sequence").order("entry_id").range(offset, offset+499))
        rows.extend(batch)
        if len(batch) < 500:
            return rows
        offset += 500


def history(owner, year, view="all"):
    trades = trading.read_trades(owner, year, view)
    ledger = read_ledger(owner, year, view)
    imports = trading.execute(trading.scoped(trading.supabase_admin.table("trading_imports")
        .select("broker,kind,row_count,date_from,date_to,imported_at").eq("owner_email", owner), view)
        .order("imported_at", desc=True).limit(500))
    years = {datetime.now(trading.IST).year, year}
    for r in imports:
        years.update(range(int(r["date_from"][:4]), int(r["date_to"][:4])+1))
    for table, column in (("trading_trades", "traded_at"), ("trading_ledger", "posting_date")):
        first = trading.first_year(owner, view, table, column)
        if first:
            years.update(range(first, datetime.now(trading.IST).year + 1))
    return calculate_history(trades, ledger, year, sorted(years, reverse=True), imports, view)


def broker_facts(trades, ledger):
    """One account's daily results, funding, and balances, exactly as reported."""
    daily, contracts = {}, defaultdict(lambda: {"units": 0, "cashflow": Decimal(0), "fills": 0})
    day_charges, uncharged, breakdown, charged = defaultdict(Decimal), set(), defaultdict(Decimal), 0
    for t in trades:
        day = trade_day(t)
        d = daily.setdefault(day, PerformanceDay(date=day))
        d.fills += 1
        if t.get("charges") is None:
            uncharged.add(day)
        else:
            charged += 1
            day_charges[day] += amount(t["charges"])
            for name, value in (t.get("charges_detail") or {}).items():
                breakdown[name] += amount(value)
        cash = amount(t["price"]) * t["quantity"]
        field = "buy_value" if t["side"] == "BUY" else "sell_value"
        setattr(d, field, trading.money(amount(getattr(d, field)) + cash))
        if t.get("segment") == "FO" or t["exchange"] in ("NFO", "BFO"):
            contract = contracts[(day, t["exchange"], t["symbol"])]
            contract["units"] += t["quantity"] * (1 if t["side"] == "BUY" else -1)
            contract["cashflow"] += cash * (-1 if t["side"] == "BUY" else 1)
            contract["fills"] += 1
    day_contracts, symbols, incomplete = defaultdict(list), {}, set()
    for (day, exchange, symbol), c in contracts.items():
        day_contracts[day].append(c)
        if c["units"] == 0:
            s = symbols.setdefault((exchange, symbol), {"exchange": exchange, "symbol": symbol, "fills": 0, "gross_pnl": Decimal(0)})
            s["fills"] += c["fills"]
            s["gross_pnl"] += c["cashflow"]
    for day, groups in day_contracts.items():
        if all(c["units"] == 0 for c in groups):
            daily[day].gross_pnl = trading.money(sum(c["cashflow"] for c in groups))
        else:
            incomplete.add(day)
    # A day's itemized charges are shown only when every fill that day has them.
    for day, value in day_charges.items():
        if day not in uncharged:
            daily[day].charges = trading.money(value)

    f = SimpleNamespace(daily=daily, symbols=symbols, incomplete=incomplete, fills=len(trades),
                        charged_fills=charged, charges=sum(day_charges.values(), Decimal(0)), breakdown=breakdown,
                        ledger=ledger, settlements=defaultdict(Decimal), deposits=Decimal(0),
                        withdrawals=Decimal(0), other=Decimal(0), opening=None, closing=None, as_of=None)
    for e in ledger:
        d = daily.setdefault(e["posting_date"], PerformanceDay(date=e["posting_date"]))
        change = amount(e["credit"]) - amount(e["debit"])
        if e["category"] == "deposit":
            f.deposits += change
        elif e["category"] == "withdrawal":
            f.withdrawals -= change
        elif e["category"] == "fo_settlement":
            f.settlements[e["posting_date"]] += change
        else:
            f.other += change
        d.ledger_balance = trading.money(e["balance"])
    for day, value in f.settlements.items():
        daily[day].net_settlement = trading.money(value)
    if ledger:
        first, last = ledger[0], ledger[-1]
        f.opening = amount(first["balance"]) - amount(first["credit"]) + amount(first["debit"])
        f.closing, f.as_of = amount(last["balance"]), last["posting_date"]

    gross_days = [d for d in daily.values() if d.gross_pnl is not None]
    f.gross = sum((amount(d.gross_pnl) for d in gross_days), Decimal(0)) if gross_days else None
    f.net = sum(f.settlements.values(), Decimal(0)) if f.settlements else None
    matched = [d for d in daily.values() if d.gross_pnl is not None and d.net_settlement is not None]
    f.costs = sum((amount(d.gross_pnl) - f.settlements[d.date] for d in matched), Decimal(0)) if matched else None
    return f


def merge_days(parts):
    """Combine accounts day by day. A day's combined result exists only when every
    account that traded that day has one; otherwise it stays pending."""
    if len(parts) == 1:
        return parts[0].daily, dict(parts[0].settlements)
    daily, settlements = {}, {}
    balances = [None] * len(parts)
    with_ledger = [i for i, f in enumerate(parts) if f.ledger]
    for day in sorted(set().union(*(f.daily for f in parts))):
        entries = [(i, f, f.daily.get(day)) for i, f in enumerate(parts)]
        present = [(i, f, d) for i, f, d in entries if d is not None]
        merged = PerformanceDay(date=day, fills=sum(d.fills for _, _, d in present),
                                buy_value=trading.money(sum(amount(d.buy_value) for _, _, d in present)),
                                sell_value=trading.money(sum(amount(d.sell_value) for _, _, d in present)))
        traded = [d for _, _, d in present if d.fills]
        if traded and all(d.charges is not None for d in traded):
            merged.charges = trading.money(sum(amount(d.charges) for d in traded))
        traded_fo = [d for _, f, d in present if d.gross_pnl is not None or day in f.incomplete]
        if traded_fo and all(d.gross_pnl is not None for d in traded_fo):
            merged.gross_pnl = trading.money(sum(amount(d.gross_pnl) for d in traded_fo))
        relevant = [(f, d) for _, f, d in present if d.fills or d.net_settlement is not None]
        if relevant and all(d.net_settlement is not None for _, d in relevant):
            settlements[day] = sum((f.settlements[day] for f, _ in relevant), Decimal(0))
            merged.net_settlement = trading.money(settlements[day])
        for i, _, d in present:
            if d.ledger_balance is not None:
                balances[i] = amount(d.ledger_balance)
        if with_ledger and all(balances[i] is not None for i in with_ledger) and any(d.ledger_balance is not None for _, _, d in present):
            merged.ledger_balance = trading.money(sum(balances[i] for i in with_ledger))
        daily[day] = merged
    return daily, settlements


def summary(broker, f):
    result = BrokerSummary(broker=broker, label=trading.BROKERS[broker])
    if f is None:
        return result
    result.fills = f.fills
    result.gross_pnl = trading.money(f.gross) if f.gross is not None else None
    result.net_settlements = trading.money(f.net) if f.net is not None else None
    result.costs_and_adjustments = trading.money(f.costs) if f.costs is not None else None
    result.charges_paid = trading.money(f.charges) if f.charged_fills else None
    if f.ledger:
        result.deposits, result.withdrawals = trading.money(f.deposits), trading.money(f.withdrawals)
        result.net_funding = trading.money(f.deposits - f.withdrawals)
        result.closing_balance, result.ledger_as_of = trading.money(f.closing), f.as_of
    return result


def calculate_history(trades, ledger, year, years=None, imports=None, view="all"):
    result = HistoryDashboard(year=year, broker=view, available_years=years or [year], imports=imports or [])
    trades_by, ledger_by = defaultdict(list), defaultdict(list)
    for t in trades:
        trades_by[broker_of(t)].append(t)
    for e in ledger:
        ledger_by[broker_of(e)].append(e)
    present = [b for b in trading.BROKERS if b in trades_by or b in ledger_by]
    facts = {b: broker_facts(trades_by[b], ledger_by[b]) for b in present}
    parts = [facts[b] for b in present]
    result.by_broker = [summary(b, facts.get(b)) for b in trading.view_brokers(view)]
    if not parts:
        return result

    daily, settlements = merge_days(parts)
    result.daily = sorted(daily.values(), key=lambda d: d.date)
    result.fill_count = sum(f.fills for f in parts)
    result.active_days = sum(d.fills > 0 for d in result.daily)
    result.incomplete_days = len(set().union(*(f.incomplete for f in parts)))
    funded = [f for f in parts if f.ledger]
    if funded:
        deposits = sum((f.deposits for f in funded), Decimal(0))
        withdrawals = sum((f.withdrawals for f in funded), Decimal(0))
        result.deposits, result.withdrawals = trading.money(deposits), trading.money(withdrawals)
        result.net_funding = trading.money(deposits-withdrawals)
        result.other_ledger_change = trading.money(sum((f.other for f in funded), Decimal(0)))
        result.opening_balance = trading.money(sum((f.opening for f in funded), Decimal(0)))
        result.closing_balance = trading.money(sum((f.closing for f in funded), Decimal(0)))
        # The combined balance is complete only through the oldest statement date.
        result.ledger_as_of = min(f.as_of for f in funded)
        rows = sorted((e for f in funded for e in f.ledger), key=lambda e: (
            e["posting_date"], list(trading.BROKERS).index(broker_of(e)), e.get("source_sequence") or 0, e["entry_id"]))
        result.ledger = [LedgerEntry(**{**e, "broker": broker_of(e)}) for e in reversed(rows)]
    if result.daily:
        result.date_from, result.date_to = result.daily[0].date, result.daily[-1].date

    net = gross = peak = drawdown = Decimal(0)
    net_days = 0
    monthly = {}
    for d in result.daily:
        if d.gross_pnl is not None:
            gross += amount(d.gross_pnl)
            d.cumulative_gross = trading.money(gross)
        if d.net_settlement is not None:
            net += settlements[d.date]
            d.cumulative_net = trading.money(net)
            net_days += 1
            peak = max(peak, net)
            drawdown = max(drawdown, peak-net)
            result.winning_days += d.net_settlement > 0
            result.losing_days += d.net_settlement < 0
            result.flat_days += d.net_settlement == 0
        if d.gross_pnl is not None and d.net_settlement is not None:
            d.costs_and_adjustments = trading.money(amount(d.gross_pnl) - settlements[d.date])
        month = monthly.setdefault(d.date[:7], {"month": d.date[:7], "fills": 0, "gross_pnl": None, "net_settlement": None})
        month["fills"] += d.fills
        for field in ("gross_pnl", "net_settlement"):
            value = getattr(d, field)
            if value is not None:
                month[field] = amount(month[field]) + (settlements[d.date] if field == "net_settlement" else amount(value))
    # Headline totals add each account in full, so they match every statement
    # even while one account's latest day is still pending.
    with_gross = [f.gross for f in parts if f.gross is not None]
    with_net = [f.net for f in parts if f.net is not None]
    with_costs = [f.costs for f in parts if f.costs is not None]
    result.gross_pnl = trading.money(sum(with_gross, Decimal(0))) if with_gross else None
    result.net_settlements = trading.money(sum(with_net, Decimal(0))) if with_net else None
    result.costs_and_adjustments = trading.money(sum(with_costs, Decimal(0))) if with_costs else None
    result.max_drawdown = trading.money(drawdown) if net_days else None
    itemized = [f for f in parts if f.charged_fills]
    if itemized:
        result.charged_fills = sum(f.charged_fills for f in itemized)
        result.charges_paid = trading.money(sum((f.charges for f in itemized), Decimal(0)))
        names = defaultdict(Decimal)
        for f in itemized:
            for name, value in f.breakdown.items():
                names[name] += value
        result.charges_breakdown = {name: trading.money(value) for name, value in names.items()}
    result.monthly = [{**m, **{f: trading.money(m[f]) if m[f] is not None else None
                             for f in ("gross_pnl", "net_settlement")}}
                      for m in sorted(monthly.values(), key=lambda m: m["month"])]
    instruments = {}
    for f in parts:
        for key, s in f.symbols.items():
            merged = instruments.setdefault(key, {"exchange": s["exchange"], "symbol": s["symbol"], "fills": 0, "gross_pnl": Decimal(0)})
            merged["fills"] += s["fills"]
            merged["gross_pnl"] += s["gross_pnl"]
    result.instruments = [{**s, "gross_pnl": trading.money(s["gross_pnl"])}
                          for s in sorted(instruments.values(), key=lambda s: abs(s["gross_pnl"]), reverse=True)]
    return result


def trade_page(owner, year, page, page_size, day=None, symbol=None, side=None, view="all"):
    rows = trading.read_trades(owner, year, view)
    if day:
        rows = [t for t in rows if trade_day(t) == day]
    if symbol:
        rows = [t for t in rows if symbol.upper() in t["symbol"].upper()]
    if side:
        rows = [t for t in rows if t["side"] == side]
    start = (page-1)*page_size
    return TradePage(rows=[Trade(**t) for t in rows[start:start+page_size]], total=len(rows), page=page, page_size=page_size)
