"""Shared private trading storage plus Kite (Zerodha) reads. No order-writing methods.

Dhan reads live in trading_dhan.py and reuse the storage helpers here.
"""
import asyncio
import hashlib
import secrets
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from jose import JWTError, jwt
from postgrest.exceptions import APIError

from app.core.config import settings
from app.core.supabase import supabase_admin
from app.schemas.trading import (BrokerStatus, Holding, Position, Totals, Trade,
                                 TradingDashboard, TradingDay)

IST = timezone(timedelta(hours=5, minutes=30))
KITE_ROOT = "https://api.kite.trade"
BROKERS = {"zerodha": "Zerodha", "dhan": "Dhan"}
TRADE_KEY = "owner_email,broker,exchange,trade_date,trade_id"


def configured():
    """Kite is configured. Kept under this name for existing callers."""
    return all((settings.KITE_API_KEY, settings.KITE_API_SECRET,
                settings.KITE_REDIRECT_URL, settings.TRADING_ENCRYPTION_KEY))


def dhan_configured():
    return all((settings.DHAN_CLIENT_ID, settings.DHAN_API_KEY,
                settings.DHAN_API_SECRET, settings.TRADING_ENCRYPTION_KEY))


def broker_configured(broker):
    return configured() if broker == "zerodha" else dhan_configured()


def view_brokers(view):
    return list(BROKERS) if view == "all" else [view]


def cipher():
    try:
        return Fernet(settings.TRADING_ENCRYPTION_KEY.encode())
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(503, "The trading encryption key needs to be configured on the server.")


def require_config():
    if not configured():
        raise HTTPException(503, "Trading connection setup is incomplete. Follow backend/TRADING.md.")
    return cipher()


def execute(query):
    try:
        return query.execute().data or []
    except (APIError, httpx.HTTPError):
        raise HTTPException(503, "Trading storage is unavailable. Check the migrations and server configuration.")


def scoped(query, view):
    """Limit a query to one broker; the combined view reads every broker."""
    return query if view == "all" else query.eq("broker", view)


def connection(owner, broker="zerodha"):
    rows = execute(supabase_admin.table("trading_connections").select("*")
                   .eq("owner_email", owner).eq("broker", broker).limit(1))
    return rows[0] if rows else None


def connections(owner):
    rows = execute(supabase_admin.table("trading_connections").select("*").eq("owner_email", owner))
    return {r["broker"]: r for r in rows}


def update_connection(owner, values, broker="zerodha"):
    execute(supabase_admin.table("trading_connections").update(values)
            .eq("owner_email", owner).eq("broker", broker))


def parse_time(value):
    if not value:
        return None
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def session_expired(row, now=None):
    expires = parse_time(row.get("token_expires_at")) if row else None
    return bool(expires and expires <= (now or datetime.now(timezone.utc)))


def recently_synced(row, now):
    last = parse_time(row.get("synced_at"))
    return bool(last and now - last < timedelta(seconds=55))


def broker_status(broker, row):
    status = BrokerStatus(broker=broker, label=BROKERS[broker], configured=broker_configured(broker))
    if not row:
        return status
    expired = session_expired(row)
    status.needs_reconnect = bool(row.get("needs_reconnect")) or (expired and bool(row.get("access_token_encrypted")))
    status.connected = bool(row.get("access_token_encrypted")) and not status.needs_reconnect
    status.synced_at = row.get("synced_at")
    status.session_expires_at = row.get("token_expires_at")
    status.history_synced_at = row.get("history_synced_at")
    return status


def unconfigured_statuses():
    return [BrokerStatus(broker=b, label=label, configured=broker_configured(b)) for b, label in BROKERS.items()]


def money(value):
    return float(Decimal(str(value or 0)).quantize(Decimal("0.01")))


def save_trades(owner, trades):
    """Upsert normalized fills. Duplicate keys in one payload would abort the batch.

    A fill without itemized charges leaves the charge columns out entirely, so a
    trade-book copy of a fill never erases charges saved from trade history.
    """
    unique = {}
    for t in trades:
        row = {"owner_email": owner, **t.model_dump(exclude=None if t.charges is not None else {"charges", "charges_detail"})}
        day = datetime.fromisoformat(row["traded_at"]).astimezone(IST).date().isoformat()
        key = (row["broker"], row["exchange"], day, row["trade_id"])
        if "charges" not in row and "charges" in unique.get(key, {}):
            continue
        unique[key] = row
    groups = defaultdict(list)
    for row in unique.values():
        groups["charges" in row].append(row)  # PostgREST needs the same keys in a batch
    for rows in groups.values():
        for start in range(0, len(rows), 500):
            execute(supabase_admin.table("trading_trades").upsert(rows[start:start + 500], on_conflict=TRADE_KEY))


def save_snapshot(owner, broker, now, holdings, positions, totals):
    execute(supabase_admin.table("trading_days").upsert({
        "owner_email": owner, "broker": broker, "date": now.astimezone(IST).date().isoformat(),
        "captured_at": now.isoformat(), "totals": totals.model_dump(),
        "holdings": [h.model_dump() for h in holdings],
        "positions": [p.model_dump() for p in positions],
    }, on_conflict="owner_email,broker,date"))


async def kite_request(client, path, token=None, data=None):
    headers = {"X-Kite-Version": "3"}
    if token:
        headers["Authorization"] = f"token {settings.KITE_API_KEY}:{token}"
    try:
        response = await client.request("POST" if data else "GET", f"{KITE_ROOT}{path}",
                                        headers=headers, data=data)
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Kite is unavailable. Your saved records are still available.")
    if response.status_code in (401, 403) or payload.get("error_type") == "TokenException":
        # Use 409 so the frontend does not confuse a Kite expiry with admin expiry.
        raise HTTPException(409, "Your Kite session expired. Reconnect to continue syncing.")
    if response.status_code == 429:
        raise HTTPException(429, "Kite's request limit was reached. Try again in a minute.")
    if response.is_error or payload.get("status") != "success":
        raise HTTPException(502, "Kite could not complete the read. Try again later.")
    return payload["data"]


def begin_login(owner):
    require_config()
    nonce = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    execute(supabase_admin.table("trading_connections").upsert({
        "owner_email": owner, "broker": "zerodha",
        "login_nonce_hash": hashlib.sha256(nonce.encode()).hexdigest(),
        "login_expires_at": expires.isoformat(),
    }, on_conflict="owner_email,broker"))
    state = jwt.encode({"sub": owner, "nonce": nonce, "exp": expires},
                       settings.SECRET_KEY + ":kite-state", algorithm="HS256")
    params = urlencode({"v": "3", "api_key": settings.KITE_API_KEY,
                        "redirect_params": urlencode({"state": state})})
    return "https://kite.zerodha.com/connect/login?" + params


async def finish_login(request_token, state):
    fernet = require_config()
    try:
        payload = jwt.decode(state, settings.SECRET_KEY + ":kite-state", algorithms=["HS256"])
        owner, nonce = payload["sub"], payload["nonce"]
        if owner != settings.ADMIN_EMAIL:
            raise ValueError("wrong owner")
    except (JWTError, KeyError, ValueError):
        raise HTTPException(400, "This connection link expired. Start again from Trading.")

    # Compare-and-clear makes the callback single-use across server instances.
    used = execute(supabase_admin.table("trading_connections")
                   .update({"login_nonce_hash": None, "login_expires_at": None})
                   .eq("owner_email", owner).eq("broker", "zerodha")
                   .eq("login_nonce_hash", hashlib.sha256(nonce.encode()).hexdigest()))
    if not used:
        raise HTTPException(400, "This connection link was already used. Start again from Trading.")
    checksum = hashlib.sha256(
        f"{settings.KITE_API_KEY}{request_token}{settings.KITE_API_SECRET}".encode()
    ).hexdigest()
    async with httpx.AsyncClient(timeout=20) as client:
        session = await kite_request(client, "/session/token", data={
            "api_key": settings.KITE_API_KEY, "request_token": request_token, "checksum": checksum,
        })
    update_connection(owner, {
        "access_token_encrypted": fernet.encrypt(session["access_token"].encode()).decode(),
        "connected_at": datetime.now(timezone.utc).isoformat(), "needs_reconnect": False,
    })


def normalize_portfolio(raw_holdings, raw_positions, margins):
    holdings = []
    for row in raw_holdings:
        quantity = int(row.get("quantity", 0)) + int(row.get("t1_quantity", 0))
        if quantity <= 0:
            continue
        average = Decimal(str(row.get("average_price") or 0))
        price = Decimal(str(row.get("last_price") or 0))
        cost, value = average * quantity, price * quantity
        holdings.append(Holding(symbol=row["tradingsymbol"], exchange=row["exchange"],
                                quantity=quantity, average_price=money(average),
                                last_price=money(price), invested=money(cost),
                                value=money(value), pnl=money(value - cost)))
    positions = [Position(symbol=row["tradingsymbol"], exchange=row["exchange"],
                          product=row["product"], quantity=row["quantity"], pnl=money(row.get("pnl")))
                 for row in raw_positions.get("net", [])]
    invested = sum(Decimal(str(h.invested)) for h in holdings)
    value = sum(Decimal(str(h.value)) for h in holdings)
    equity = margins.get("equity", {})
    totals = Totals(invested=money(invested), holdings_value=money(value),
                    unrealized_pnl=money(value - invested),
                    return_percent=money((value - invested) / invested * 100) if invested else None,
                    available_margin=money(equity.get("net")),
                    cash=money(equity.get("available", {}).get("cash")),
                    used_margin=money(equity.get("utilised", {}).get("debits")),
                    positions_pnl=money(sum(p.pnl for p in positions)))
    return sorted(holdings, key=lambda h: h.value, reverse=True), positions, totals


def normalize_trade(row):
    # Kite exchange timestamps are Indian Standard Time, without an offset.
    timestamp = datetime.fromisoformat(row["fill_timestamp"])
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=IST)
    return Trade(trade_id=str(row["trade_id"]), order_id=str(row["order_id"]),
                 exchange=row["exchange"], symbol=row["tradingsymbol"],
                 side=row["transaction_type"], quantity=row["quantity"],
                 price=money(row["average_price"]), traded_at=timestamp.isoformat(),
                 segment="FO" if row["exchange"] in ("NFO", "BFO") else "EQ")


async def sync(owner):
    fernet = require_config()
    row = connection(owner)
    if not row or not row.get("access_token_encrypted") or row.get("needs_reconnect"):
        raise HTTPException(409, "Connect your Kite account before syncing.")
    now = datetime.now(timezone.utc)
    if recently_synced(row, now):
        return
    try:
        token = fernet.decrypt(row["access_token_encrypted"].encode()).decode()
    except InvalidToken:
        raise HTTPException(503, "The saved session cannot be decrypted. Check the encryption key, then reconnect.")
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            raw_holdings, raw_positions, margins, raw_trades = await asyncio.gather(
                kite_request(client, "/portfolio/holdings", token),
                kite_request(client, "/portfolio/positions", token),
                kite_request(client, "/user/margins", token),
                kite_request(client, "/trades", token),
            )
    except HTTPException as exc:
        if exc.status_code == 409:
            update_connection(owner, {"needs_reconnect": True, "access_token_encrypted": None})
        raise
    holdings, positions, totals = normalize_portfolio(raw_holdings, raw_positions, margins)
    # Fills are deduplicated by their exchange ID on every sync, not by order.
    save_trades(owner, [normalize_trade(t) for t in raw_trades])
    save_snapshot(owner, "zerodha", now, holdings, positions, totals)
    update_connection(owner, {"synced_at": now.isoformat()})


def combine_totals(items):
    if len(items) == 1:
        return items[0]
    total = {field: sum(Decimal(str(getattr(t, field))) for t in items)
             for field in ("invested", "holdings_value", "unrealized_pnl", "available_margin",
                           "cash", "used_margin", "positions_pnl")}
    invested, value = total["invested"], total["holdings_value"]
    return Totals(**{k: money(v) for k, v in total.items()},
                  return_percent=money((value - invested) / invested * 100) if invested else None)


def dashboard(owner, year, view="all"):
    brokers = view_brokers(view)
    rows = connections(owner)
    statuses = [broker_status(b, rows.get(b)) for b in BROKERS]
    shown = [s for s in statuses if s.broker in brokers]
    result = TradingDashboard(configured=any(s.configured for s in shown), broker=view, brokers=statuses)
    result.connected = any(s.connected for s in shown)
    result.needs_reconnect = any(s.needs_reconnect for s in shown)
    synced = [s.synced_at for s in shown if s.synced_at]
    result.synced_at = max(synced) if synced else None
    if not any(b in rows for b in brokers):
        return result

    snapshots = []
    for broker in brokers:
        latest = execute(supabase_admin.table("trading_days").select("totals,holdings,positions")
                         .eq("owner_email", owner).eq("broker", broker)
                         .order("date", desc=True).limit(1))
        if latest:
            snapshots.append((broker, latest[0]))
    if snapshots:
        result.totals = combine_totals([Totals(**s["totals"]) for _, s in snapshots])
        result.holdings = sorted([Holding(**{**h, "broker": b}) for b, s in snapshots for h in s["holdings"]],
                                 key=lambda h: h.value, reverse=True)
        result.positions = [Position(**{**p, "broker": b}) for b, s in snapshots for p in s["positions"]]

    days = execute(scoped(supabase_admin.table("trading_days").select("broker,date,captured_at,totals")
                          .eq("owner_email", owner), view)
                   .gte("date", f"{year}-01-01").lt("date", f"{year + 1}-01-01")
                   .order("date").limit(800))
    by_date, captured_by = defaultdict(dict), {d["broker"] for d in days}
    for d in days:
        by_date[d["date"]][d["broker"]] = d
    activity = {}
    for day, entries in by_date.items():
        # A combined value needs every broker's snapshot that day, or it would dip.
        complete = set(entries) == captured_by
        total = lambda field: money(sum(Decimal(str(e["totals"][field])) for e in entries.values()))
        activity[day] = TradingDay(date=day, trade_count=0, buy_value=0, sell_value=0,
                                   holdings_value=total("holdings_value") if complete else None,
                                   invested=total("invested") if complete else None,
                                   captured_at=max(e["captured_at"] for e in entries.values()))
    all_trades = read_trades(owner, year, view)
    for t in all_trades:
        day = datetime.fromisoformat(t["traded_at"].replace("Z", "+00:00")).astimezone(IST).date().isoformat()
        entry = activity.setdefault(day, TradingDay(date=day, trade_count=0, buy_value=0, sell_value=0))
        entry.trade_count += 1
        field = "buy_value" if t["side"] == "BUY" else "sell_value"
        setattr(entry, field, money(Decimal(str(getattr(entry, field))) +
                                    Decimal(str(t["price"])) * t["quantity"]))
    result.activity = sorted(activity.values(), key=lambda d: d.date)
    result.trades = [Trade(**t) for t in all_trades[:100]]
    return result


def read_trades(owner, year, view="all"):
    # PostgREST defaults to 1000 rows. Page explicitly so active days aren't lost.
    all_trades = []
    offset = 0
    while True:
        batch = execute(scoped(supabase_admin.table("trading_trades")
                               .select("trade_id,order_id,exchange,symbol,side,quantity,price,traded_at,segment,source,broker,charges,charges_detail")
                               .eq("owner_email", owner), view)
                        .gte("traded_at", f"{year}-01-01T00:00:00+05:30")
                        .lt("traded_at", f"{year + 1}-01-01T00:00:00+05:30")
                        .order("traded_at", desc=True).order("broker").order("exchange").order("trade_id")
                        .range(offset, offset + 499))
        all_trades.extend(batch)
        if len(batch) < 500:
            break
        offset += 500
    return all_trades


def first_year(owner, view, table, column):
    rows = execute(scoped(supabase_admin.table(table).select(column).eq("owner_email", owner), view)
                   .order(column).limit(1))
    return int(str(rows[0][column])[:4]) if rows and rows[0].get(column) else None
