"""Private Dhan reads through DhanHQ v2. No order-writing methods.

Login uses Dhan's API-key consent flow: the backend asks for a consent id, the
owner signs in on Dhan's page, and Dhan redirects to the registered URL with a
one-time tokenId that the backend exchanges for a 24-hour access token.
Unlike Kite, Dhan also serves dated trade history and the funds ledger, so the
history fills itself without Console-style report imports.
"""
import asyncio
import hashlib
import json
import secrets
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from urllib.parse import urlencode

import httpx
from cryptography.fernet import InvalidToken
from fastapi import HTTPException

from app.core import trading
from app.core.config import settings
from app.schemas.trading import Holding, Position, Totals, Trade

BROKER = "dhan"
AUTH_ROOT = "https://auth.dhan.co"
API_ROOT = "https://api.dhan.co/v2"
LOGIN_URL = f"{AUTH_ROOT}/login/consentApp-login"
HISTORY_WINDOW_DAYS = 90
HISTORY_REFRESH = timedelta(hours=1)
HISTORY_OVERLAP_DAYS = 3
MAX_HISTORY_PAGES = 100
# Dhan's exchange segments, by name and by the numeric codes in its annexure.
SEGMENTS = {"NSE_EQ": ("NSE", "EQ"), "BSE_EQ": ("BSE", "EQ"), "NSE_FNO": ("NFO", "FO"),
            "BSE_FNO": ("BFO", "FO"), "MCX_COMM": ("MCX", "COM"),
            "NSE_CURRENCY": ("CDS", "CUR"), "BSE_CURRENCY": ("BCD", "CUR")}
SEGMENT_CODES = {1: "NSE_EQ", 2: "NSE_FNO", 3: "NSE_CURRENCY", 4: "BSE_EQ",
                 5: "MCX_COMM", 7: "BSE_CURRENCY", 8: "BSE_FNO"}
# Per-fill charges in Dhan's trade history, by the names the dashboard shows.
CHARGE_FIELDS = {"brokerageCharges": "brokerage", "stt": "stt",
                 "exchangeTransactionCharges": "exchange", "sebiTax": "sebi",
                 "stampDuty": "stamp_duty", "serviceTax": "gst"}


def configured():
    return trading.dhan_configured()


def require_config():
    if not configured():
        raise HTTPException(503, "Dhan setup is incomplete. Add DHAN_CLIENT_ID, DHAN_API_KEY and "
                                 "DHAN_API_SECRET to the backend. See backend/TRADING.md.")
    return trading.cipher()


def number(value, field="amount"):
    text = str(value if value is not None else "0").replace(",", "").strip()
    sign = 1
    if text[-2:].upper() in ("DR", "CR"):
        sign = -1 if text[-2:].upper() == "DR" else 1
        text = text[:-2].strip()
    try:
        result = Decimal(text or "0") * sign
    except InvalidOperation:
        raise HTTPException(502, f"Dhan returned an unexpected {field}. Your saved records are unchanged.")
    if not result.is_finite():
        raise HTTPException(502, f"Dhan returned an unexpected {field}. Your saved records are unchanged.")
    return result


def as_list(payload):
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict) and isinstance(payload.get("data"), list):
        return payload["data"]
    return []


def segment(value):
    if isinstance(value, int) or (isinstance(value, str) and value.isdigit()):
        value = SEGMENT_CODES.get(int(value), str(value))
    name = str(value or "").strip().upper()
    return SEGMENTS.get(name, (name or "UNKNOWN", "UNKNOWN"))


def error_details(payload):
    if not isinstance(payload, dict):
        return "", ""
    return str(payload.get("errorCode") or ""), str(payload.get("errorMessage") or "").lower()


async def auth_request(client, path, params):
    headers = {"app_id": settings.DHAN_API_KEY, "app_secret": settings.DHAN_API_SECRET}
    try:
        response = await client.post(f"{AUTH_ROOT}{path}", params=params, headers=headers)
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Dhan is unavailable. Your saved records are still available.")
    if response.status_code in (401, 403):
        raise HTTPException(502, "Dhan rejected the API key or secret. Check DHAN_API_KEY and DHAN_API_SECRET.")
    if response.is_error or not isinstance(payload, dict):
        raise HTTPException(502, "Dhan could not complete the login step. Start again from Trading.")
    return payload


async def api_request(client, path, token, params=None, empty_ok=False):
    """GET one read-only endpoint. Dhan's own error text is never passed on."""
    headers = {"access-token": token, "client-id": settings.DHAN_CLIENT_ID, "Accept": "application/json"}
    try:
        response = await client.get(f"{API_ROOT}{path}", params=params, headers=headers)
        payload = response.json() if response.content else []
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Dhan is unavailable. Your saved records are still available.")
    if not response.is_error:
        return payload
    code, message = error_details(payload)
    if code == "DH-902":
        raise HTTPException(502, "Dhan refused access to this data. Check that Trading APIs are active on your Dhan account.")
    if response.status_code in (401, 403) or code == "DH-901":
        raise HTTPException(409, "Your Dhan session expired. Reconnect to continue syncing.")
    if response.status_code == 429 or code == "DH-904":
        raise HTTPException(429, "Dhan's request limit was reached. Try again in a minute.")
    # Dhan answers some empty lists (no holdings, no trades in a range) with an error.
    if empty_ok and (code == "DH-907" or any(s in message for s in ("no data", "not found", "no holding", "no record"))):
        return []
    raise HTTPException(502, "Dhan could not complete the read. Try again later.")


async def begin_login(owner):
    require_config()
    async with httpx.AsyncClient(timeout=20) as client:
        payload = await auth_request(client, "/app/generate-consent", {"client_id": settings.DHAN_CLIENT_ID})
    consent = payload.get("consentAppId")
    if not isinstance(consent, str) or not consent or len(consent) > 512:
        raise HTTPException(502, "Dhan did not start a login session. Try again.")
    expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    # Dhan's redirect carries only tokenId, so the pending login is what makes
    # the callback single-use; the client-ID check below makes it owner-only.
    trading.execute(trading.supabase_admin.table("trading_connections").upsert({
        "owner_email": owner, "broker": BROKER,
        "login_nonce_hash": hashlib.sha256(consent.encode()).hexdigest(),
        "login_expires_at": expires.isoformat(),
    }, on_conflict="owner_email,broker"))
    return f"{LOGIN_URL}?{urlencode({'consentAppId': consent})}"


def parse_expiry(value, now):
    try:
        if isinstance(value, (int, float)) or (isinstance(value, str) and value.isdigit()):
            seconds = float(value) / (1000 if float(value) > 1e11 else 1)
            parsed = datetime.fromtimestamp(seconds, timezone.utc)
        else:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=trading.IST)
    except (TypeError, ValueError, OverflowError, OSError):
        return now + timedelta(hours=24)
    # Never trust an expiry in the past or implausibly far away.
    return parsed if now < parsed <= now + timedelta(days=366) else now + timedelta(hours=24)


async def finish_login(token_id):
    fernet = require_config()
    owner = settings.ADMIN_EMAIL
    now = datetime.now(timezone.utc)
    used = trading.execute(trading.supabase_admin.table("trading_connections")
                           .update({"login_nonce_hash": None, "login_expires_at": None})
                           .eq("owner_email", owner).eq("broker", BROKER)
                           .gte("login_expires_at", now.isoformat()))
    if not used:
        raise HTTPException(400, "This Dhan login expired or was already used. Start again from Trading.")
    async with httpx.AsyncClient(timeout=20) as client:
        session = await auth_request(client, "/app/consumeApp-consent", {"tokenId": token_id})
    token = session.get("accessToken")
    client_id = str(session.get("dhanClientId") or "").strip()
    if not isinstance(token, str) or not token or not secrets.compare_digest(client_id, settings.DHAN_CLIENT_ID.strip()):
        raise HTTPException(403, "That Dhan login is not the configured account. Sign in with your own Dhan client ID.")
    trading.update_connection(owner, {
        "access_token_encrypted": fernet.encrypt(token.encode()).decode(),
        "token_expires_at": parse_expiry(session.get("expiryTime"), now).isoformat(),
        "connected_at": now.isoformat(), "needs_reconnect": False,
    }, BROKER)


def normalize_portfolio(raw_holdings, raw_positions, funds):
    holdings = []
    for row in as_list(raw_holdings):
        quantity = int(number(row.get("totalQty"), "holding quantity"))
        if quantity <= 0:
            continue
        average, price = number(row.get("avgCostPrice"), "price"), number(row.get("lastTradedPrice"), "price")
        cost, value = average * quantity, price * quantity
        holdings.append(Holding(broker=BROKER, symbol=str(row.get("tradingSymbol") or row.get("isin") or "Unknown"),
                                exchange=str(row.get("exchange") or "NSE"), quantity=quantity,
                                average_price=trading.money(average), last_price=trading.money(price),
                                invested=trading.money(cost), value=trading.money(value),
                                pnl=trading.money(value - cost)))
    positions = []
    for row in as_list(raw_positions):
        exchange, _ = segment(row.get("exchangeSegment"))
        pnl = number(row.get("realizedProfit"), "profit") + number(row.get("unrealizedProfit"), "profit")
        positions.append(Position(broker=BROKER, symbol=str(row.get("tradingSymbol") or "Unknown"),
                                  exchange=exchange, product=str(row.get("productType") or ""),
                                  quantity=int(number(row.get("netQty"), "position quantity")),
                                  pnl=trading.money(pnl)))
    funds = funds if isinstance(funds, dict) else {}
    invested = sum(Decimal(str(h.invested)) for h in holdings)
    value = sum(Decimal(str(h.value)) for h in holdings)
    # Dhan's documented field name is misspelled; accept the corrected one too.
    available = funds.get("availabelBalance", funds.get("availableBalance"))
    totals = Totals(invested=trading.money(invested), holdings_value=trading.money(value),
                    unrealized_pnl=trading.money(value - invested),
                    return_percent=trading.money((value - invested) / invested * 100) if invested else None,
                    available_margin=trading.money(number(available)),
                    cash=trading.money(number(funds.get("sodLimit"))),
                    used_margin=trading.money(number(funds.get("utilizedAmount"))),
                    positions_pnl=trading.money(sum(Decimal(str(p.pnl)) for p in positions)))
    return sorted(holdings, key=lambda h: h.value, reverse=True), positions, totals


def trade_time(row):
    for key in ("exchangeTime", "updateTime", "createTime"):
        text = str(row.get(key) or "").strip()
        try:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            continue
        if parsed.year >= 2000:
            # Dhan reports exchange times in IST without an offset.
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=trading.IST)
    return None


def charges(row):
    """Itemized charges for one fill, or None when the source carries none
    (today's trade book does not; trade history does)."""
    present = {name: number(row[key], "charge") for key, name in CHARGE_FIELDS.items() if row.get(key) is not None}
    if not present:
        return None, None
    return trading.money(sum(present.values())), {name: float(value.quantize(Decimal("0.0001"))) for name, value in present.items()}


def normalize_trade(row, trade_id):
    exchange, kind = segment(row.get("exchangeSegment"))
    total, detail = charges(row)
    trade = {"trade_id": trade_id,
             "order_id": str(row.get("orderId") or row.get("exchangeOrderId") or "").strip(),
             # Trade history has only customSymbol, so prefer it everywhere and a
             # fill keeps one name whether it arrived live or from history.
             "symbol": str(row.get("customSymbol") or row.get("tradingSymbol") or "").strip(),
             "side": str(row.get("transactionType") or "").strip().upper()}
    quantity, price, traded_at = number(row.get("tradedQuantity"), "quantity"), number(row.get("tradedPrice"), "price"), trade_time(row)
    valid = (all(trade[k] and len(trade[k]) <= 150 for k in ("trade_id", "order_id", "symbol"))
             and trade["side"] in ("BUY", "SELL") and quantity > 0 and quantity == quantity.to_integral_value()
             and price >= 0 and traded_at is not None and kind != "UNKNOWN")
    if not valid:
        raise HTTPException(502, "Dhan returned a trade in an unexpected format. Your saved records are unchanged.")
    return Trade(**trade, exchange=exchange, quantity=int(quantity), price=trading.money(price),
                 traded_at=traded_at.isoformat(), segment=kind, source="dhan", broker=BROKER,
                 charges=total, charges_detail=detail)


def normalize_trades(rows):
    """Dhan's trade history repeats one placeholder exchangeTradeId for every
    fill, so a fill is identified by its order and its place within that order.
    The trade book and trade history both list every fill of an order, so the
    same fill gets the same ID from either source."""
    orders = {}
    for row in rows:
        order = str(row.get("orderId") or row.get("exchangeOrderId") or "").strip()
        if not order or len(order) > 120:
            raise HTTPException(502, "Dhan returned a trade in an unexpected format. Your saved records are unchanged.")
        orders.setdefault(order, []).append(row)
    trades = []
    for order, fills in orders.items():
        fills.sort(key=lambda r: (str(trade_time(r) or ""), str(number(r.get("tradedQuantity"), "quantity")),
                                  str(number(r.get("tradedPrice"), "price"))))
        trades += [normalize_trade(r, f"{order}-{n}") for n, r in enumerate(fills, 1)]
    return trades


def ledger_day(value):
    text = str(value or "").strip()
    for pattern in ("%b %d, %Y", "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d-%b-%Y", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(text, pattern).date().isoformat()
        except ValueError:
            continue
    raise HTTPException(502, "Dhan returned a ledger date in an unexpected format. Your saved records are unchanged.")


def ledger_category(row):
    """Best-effort mapping of Dhan narrations; check against a real ledger."""
    # Seen on a real ledger: "Funds Deposited" / "Money added to your Trading
    # Account", and "Trades Executed" / "Trades Executed for the Day in F&O".
    voucher = str(row.get("voucherdesc") or "").upper().replace(" ", "")
    text = f"{row.get('narration') or ''} {row.get('voucherdesc') or ''}".lower()
    if "PAYIN" in voucher or any(s in text for s in ("funds added", "funds deposited", "money added", "deposit")):
        return "deposit"
    if "PAYOUT" in voucher or any(s in text for s in ("withdraw", "money transferred to your bank", "funds transferred")):
        return "withdrawal"
    if (any(s in text for s in ("f&o", "fno", "nfo", "derivative", "option", "futures"))
            and any(s in text for s in ("bill", "obligation", "settlement", "trade"))):
        return "fo_settlement"
    return "other"


def normalize_ledger(rows):
    entries, occurrences, sequences = [], {}, {}
    for row in rows:
        narration = str(row.get("narration") or "").strip()
        if narration.lower() in ("opening balance", "closing balance"):
            continue
        day = ledger_day(row.get("voucherdate"))
        debit, credit = number(row.get("debit"), "debit"), number(row.get("credit"), "credit")
        balance = number(row.get("runbal"), "balance")
        sequences[day] = sequences.get(day, 0) + 1
        entry = {"broker": BROKER, "posting_date": day,
                 "particulars": (narration or str(row.get("voucherdesc") or "Ledger entry"))[:500],
                 "cost_center": str(row.get("exchange") or "")[:100],
                 "voucher_type": str(row.get("voucherdesc") or "")[:100],
                 "category": ledger_category(row), "debit": str(abs(debit)), "credit": str(abs(credit)),
                 "balance": str(balance), "source_sequence": sequences[day]}
        identity = {**{k: entry[k] for k in ("posting_date", "particulars", "cost_center", "voucher_type")},
                    "voucher": str(row.get("vouchernumber") or ""),
                    **{k: str(Decimal(entry[k]).normalize()) for k in ("debit", "credit", "balance")}}
        canonical = json.dumps(identity, sort_keys=True, separators=(",", ":"))
        occurrences[canonical] = occurrences.get(canonical, 0) + 1
        entry["entry_id"] = hashlib.sha256(f"dhan:{canonical}:{occurrences[canonical]}".encode()).hexdigest()
        entries.append(entry)
    return entries


def windows(start, end, days=HISTORY_WINDOW_DAYS):
    while start <= end:
        stop = min(end, start + timedelta(days=days - 1))
        yield start, stop
        start = stop + timedelta(days=1)


def history_start(row, today):
    through = row.get("history_synced_through")
    if through:
        return date.fromisoformat(str(through)[:10]) - timedelta(days=HISTORY_OVERLAP_DAYS)
    if settings.DHAN_HISTORY_START:
        try:
            return min(date.fromisoformat(settings.DHAN_HISTORY_START.strip()), today)
        except ValueError:
            raise HTTPException(503, "DHAN_HISTORY_START must be a date like 2025-01-01.")
    return date(today.year - 1, 1, 1)


def history_due(row, now):
    last = trading.parse_time(row.get("history_synced_at"))
    return last is None or now - last >= HISTORY_REFRESH


async def read_window(client, token, start, stop, limit):
    async with limit:
        fills, seen, page = [], set(), 0
        while page < MAX_HISTORY_PAGES:
            batch = as_list(await api_request(client, f"/trades/{start}/{stop}/{page}", token, empty_ok=True))
            keys = {(r.get("exchangeSegment"), r.get("exchangeTradeId"), r.get("exchangeTime")) for r in batch}
            # Stop on an empty page, or if Dhan ignores the page number and repeats itself.
            if not batch or keys <= seen:
                break
            seen |= keys
            fills.extend(batch)
            page += 1
        ledger = as_list(await api_request(client, "/ledger", token, empty_ok=True,
                                           params={"from-date": start.isoformat(), "to-date": stop.isoformat()}))
        return fills, ledger


async def read_history(client, token, start, end):
    limit = asyncio.Semaphore(4)
    parts = await asyncio.gather(*(read_window(client, token, a, b, limit) for a, b in windows(start, end)))
    fills = [f for part, _ in parts for f in part]
    # Windows are chronological and split on whole days, so per-day order holds.
    ledger = normalize_ledger([e for _, part in parts for e in part])
    return normalize_trades(fills), ledger


def save_ledger(owner, entries):
    unique = {e["entry_id"]: {"owner_email": owner, "import_hash": None, **e} for e in entries}
    rows = list(unique.values())
    for start in range(0, len(rows), 500):
        trading.execute(trading.supabase_admin.table("trading_ledger")
                        .upsert(rows[start:start + 500], on_conflict="owner_email,broker,entry_id"))


async def sync(owner):
    fernet = require_config()
    row = trading.connection(owner, BROKER)
    if not row or not row.get("access_token_encrypted") or row.get("needs_reconnect"):
        raise HTTPException(409, "Connect your Dhan account before syncing.")
    now = datetime.now(timezone.utc)
    if trading.session_expired(row, now):
        trading.update_connection(owner, {"needs_reconnect": True, "access_token_encrypted": None}, BROKER)
        raise HTTPException(409, "Your Dhan session expired. Reconnect to continue syncing.")
    if trading.recently_synced(row, now):
        return
    try:
        token = fernet.decrypt(row["access_token_encrypted"].encode()).decode()
    except InvalidToken:
        raise HTTPException(503, "The saved Dhan session cannot be decrypted. Check the encryption key, then reconnect.")
    today = now.astimezone(trading.IST).date()
    history = None
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            raw_holdings, raw_positions, funds, raw_trades = await asyncio.gather(
                api_request(client, "/holdings", token, empty_ok=True),
                api_request(client, "/positions", token, empty_ok=True),
                api_request(client, "/fundlimit", token),
                api_request(client, "/trades", token, empty_ok=True),
            )
            if history_due(row, now):
                history = await read_history(client, token, history_start(row, today), today)
    except HTTPException as exc:
        if exc.status_code == 409:
            trading.update_connection(owner, {"needs_reconnect": True, "access_token_encrypted": None}, BROKER)
        raise
    holdings, positions, totals = normalize_portfolio(raw_holdings, raw_positions, funds)
    trades = normalize_trades(as_list(raw_trades))
    values = {"synced_at": now.isoformat()}
    if history:
        trades += history[0]
        save_ledger(owner, history[1])
        values.update(history_synced_at=now.isoformat(), history_synced_through=today.isoformat())
    trading.save_trades(owner, trades)
    trading.save_snapshot(owner, BROKER, now, holdings, positions, totals)
    trading.update_connection(owner, values, BROKER)
