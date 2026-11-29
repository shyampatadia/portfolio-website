import test from "node:test";
import assert from "node:assert/strict";
import {
  dailyPnl, moneyBridge, parseContract, pendingDays, pnlCell, pnlHighlights, resultSplit,
  settledDays, tradingStats, underlyingStats, weekdayStats,
} from "../src/admin/lib/tradingAnalysis.js";

test("after-charges is the default and can reverse a before-charges profit", () => {
  const day = { gross_pnl: 250, net_settlement: -100, fills: 4 };
  assert.equal(dailyPnl(day), -100);
  assert.equal(pnlCell(day).kind, "loss");
  assert.equal(pnlCell(day, "gross").kind, "profit");
});

test("zero, missing data, and pending statements are different states", () => {
  assert.equal(pnlCell({ net_settlement: 0, fills: 2 }).kind, "flat");
  assert.equal(pnlCell({ net_settlement: null, fills: 2 }).kind, "pending");
  assert.equal(pnlCell({ net_settlement: null, fills: 0 }).kind, "unknown");
  assert.equal(pnlCell(undefined).value, null);
  assert.equal(dailyPnl({ net_settlement: NaN }), null);
});

test("profit and loss use the same magnitude bands", () => {
  for (const [amount, level] of [[.01,1],[500,1],[500.01,2],[2000,2],[2000.01,3],[5000,3],[5000.01,4],[10000,4],[10000.01,5],[200000,5]]) {
    assert.equal(pnlCell({ net_settlement: amount }).level, level);
    assert.equal(pnlCell({ net_settlement: -amount }).level, level);
  }
});

test("funding-only dates do not become profitable trading days", () => {
  assert.equal(pnlCell({ ledger_balance: 20000, fills: 0 }).kind, "unknown");
});

test("best and worst dates exclude missing data and don't invent a win or loss", () => {
  const days = [
    { date: "2026-01-02", net_settlement: 150, fills: 2 },
    { date: "2026-01-03", net_settlement: -300, fills: 2 },
    { date: "2026-01-04", net_settlement: 0, fills: 2 },
    { date: "2026-01-05", net_settlement: null, fills: 2 },
  ];
  const h = pnlHighlights(days);
  assert.equal(h.best.date, "2026-01-02");
  assert.equal(h.worst.date, "2026-01-03");
  assert.deepEqual([h.profitable,h.losing,h.flat,h.pending], [1,1,1,1]);
  assert.equal(pnlHighlights([days[1]]).best, null);
  assert.equal(pnlHighlights([days[0]]).worst, null);
});

const week = [
  { date: "2026-11-02", fills: 4, net_settlement: 300, costs_and_adjustments: 40 },  // Mon
  { date: "2026-11-03", fills: 4, net_settlement: -500, costs_and_adjustments: 50 }, // Tue
  { date: "2026-11-04", fills: 2, net_settlement: -100, costs_and_adjustments: 20 }, // Wed
  { date: "2026-11-05", fills: 6, net_settlement: 0, costs_and_adjustments: 30 },    // Thu
  { date: "2026-11-06", fills: 2, net_settlement: null, gross_pnl: 80 },             // Fri, pending
  { date: "2026-11-09", fills: 2, net_settlement: -50, costs_and_adjustments: 10 },  // Mon
  { date: "2026-11-10", fills: 0, net_settlement: null, ledger_balance: 9000 },      // funding only
];

test("day stats count only settled trading days", () => {
  const s = tradingStats(week);
  assert.equal(s.days, 5);
  assert.deepEqual([s.wins, s.losses, s.flat], [1, 3, 1]);
  assert.equal(s.winRate, 0.2);
  assert.equal(s.averageWin, 300);
  assert.equal(s.averageLoss, -216.67);
  assert.equal(s.wonPerRupeeLost, 300 / 650);
  assert.equal(s.averageDay, -70);
  assert.equal(s.chargesPerDay, 30);
  assert.deepEqual(settledDays(week).map((d) => d.date), ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09"]);
  assert.deepEqual(pendingDays(week).map((d) => d.date), ["2026-11-06"]);
});

test("streaks break on flat days and the drawdown runs from the last peak", () => {
  const s = tradingStats(week);
  assert.equal(s.longestLossStreak, 2);
  assert.equal(s.longestWinStreak, 1);
  assert.deepEqual(s.currentStreak, { kind: "loss", length: 1 });
  assert.deepEqual(s.drawdown, { amount: 650, from: "2026-11-02", to: "2026-11-09" });
  assert.equal(tradingStats([]).winRate, null);
  assert.equal(tradingStats([{ date: "2026-01-01", fills: 2, net_settlement: 100 }]).drawdown, null);
});

test("weekdays start on Monday and skip pending days", () => {
  const rows = weekdayStats(week);
  assert.deepEqual(rows.map((r) => r.label), ["Monday", "Tuesday", "Wednesday", "Thursday"]);
  assert.deepEqual([rows[0].days, rows[0].total, rows[0].average, rows[0].winRate], [2, 250, 125, 0.5]);
  assert.equal(weekdayStats(week, "gross").find((r) => r.label === "Friday").total, 80);
});

test("contracts parse from both brokers' symbol styles", () => {
  assert.deepEqual(parseContract("NIFTY26N0425900PE"), { underlying: "NIFTY", kind: "put" });
  assert.deepEqual(parseContract("SENSEX26OCT81000CE"), { underlying: "SENSEX", kind: "call" });
  assert.deepEqual(parseContract("NIFTY 02 DEC 26000 CALL"), { underlying: "NIFTY", kind: "call" });
  assert.deepEqual(parseContract("BANKNIFTY 30 DEC 52000 PUT"), { underlying: "BANKNIFTY", kind: "put" });
  assert.deepEqual(parseContract("NIFTY26DECFUT"), { underlying: "NIFTY", kind: "future" });
  assert.deepEqual(parseContract("M&M"), { underlying: "M&M", kind: "other" });
});

test("underlyings roll up calls and puts across brokers", () => {
  const rows = underlyingStats([
    { symbol: "NIFTY26N0425900PE", fills: 4, gross_pnl: -300 },
    { symbol: "NIFTY 02 DEC 26000 CALL", fills: 2, gross_pnl: 120.5 },
    { symbol: "SENSEX26OCT81000CE", fills: 6, gross_pnl: 900 },
  ]);
  assert.deepEqual(rows.map((r) => r.underlying), ["SENSEX", "NIFTY"]);
  assert.deepEqual([rows[1].gross, rows[1].fills, rows[1].call.gross, rows[1].put.gross], [-179.5, 6, 120.5, -300]);
});

test("the result split and the balance walk always add up", () => {
  const h = { opening_balance: 1000, deposits: 5000, withdrawals: 2000, net_settlements: -900, costs_and_adjustments: 300, other_ledger_change: -20, closing_balance: 3080 };
  assert.deepEqual(resultSplit(h), { before: -600, charges: 300, after: -900, share: { of: "loss", value: 300 / 900 } });
  const steps = moneyBridge(h);
  assert.deepEqual(steps.map((s) => [s.key, s.value, s.end]), [
    ["opening", 1000, 1000], ["deposits", 5000, 6000], ["withdrawals", -2000, 4000],
    ["trading", -600, 3400], ["charges", -300, 3100], ["other", -20, 3080], ["closing", 3080, 3080],
  ]);
  const gap = moneyBridge({ ...h, closing_balance: 3000 });
  assert.deepEqual(gap.at(-2), { key: "unexplained", value: -80, start: 3080, end: 3000 });
  assert.equal(moneyBridge({ ...h, opening_balance: null }), null);
  assert.equal(resultSplit({ net_settlements: 500, costs_and_adjustments: 100 }).share.of, "profit");
});
