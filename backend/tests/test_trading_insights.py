"""Round trips for the Insights tab. Synthetic fills only."""
import pytest

from app.core import trading, trading_insights
from app.core.config import settings
from tests.test_trading import Store


def fill(trade_id, side, qty, price, at, day="2026-11-13", broker="zerodha", order=None, charges=None, symbol="SYNTH26N1310000CE"):
    row = {"broker": broker, "trade_id": trade_id, "order_id": order or f"o{trade_id}", "exchange": "NFO", "symbol": symbol,
           "side": side, "quantity": qty, "price": price, "traded_at": f"{day}T{at}+05:30", "segment": "FO", "source": "kite"}
    if charges is not None:
        row["charges"] = charges
    return row


def settlement(day, value, broker="zerodha"):
    return {"broker": broker, "entry_id": f"{broker}-{day}", "posting_date": day, "particulars": "synthetic",
            "category": "fo_settlement", "credit": max(value, 0), "debit": max(-value, 0), "balance": 0, "source_sequence": 1}


def test_each_flat_to_flat_cycle_is_one_trip():
    trades = [fill("1", "BUY", 75, 10, "09:20:00"), fill("2", "BUY", 75, 12, "09:20:30"), fill("3", "SELL", 150, 15, "09:22:00"),
              fill("4", "SELL", 75, 20, "10:00:00"), fill("5", "BUY", 75, 18, "10:00:45")]
    result = trading_insights.calculate_insights(trades, [], 2026)
    long, short = result.trips
    assert (long.direction, long.quantity, long.max_position, long.gross) == ("long", 150, 150, 600)
    assert (long.entry_price, long.exit_price, long.hold_seconds, long.fills, long.orders) == (11, 15, 120, 3, 3)
    assert (long.opened_at, long.closed_at) == ("2026-11-13T09:20:00+05:30", "2026-11-13T09:22:00+05:30")
    assert (short.direction, short.entry_price, short.exit_price, short.gross, short.hold_seconds) == ("short", 20, 18, 150, 45)
    assert result.unclosed == 0


def test_a_fill_that_flips_the_position_closes_one_trip_and_opens_the_next():
    trades = [fill("1", "BUY", 75, 10, "09:20:00", charges=4), fill("2", "SELL", 150, 12, "09:21:00", charges=8),
              fill("3", "BUY", 75, 11, "09:25:00", charges=4)]
    first, second = trading_insights.calculate_insights(trades, [], 2026).trips
    assert (first.direction, first.gross, first.charges, first.net, first.charges_estimated) == ("long", 150, 8, 142, False)
    assert (second.direction, second.entry_price, second.exit_price, second.gross, second.charges) == ("short", 12, 11, 75, 8)
    assert (first.fills, second.fills) == (2, 2)


def test_positions_left_open_and_equity_fills_are_not_trips():
    equity = {"exchange": "NSE", "segment": "EQ", "symbol": "SYNTHEQ"}
    trades = [fill("1", "BUY", 75, 10, "09:20:00"), fill("2", "SELL", 50, 12, "09:21:00"),
              {**fill("3", "BUY", 10, 100, "09:30:00"), **equity}, {**fill("4", "SELL", 10, 101, "09:31:00"), **equity}]
    result = trading_insights.calculate_insights(trades, [], 2026)
    assert result.trips == [] and result.unclosed == 1


def test_zerodha_charges_share_the_days_statement_gap_by_order():
    trades = [fill("1", "BUY", 75, 10, "09:20:00", order="a"), fill("2", "SELL", 75, 12, "09:21:00", order="b"),   # +150
              fill("3", "BUY", 75, 10, "11:00:00", order="c"), fill("4", "SELL", 75, 9, "11:05:00", order="d"),    # -75
              fill("5", "BUY", 75, 10, "09:30:00", "2026-11-16", order="e"),
              fill("6", "SELL", 75, 10.4, "09:31:00", "2026-11-16", order="f")]                                   # +30, no statement yet
    # 13 Nov traded +75 and settled +35: 40 of charges across 4 orders.
    first, second, pending = trading_insights.calculate_insights(trades, [settlement("2026-11-13", 35)], 2026).trips
    assert (first.charges, first.net, first.charges_estimated) == (20, 130, True)
    assert (second.charges, second.net) == (20, -95)
    assert (pending.day, pending.charges, pending.net) == ("2026-11-16", 20, 10)


def test_dhan_keeps_itemized_charges_and_accounts_merge_in_time_order():
    trades = [fill("1", "BUY", 75, 10, "09:30:00", broker="dhan", charges=3), fill("2", "SELL", 75, 11, "09:31:00", broker="dhan", charges=3.5),
              fill("3", "BUY", 75, 10, "09:20:00"), fill("4", "SELL", 75, 12, "09:25:00")]
    zerodha, dhan = trading_insights.calculate_insights(trades, [], 2026).trips
    assert (zerodha.broker, dhan.broker) == ("zerodha", "dhan")
    assert (dhan.gross, dhan.charges, dhan.net, dhan.charges_estimated) == (75, 6.5, 68.5, False)
    # No statement at all yet: Zerodha's charges are unknown, not zero.
    assert (zerodha.charges, zerodha.net, zerodha.charges_estimated) == (None, None, False)


@pytest.fixture
def store(monkeypatch):
    store = Store()
    monkeypatch.setattr(trading, "supabase_admin", store)
    return store


def test_endpoint_reads_only_the_owners_fills_for_the_view(client, auth_headers, store):
    mine = [{**fill("1", "BUY", 75, 10, "09:20:00"), "owner_email": settings.ADMIN_EMAIL},
            {**fill("2", "SELL", 75, 12, "09:21:00"), "owner_email": settings.ADMIN_EMAIL},
            {**fill("3", "BUY", 75, 10, "09:20:00", broker="dhan"), "owner_email": settings.ADMIN_EMAIL},
            {**fill("4", "SELL", 75, 11, "09:21:00", broker="dhan"), "owner_email": settings.ADMIN_EMAIL}]
    theirs = [{**t, "owner_email": "someone-else@example.test", "trade_id": f"x{t['trade_id']}"} for t in mine]
    store.rows["trading_trades"] = mine + theirs
    response = client.get("/api/trading/insights?year=2026&broker=zerodha", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert [(t["broker"], t["gross"]) for t in body["trips"]] == [("zerodha", 150)]
    both = client.get("/api/trading/insights?year=2026", headers=auth_headers).json()
    assert sorted(t["broker"] for t in both["trips"]) == ["dhan", "zerodha"]
