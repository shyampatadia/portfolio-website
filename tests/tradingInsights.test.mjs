import test from "node:test";
import assert from "node:assert/strict";
import {
  afterBuckets, duration, enrichTrips, expiryDates, groupTrips, median, observations, parseExpiry, summarize, TIME_SLOTS,
} from "../src/admin/lib/tradingInsights.js";

const seconds = (a, b) => (Date.parse(`${b}Z`) - Date.parse(`${a}Z`)) / 1000;
const trip = (opened, closed, net, extra = {}) => ({
  broker: "zerodha", exchange: "NFO", symbol: "NIFTY26N0325900PE", day: opened.slice(0, 10),
  opened_at: `${opened}+05:30`, closed_at: `${closed}+05:30`, hold_seconds: seconds(opened, closed),
  direction: "long", quantity: 75, max_position: 75, entry_price: 80, exit_price: 81, fills: 2, orders: 2,
  gross: net + 20, charges: 20, charges_estimated: true, net, ...extra,
});

test("expiry dates come from all three symbol styles", () => {
  assert.deepEqual(parseExpiry("NIFTY26N0325900PE", "2026-11-02"), { underlying: "NIFTY", date: "2026-11-03" });
  assert.deepEqual(parseExpiry("NIFTY2611324500CE", "2026-01-12"), { underlying: "NIFTY", date: "2026-01-13" });
  assert.deepEqual(parseExpiry("SENSEX26OCT81000CE", "2026-10-20"), { underlying: "SENSEX", month: "2026-10" });
  assert.deepEqual(parseExpiry("NIFTY 02 DEC 26000 CALL", "2026-11-27"), { underlying: "NIFTY", date: "2026-12-02" });
  assert.deepEqual(parseExpiry("NIFTY 06 JAN 26000 PUT", "2026-12-30"), { underlying: "NIFTY", date: "2027-01-06" });
  assert.equal(parseExpiry("NIFTY26N0325900PE", "2026-11-10"), null); // expired before the trade: not trusted
  assert.equal(parseExpiry("HDFCBANK", "2026-11-10"), null);
});

test("monthly contracts expire on the last usual weekday, learned from weeklies", () => {
  const dates = expiryDates([
    { symbol: "NIFTY26N0325900PE", day: "2026-11-02" },  // a Tuesday weekly
    { symbol: "NIFTY26NOV25900CE", day: "2026-11-20" },
    { symbol: "SENSEX26OCT81000CE", day: "2026-10-20" }, // no SENSEX weeklies: Thursday by default
  ]);
  assert.deepEqual(dates.get("NIFTY26NOV25900CE"), { date: "2026-11-24", approximate: true });
  assert.deepEqual(dates.get("SENSEX26OCT81000CE"), { date: "2026-10-29", approximate: true });
  assert.deepEqual(dates.get("NIFTY26N0325900PE"), { date: "2026-11-03", approximate: false });
});

test("each trade knows its number in the day and the trade that closed before it", () => {
  const trips = enrichTrips([
    trip("2026-11-03T09:40:00", "2026-11-03T09:45:00", 100, { symbol: "NIFTY26N0325900CE" }),
    trip("2026-11-03T09:20:00", "2026-11-03T09:30:00", -50),
    trip("2026-11-03T09:44:00", "2026-11-03T09:50:00", 10), // opened while the 9:40 trade was still open
    trip("2026-11-02T10:00:00", "2026-11-02T10:01:00", 5),
  ]);
  assert.deepEqual(trips.map((t) => [t.day, t.sequence]), [["2026-11-02", 1], ["2026-11-03", 1], ["2026-11-03", 2], ["2026-11-03", 3]]);
  const [, first, second, third] = trips;
  assert.equal(first.previous, null);
  assert.equal(second.previous.opened_at, first.opened_at);
  assert.equal(second.gapSeconds, 600);
  assert.equal(third.previous.opened_at, first.opened_at); // the 9:40 trade had not closed yet
  assert.deepEqual([second.kind, second.underlying, second.minute, second.dte], ["call", "NIFTY", 580, 0]);
});

test("trade summary: win rate, payoff, break-even rate, holds and charges", () => {
  const trips = [
    trip("2026-11-03T09:20:00", "2026-11-03T09:21:00", 300),
    trip("2026-11-03T09:30:00", "2026-11-03T09:36:00", -100),
    trip("2026-11-03T09:40:00", "2026-11-03T09:50:00", -200),
    trip("2026-11-03T10:00:00", "2026-11-03T10:00:30", -10, { gross: 15 }),
  ];
  const s = summarize(trips);
  assert.deepEqual([s.trades, s.wins, s.losses, s.total, s.expectancy], [4, 1, 3, -10, -2.5]);
  assert.equal(s.winRate, 0.25);
  assert.deepEqual([s.averageWin, s.averageLoss], [300, -103.33]);
  assert.equal(s.payoff, 300 / (310 / 3));
  assert.equal(s.breakevenWinRate, (310 / 3) / (300 + 310 / 3));
  assert.deepEqual([s.medianHoldWin, s.medianHoldLoss, s.medianHold], [60, 360, 210]);
  assert.deepEqual([s.erasedByCharges, s.longestLosingRun, s.averageCharges], [1, 3, 20]);
  assert.equal(s.worst.net, -200);
  assert.equal(summarize(trips, "gross").total, 75);
  assert.equal(summarize([{ ...trips[0], net: null, charges: null }]).trades, 0);
  assert.equal(median([3, 1, 2]), 2);
});

test("buckets: half hours from the open, and quick re-entry after a loss", () => {
  const trips = enrichTrips([
    trip("2026-11-03T09:20:00", "2026-11-03T09:22:00", -100),
    trip("2026-11-03T09:23:00", "2026-11-03T09:24:00", 50),  // 60s after a loss
    trip("2026-11-03T15:20:00", "2026-11-03T15:25:00", 10),
  ]);
  const slots = groupTrips(trips, TIME_SLOTS);
  assert.equal(TIME_SLOTS[0].long, "9:15 to 9:45");
  assert.equal(TIME_SLOTS.at(-1).long, "15:15 to 15:30");
  assert.equal(slots[0].summary.trades, 2);
  assert.equal(slots.at(-1).summary.trades, 1);
  const [first, afterWin, afterLoss, quick] = groupTrips(trips, afterBuckets());
  assert.deepEqual([first.summary.trades, afterWin.summary.trades, afterLoss.summary.trades, quick.summary.trades], [1, 1, 1, 1]); // the 15:20 trade follows the 9:23 win
  assert.equal(duration(75), "1m 15s");
  assert.equal(duration(3725), "1h 02m");
});

test("observations need enough trades and describe the pattern plainly", () => {
  const few = Array.from({ length: 10 }, (_, i) => trip(`2026-11-03T10:${String(i).padStart(2, "0")}:00`, `2026-11-03T10:${String(i).padStart(2, "0")}:30`, 10));
  assert.deepEqual(observations(few), []);
  // 20 quick small wins, 20 slow bigger losses.
  const trips = enrichTrips(Array.from({ length: 40 }, (_, i) => {
    const day = `2026-11-${String(2 + Math.floor(i / 8)).padStart(2, "0")}`;
    const at = `${day}T${String(9 + (i % 8)).padStart(2, "0")}:20:00`;
    const win = i % 2 === 0;
    return trip(at, `${day}T${String(9 + (i % 8)).padStart(2, "0")}:${win ? "21" : "26"}:00`, win ? 100 : -150);
  }));
  const notes = observations(trips);
  const text = (id) => notes.find((n) => n.id === id)?.parts.map((p) => typeof p === "string" ? p : p.b).join("");
  assert.match(text("hold"), /losing trades 6\.0× as long as winning ones \(6m 00s against 1m 00s/);
  assert.match(text("payoff"), /need to win 60% of trades to break even; you won 50%\./);
});
