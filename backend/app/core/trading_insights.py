"""Round trips for behaviour analysis.

A round trip is one flat-to-flat cycle in a single contract on a single day: it
opens when the position leaves zero and ends when it is back at zero. That is the
unit a scalper thinks in, rather than single fills or whole days. A fill that
flips the position (long to short) is split: the part that reaches zero closes
the trip and the rest opens the next one.

Charges: Dhan itemizes them on every fill, so its trips carry exact charges.
Zerodha only reports a day's settlement, so the day's gap between trade results
and settlement is shared across that day's orders (brokerage is charged per
order). Days still waiting for a statement use the account's average per order.
Both of those are marked as estimates.
"""
from collections import defaultdict
from datetime import datetime
from decimal import Decimal

from app.core import trading, trading_history
from app.core.trading_history import amount, broker_of, trade_day
from app.schemas.trading import InsightsDashboard, RoundTrip


def fill_time(t):
    return datetime.fromisoformat(t["traded_at"].replace("Z", "+00:00")).astimezone(trading.IST)


def is_fo(t):
    return t.get("segment") == "FO" or t["exchange"] in ("NFO", "BFO")


def order_key(t):
    return t.get("order_id") or t["trade_id"]


def order_cost_rates(trades, ledger):
    """Charges per F&O order for each settled day, plus the account's average."""
    facts = trading_history.broker_facts(trades, ledger)
    orders = defaultdict(set)
    for t in trades:
        if is_fo(t):
            orders[trade_day(t)].add(order_key(t))
    rates, total, count = {}, Decimal(0), 0
    for day, d in facts.daily.items():
        if d.gross_pnl is None or d.net_settlement is None or not orders[day]:
            continue
        cost = amount(d.gross_pnl) - amount(d.net_settlement)
        rates[day] = cost / len(orders[day])
        total += cost
        count += len(orders[day])
    return rates, (total / count if count else None)


def make_trip(broker, day, exchange, symbol, legs, rates, fallback):
    first, last = legs[0][0], legs[-1][0]
    long = first["side"] == "BUY"
    value = {"BUY": Decimal(0), "SELL": Decimal(0)}
    units = {"BUY": 0, "SELL": 0}
    position = peak = 0
    for t, qty in legs:
        value[t["side"]] += amount(t["price"]) * qty
        units[t["side"]] += qty
        position += qty if t["side"] == "BUY" else -qty
        peak = max(peak, abs(position))
    opening, closing = ("BUY", "SELL") if long else ("SELL", "BUY")
    gross = value["SELL"] - value["BUY"]
    orders = len({order_key(t) for t, _ in legs})
    if all(t.get("charges") is not None for t, _ in legs):
        charges, estimated = sum((amount(t["charges"]) * qty / t["quantity"] for t, qty in legs), Decimal(0)), False
    else:
        rate = rates.get(day, fallback)
        charges, estimated = (rate * orders if rate is not None else None), True
    opened, closed = fill_time(first), fill_time(last)
    return RoundTrip(
        broker=broker, exchange=exchange, symbol=symbol, day=day,
        opened_at=opened.isoformat(), closed_at=closed.isoformat(),
        hold_seconds=int((closed - opened).total_seconds()),
        direction="long" if long else "short", quantity=units["BUY"], max_position=peak,
        entry_price=trading.money(value[opening] / units[opening]),
        exit_price=trading.money(value[closing] / units[closing]),
        fills=len({t["trade_id"] for t, _ in legs}), orders=orders, gross=trading.money(gross),
        charges=trading.money(charges) if charges is not None else None, charges_estimated=estimated and charges is not None,
        net=trading.money(gross - charges) if charges is not None else None)


def build_trips(trades, ledger, broker):
    """One account's round trips, and how many contract-days never got back to flat."""
    rates, fallback = order_cost_rates(trades, ledger)
    groups = defaultdict(list)
    for t in trades:
        if is_fo(t):
            groups[(trade_day(t), t["exchange"], t["symbol"])].append(t)
    trips, unclosed = [], 0
    for (day, exchange, symbol), fills in sorted(groups.items()):
        fills.sort(key=lambda t: (fill_time(t), t["trade_id"]))
        position, legs = 0, []
        for t in fills:
            remaining, sign = t["quantity"], 1 if t["side"] == "BUY" else -1
            while remaining:
                closing = position and (position > 0) != (sign > 0)
                take = min(remaining, abs(position)) if closing else remaining
                legs.append((t, take))
                position += sign * take
                remaining -= take
                if position == 0:
                    trips.append(make_trip(broker, day, exchange, symbol, legs, rates, fallback))
                    legs = []
        if legs:
            unclosed += 1
    return trips, unclosed


def calculate_insights(trades, ledger, year, view="all"):
    trades_by, ledger_by = defaultdict(list), defaultdict(list)
    for t in trades:
        trades_by[broker_of(t)].append(t)
    for e in ledger:
        ledger_by[broker_of(e)].append(e)
    trips, unclosed = [], 0
    for broker in trading.BROKERS:
        if trades_by[broker]:
            found, open_days = build_trips(trades_by[broker], ledger_by[broker], broker)
            trips += found
            unclosed += open_days
    trips.sort(key=lambda r: (r.opened_at, r.broker, r.symbol))
    return InsightsDashboard(year=year, broker=view, trips=trips, unclosed=unclosed)


def insights(owner, year, view="all"):
    trades = trading.read_trades(owner, year, view)
    ledger = trading_history.read_ledger(owner, year, view)
    return calculate_insights(trades, ledger, year, view)
