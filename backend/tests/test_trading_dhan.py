"""Dhan and combined-view tests. Synthetic fixtures only; nothing reaches Dhan."""
from datetime import date, datetime, timedelta, timezone
from unittest.mock import AsyncMock
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException

from app.core import trading, trading_dhan, trading_history
from app.core.config import settings
from tests.test_trading import Store

CLIENT = "1000000001"


@pytest.fixture
def store(monkeypatch):
    store = Store()
    monkeypatch.setattr(trading, "supabase_admin", store)
    for name, value in {"KITE_API_KEY": "synthetic-key", "KITE_API_SECRET": "synthetic-secret",
                        "KITE_REDIRECT_URL": "https://example.test/api/trading/callback",
                        "TRADING_ENCRYPTION_KEY": Fernet.generate_key().decode(),
                        "TRADING_CRON_SECRET": "synthetic-scheduler-secret",
                        "DHAN_CLIENT_ID": CLIENT, "DHAN_API_KEY": "synthetic-dhan-key",
                        "DHAN_API_SECRET": "synthetic-dhan-secret", "DHAN_HISTORY_START": None}.items():
        monkeypatch.setattr(settings, name, value)
    return store


def encrypted(value="synthetic-dhan-token"):
    return Fernet(settings.TRADING_ENCRYPTION_KEY.encode()).encrypt(value.encode()).decode()


def history_fill(trade_id, side, price, when="2026-11-13 09:15:02", segment="NSE_FNO"):
    return {"exchangeTradeId": trade_id, "orderId": f"order-{trade_id}", "transactionType": side,
            "exchangeSegment": segment, "customSymbol": "SYNTHETIC 27 NOV 100 CALL",
            "tradedQuantity": 75, "tradedPrice": price, "exchangeTime": when,
            "brokerageCharges": 20, "stt": 1.2}


# ---------- normalization ----------

def test_trade_prefers_custom_symbol_maps_segment_and_uses_ist():
    live = {**history_fill("T1", "BUY", 10.5), "tradingSymbol": "SYNTHETIC-Nov2026-100-CE"}
    [trade] = trading_dhan.normalize_trades([live])
    assert trade.symbol == "SYNTHETIC 27 NOV 100 CALL"
    assert (trade.exchange, trade.segment, trade.broker, trade.source) == ("NFO", "FO", "dhan", "dhan")
    assert trade.traded_at == "2026-11-13T09:15:02+05:30"
    assert (trade.charges, trade.charges_detail) == (21.2, {"brokerage": 20, "stt": 1.2})
    assert trading_dhan.normalize_trades([{**live, "exchangeSegment": 2}])[0].exchange == "NFO"


def test_placeholder_trade_ids_still_give_every_fill_its_own_stable_id():
    # Dhan's trade history sends the same placeholder exchangeTradeId for every fill.
    fills = [{**history_fill("0", side, 10, when=f"2026-11-27T{t}"), "orderId": order}
             for side, t, order in (("BUY", "10:22:24", "A"), ("SELL", "10:23:29", "B"),
                                    ("BUY", "12:50:10", "C"), ("SELL", "12:51:10", "C"))]
    ids = [t.trade_id for t in trading_dhan.normalize_trades(fills)]
    assert sorted(ids) == ["A-1", "B-1", "C-1", "C-2"]
    assert sorted(t.trade_id for t in trading_dhan.normalize_trades(list(reversed(fills)))) == sorted(ids)
    book = [{k: v for k, v in f.items() if k not in trading_dhan.CHARGE_FIELDS} for f in fills]
    assert {t.trade_id: t.charges for t in trading_dhan.normalize_trades(book)} == dict.fromkeys(ids)


def test_trade_book_copy_never_erases_history_charges(store):
    fills = [{**history_fill("0", "BUY", 10, when="2026-11-27T10:22:24"), "orderId": "A"}]
    book = [{k: v for k, v in f.items() if k not in trading_dhan.CHARGE_FIELDS} for f in fills]
    connected_dhan(store)
    trading.save_trades(settings.ADMIN_EMAIL, trading_dhan.normalize_trades(fills))
    trading.save_trades(settings.ADMIN_EMAIL, trading_dhan.normalize_trades(book))
    trading.save_trades(settings.ADMIN_EMAIL, trading_dhan.normalize_trades(book) + trading_dhan.normalize_trades(fills))
    [saved] = store.rows["trading_trades"]
    assert saved["charges"] == 21.2 and saved["charges_detail"]["brokerage"] == 20


def test_malformed_trade_rejects_without_echoing_data():
    for broken in ({"transactionType": "HOLD"}, {"tradedQuantity": 0}, {"exchangeTime": "NA", "updateTime": None},
                   {"exchangeSegment": "MARS"}, {"tradedPrice": "private-value"}):
        with pytest.raises(HTTPException) as error:
            trading_dhan.normalize_trades([{**history_fill("T1", "BUY", 1), **broken}])
        assert error.value.status_code == 502
        assert "private-value" not in error.value.detail


def test_portfolio_reads_documented_fund_fields():
    holdings, positions, totals = trading_dhan.normalize_portfolio(
        [{"tradingSymbol": "SYNTH", "exchange": "NSE", "totalQty": 3, "avgCostPrice": 10, "lastTradedPrice": 12}],
        [{"tradingSymbol": "SYNTHCE", "exchangeSegment": "NSE_FNO", "productType": "INTRADAY",
          "netQty": 0, "realizedProfit": -40.5, "unrealizedProfit": 0}],
        {"availabelBalance": "1,500.25", "sodLimit": 2000, "utilizedAmount": 499.75})
    assert holdings[0].broker == "dhan" and holdings[0].invested == 30 and holdings[0].pnl == 6
    assert positions[0].exchange == "NFO" and positions[0].pnl == -40.5
    assert (totals.available_margin, totals.cash, totals.used_margin, totals.positions_pnl) == (1500.25, 2000, 499.75, -40.5)
    assert trading_dhan.normalize_portfolio([], [], {"availableBalance": 5})[2].available_margin == 5


def test_ledger_classifies_skips_balances_and_has_stable_ids():
    rows = [{"narration": "Opening Balance", "voucherdate": "Nov 01, 2026", "debit": "0", "credit": "0", "runbal": "0"},
            {"narration": "Funds added", "voucherdate": "Nov 03, 2026", "voucherdesc": "PAYIN", "vouchernumber": "1",
             "debit": "0.00", "credit": "1,000.00", "runbal": "1000.00 Cr"},
            {"narration": "FNO bill for trade date 03-11-2026", "voucherdate": "Nov 03, 2026", "voucherdesc": "BILL",
             "vouchernumber": "2", "debit": "250.40", "credit": "0.00", "runbal": "749.60"},
            {"narration": "Funds withdrawn", "voucherdate": "Nov 04, 2026", "voucherdesc": "PAYOUT",
             "vouchernumber": "3", "debit": "800.00", "credit": "0.00", "runbal": "50.40 Dr"}]
    first = trading_dhan.normalize_ledger(rows)
    assert [e["category"] for e in first] == ["deposit", "fo_settlement", "withdrawal"]
    # The wording on a real Dhan ledger, including its upper-case balance rows.
    real = trading_dhan.normalize_ledger([
        {"narration": "OPENING BALANCE", "voucherdesc": "OPENING BALANCE", "voucherdate": "Jan 01, 1970", "runbal": "0"},
        {"narration": "Funds Deposited", "voucherdesc": "Money added to your Trading Account", "voucherdate": "Nov 26, 2026", "credit": "10", "runbal": "10"},
        {"narration": "Trades Executed", "voucherdesc": "Trades Executed for the Day in F&O", "voucherdate": "Nov 27, 2026", "debit": "2", "runbal": "8"},
        {"narration": "CLOSING BALANCE", "voucherdesc": "CLOSING BALANCE", "voucherdate": "Nov 27, 2026", "runbal": "8"}])
    assert [e["category"] for e in real] == ["deposit", "fo_settlement"]
    assert [e["posting_date"] for e in first] == ["2026-11-03", "2026-11-03", "2026-11-04"]
    assert [e["source_sequence"] for e in first] == [1, 2, 1]
    assert first[-1]["balance"] == "-50.40"
    assert [e["entry_id"] for e in first] == [e["entry_id"] for e in trading_dhan.normalize_ledger(rows)]
    with pytest.raises(HTTPException):
        trading_dhan.normalize_ledger([{**rows[1], "voucherdate": "someday"}])


def test_history_windows_and_start_dates():
    spans = list(trading_dhan.windows(date(2026, 1, 1), date(2026, 6, 30)))
    assert spans[0] == (date(2026, 1, 1), date(2026, 3, 31))
    assert spans[-1][1] == date(2026, 6, 30)
    assert all(b + timedelta(days=1) == c for (_, b), (c, _) in zip(spans, spans[1:]))
    today = date(2026, 11, 29)
    assert trading_dhan.history_start({}, today) == date(2025, 1, 1)
    assert trading_dhan.history_start({"history_synced_through": "2026-11-20"}, today) == date(2026, 11, 17)


# ---------- transport ----------

@pytest.mark.asyncio
async def test_errors_map_and_never_echo_dhan_text(store):
    replies = {"/v2/holdings": (400, {"errorCode": "DH-907", "errorMessage": "No holdings available"}),
               "/v2/positions": (401, {"errorCode": "DH-901", "errorMessage": "private token detail"}),
               "/v2/fundlimit": (429, {"errorCode": "DH-904", "errorMessage": "slow down"}),
               "/v2/trades": (500, {"errorCode": "DH-908", "errorMessage": "private account detail"})}

    def handler(request):
        assert request.method == "GET"
        assert request.headers["access-token"] == "synthetic"
        status, body = replies[request.url.path]
        return httpx.Response(status, json=body)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        assert await trading_dhan.api_request(client, "/holdings", "synthetic", empty_ok=True) == []
        for path, status in (("/positions", 409), ("/fundlimit", 429), ("/trades", 502)):
            with pytest.raises(HTTPException) as error:
                await trading_dhan.api_request(client, path, "synthetic", empty_ok=True)
            assert error.value.status_code == status
            assert "private" not in error.value.detail


# ---------- login ----------

def test_consent_login_is_single_use_owner_only_and_encrypted(client, auth_headers, store, monkeypatch):
    calls = []

    async def fake_auth(client, path, params):
        calls.append(path)
        if path == "/app/generate-consent":
            assert params == {"client_id": CLIENT}
            return {"consentAppId": "synthetic-consent", "consentAppStatus": "GENERATED"}
        return {"accessToken": "synthetic-dhan-token", "dhanClientId": CLIENT,
                "expiryTime": (datetime.now(trading.IST) + timedelta(hours=24)).strftime("%Y-%m-%dT%H:%M:%S")}

    monkeypatch.setattr(trading_dhan, "auth_request", fake_auth)
    login = client.post("/api/trading/connect?broker=dhan", headers=auth_headers).json()["url"]
    assert urlparse(login).netloc == "auth.dhan.co"
    assert parse_qs(urlparse(login).query)["consentAppId"] == ["synthetic-consent"]
    response = client.get("/api/trading/dhan/callback", params={"tokenId": "one-time"}, follow_redirects=False)
    assert response.status_code == 303 and response.headers["location"].endswith("#/trading")
    row = trading.connection(settings.ADMIN_EMAIL, "dhan")
    assert row["access_token_encrypted"] != "synthetic-dhan-token"
    assert Fernet(settings.TRADING_ENCRYPTION_KEY.encode()).decrypt(row["access_token_encrypted"].encode()) == b"synthetic-dhan-token"
    assert trading.parse_time(row["token_expires_at"]) > datetime.now(timezone.utc)
    assert client.get("/api/trading/dhan/callback", params={"tokenId": "one-time"}).status_code == 400
    assert calls.count("/app/consumeApp-consent") == 1
    dashboard = client.get("/api/trading/dashboard", headers=auth_headers).json()
    assert "synthetic-dhan-token" not in str(dashboard)
    assert {b["broker"]: b["connected"] for b in dashboard["brokers"]} == {"zerodha": False, "dhan": True}


def test_someone_elses_dhan_login_is_refused(client, auth_headers, store, monkeypatch):
    async def fake_auth(client, path, params):
        if path == "/app/generate-consent":
            return {"consentAppId": "synthetic-consent"}
        return {"accessToken": "intruder-token", "dhanClientId": "1000000002"}

    monkeypatch.setattr(trading_dhan, "auth_request", fake_auth)
    client.post("/api/trading/connect?broker=dhan", headers=auth_headers)
    assert client.get("/api/trading/dhan/callback", params={"tokenId": "x"}).status_code == 403
    assert not trading.connection(settings.ADMIN_EMAIL, "dhan").get("access_token_encrypted")


def test_callback_without_pending_login_does_not_exchange(client, store, monkeypatch):
    exchange = AsyncMock()
    monkeypatch.setattr(trading_dhan, "auth_request", exchange)
    store.rows["trading_connections"] = [{"owner_email": settings.ADMIN_EMAIL, "broker": "dhan",
        "login_nonce_hash": "x", "login_expires_at": (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()}]
    assert client.get("/api/trading/dhan/callback", params={"tokenId": "x"}).status_code == 400
    exchange.assert_not_awaited()


# ---------- sync ----------

def connected_dhan(store, **extra):
    store.rows.setdefault("trading_connections", []).append({
        "owner_email": settings.ADMIN_EMAIL, "broker": "dhan", "access_token_encrypted": encrypted(),
        "token_expires_at": (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat(), **extra})


@pytest.mark.asyncio
async def test_sync_backfills_history_and_deduplicates(store, monkeypatch):
    connected_dhan(store, history_synced_through="2026-11-10")
    seen = []

    async def fake_api(client, path, token, params=None, empty_ok=False):
        seen.append(path)
        if path == "/fundlimit":
            return {"availabelBalance": 100, "sodLimit": 100, "utilizedAmount": 0}
        if path == "/trades":  # today's trade book carries no charge fields
            live = history_fill("T3", "BUY", 5, when=datetime.now(trading.IST).strftime("%Y-%m-%d %H:%M:%S"))
            return [{k: v for k, v in live.items() if k not in trading_dhan.CHARGE_FIELDS}]
        if path.startswith("/trades/"):
            page = int(path.rsplit("/", 1)[1])
            return [history_fill("T1", "BUY", 10), history_fill("T2", "SELL", 12)] if page == 0 else []
        if path == "/ledger":
            return [{"narration": "FNO bill", "voucherdate": "Nov 13, 2026", "voucherdesc": "BILL",
                     "vouchernumber": "9", "debit": "0", "credit": "130", "runbal": "130"}]
        return []

    monkeypatch.setattr(trading_dhan, "api_request", fake_api)
    await trading_dhan.sync(settings.ADMIN_EMAIL)
    assert all(not p.startswith("/orders") for p in seen)
    assert seen.count("/trades/2026-11-07/" + datetime.now(trading.IST).date().isoformat() + "/0") == 1
    trades = store.rows["trading_trades"]
    assert {t["trade_id"] for t in trades} == {"order-T1-1", "order-T2-1", "order-T3-1"}
    assert {t["broker"] for t in trades} == {"dhan"}
    assert {t["trade_id"]: t.get("charges") for t in trades} == {"order-T1-1": 21.2, "order-T2-1": 21.2, "order-T3-1": None}
    assert store.rows["trading_ledger"][0]["broker"] == "dhan" and store.rows["trading_ledger"][0]["import_hash"] is None
    row = trading.connection(settings.ADMIN_EMAIL, "dhan")
    assert row["history_synced_through"] == datetime.now(trading.IST).date().isoformat()
    calls = len(seen)
    await trading_dhan.sync(settings.ADMIN_EMAIL)            # within 55 seconds: no broker calls
    assert len(seen) == calls
    trading.update_connection(settings.ADMIN_EMAIL, {"synced_at": None}, "dhan")
    await trading_dhan.sync(settings.ADMIN_EMAIL)            # history is hourly, so only live reads
    assert not any(p.startswith("/trades/") for p in seen[calls:])
    assert len(store.rows["trading_trades"]) == 3


@pytest.mark.asyncio
async def test_expired_dhan_session_keeps_history_and_asks_to_reconnect(store, monkeypatch):
    connected_dhan(store)
    monkeypatch.setattr(trading_dhan, "api_request", AsyncMock(side_effect=HTTPException(409, "expired")))
    with pytest.raises(HTTPException) as error:
        await trading_dhan.sync(settings.ADMIN_EMAIL)
    assert error.value.status_code == 409
    row = trading.connection(settings.ADMIN_EMAIL, "dhan")
    assert row["needs_reconnect"] is True and row["access_token_encrypted"] is None


@pytest.mark.asyncio
async def test_token_past_its_expiry_is_not_used(store, monkeypatch):
    connected_dhan(store, token_expires_at=(datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat())
    reads = AsyncMock()
    monkeypatch.setattr(trading_dhan, "api_request", reads)
    with pytest.raises(HTTPException):
        await trading_dhan.sync(settings.ADMIN_EMAIL)
    reads.assert_not_awaited()


def test_one_broker_failing_does_not_block_the_other(client, auth_headers, store, monkeypatch):
    connected_dhan(store)
    store.rows["trading_connections"].append({"owner_email": settings.ADMIN_EMAIL, "broker": "zerodha",
                                              "access_token_encrypted": encrypted("kite")})
    kite = AsyncMock()
    monkeypatch.setattr(trading, "sync", kite)
    monkeypatch.setattr(trading_dhan, "sync", AsyncMock(side_effect=HTTPException(409, "Your Dhan session expired.")))
    response = client.post("/api/trading/sync?broker=all", headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["sync_errors"] == {"dhan": "Your Dhan session expired."}
    kite.assert_awaited_once()
    assert client.post("/api/trading/sync?broker=zerodha", headers=auth_headers).json()["sync_errors"] == {}


# ---------- combined view ----------

def test_dashboard_combines_and_filters_snapshots(store):
    owner = settings.ADMIN_EMAIL
    store.rows["trading_connections"] = [{"owner_email": owner, "broker": "zerodha"}, {"owner_email": owner, "broker": "dhan"}]
    totals = lambda cash: {"invested": 100, "holdings_value": 110, "unrealized_pnl": 10, "return_percent": 10,
                           "available_margin": cash, "cash": cash, "used_margin": 0, "positions_pnl": -5}
    store.rows["trading_days"] = [
        {"owner_email": owner, "broker": b, "date": "2026-11-13", "captured_at": "2026-11-13T10:00:00+00:00",
         "totals": totals(cash), "positions": [],
         "holdings": [{"symbol": f"{b.upper()}SHARE", "exchange": "NSE", "quantity": 1, "average_price": 100,
                       "last_price": 110, "invested": 100, "value": 110, "pnl": 10}]}
        for b, cash in (("zerodha", 300), ("dhan", 200))]
    combined = trading.dashboard(owner, 2026, "all")
    assert combined.totals.cash == 500 and combined.totals.return_percent == 10
    assert {h.broker for h in combined.holdings} == {"zerodha", "dhan"}
    assert combined.activity[0].holdings_value == 220
    only = trading.dashboard(owner, 2026, "dhan")
    assert only.totals.cash == 200 and [h.broker for h in only.holdings] == ["dhan"]


def fill(broker, trade_id, side, price, day="2026-11-13"):
    charged = {"charges": 3.5, "charges_detail": {"brokerage": 2.5, "stt": 1}} if broker == "dhan" else {}
    return {"broker": broker, "trade_id": trade_id, "order_id": "o", "exchange": "NFO", "symbol": "SYNTHCE",
            "side": side, "quantity": 10, "price": price, "traded_at": f"{day}T10:00:00+05:30", "segment": "FO", **charged}


def entry(broker, entry_id, day, category, credit=0, debit=0, balance=0):
    return {"broker": broker, "entry_id": entry_id, "posting_date": day, "particulars": "synthetic",
            "category": category, "credit": credit, "debit": debit, "balance": balance, "source_sequence": 1}


def test_combined_history_adds_accounts_and_keeps_pending_days_honest():
    trades = [fill("zerodha", "1", "BUY", 10), fill("zerodha", "2", "SELL", 12),        # +20 gross
              fill("dhan", "3", "BUY", 5), fill("dhan", "4", "SELL", 4),                # -10 gross
              fill("dhan", "5", "BUY", 1, "2026-11-14"), fill("dhan", "6", "SELL", 2, "2026-11-14")]
    ledger = [entry("zerodha", "z1", "2026-11-12", "deposit", credit=1000, balance=1000),
              entry("zerodha", "z2", "2026-11-13", "fo_settlement", credit=18, balance=1018),
              entry("dhan", "d1", "2026-11-12", "deposit", credit=500, balance=500),
              entry("dhan", "d2", "2026-11-13", "fo_settlement", debit=12, balance=488)]
    result = trading_history.calculate_history(trades, ledger, 2026)
    assert (result.deposits, result.net_funding, result.closing_balance) == (1500, 1500, 1506)
    assert result.net_settlements == 6 and result.gross_pnl == 20
    by_day = {d.date: d for d in result.daily}
    assert by_day["2026-11-13"].gross_pnl == 10 and by_day["2026-11-13"].net_settlement == 6
    assert by_day["2026-11-13"].costs_and_adjustments == 4
    assert by_day["2026-11-14"].gross_pnl == 10 and by_day["2026-11-14"].net_settlement is None
    assert by_day["2026-11-12"].ledger_balance == 1500 and by_day["2026-11-13"].ledger_balance == 1506
    summaries = {s.broker: s for s in result.by_broker}
    assert (summaries["zerodha"].net_settlements, summaries["dhan"].net_settlements) == (18, -12)
    assert (summaries["zerodha"].deposits, summaries["dhan"].fills) == (1000, 4)
    assert {e.broker for e in result.ledger} == {"zerodha", "dhan"}
    # Only Dhan itemizes charges; a day Zerodha also traded cannot show a full total.
    assert (result.charges_paid, result.charged_fills) == (14, 4)
    assert result.charges_breakdown == {"brokerage": 10, "stt": 4}
    assert by_day["2026-11-13"].charges is None and by_day["2026-11-14"].charges == 7
    assert (summaries["dhan"].charges_paid, summaries["zerodha"].charges_paid) == (14, None)
    assert summaries["zerodha"].costs_and_adjustments == 2

    # A day only one account traded on takes that account's result.
    alone = trading_history.calculate_history(trades[:2] + trades[4:], [ledger[1]], 2026)
    assert {d.date: d.net_settlement for d in alone.daily}["2026-11-13"] == 18
