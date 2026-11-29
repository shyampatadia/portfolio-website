// One currency scale for both signs. Do not turn missing P&L into a zero.
export const PNL_LIMITS = [500, 2000, 5000, 10000];

export function dailyPnl(day, basis = "net") {
  const value = basis === "net" ? day?.net_settlement : day?.gross_pnl;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function pnlCell(day, basis = "net") {
  const value = dailyPnl(day, basis);
  if (value === null) return { kind: day?.fills > 0 ? "pending" : "unknown", level: 0, value: null };
  if (value === 0) return { kind: "flat", level: 0, value: 0 };
  const index = PNL_LIMITS.findIndex((limit) => Math.abs(value) <= limit);
  return { kind: value > 0 ? "profit" : "loss", level: index < 0 ? 5 : index+1, value };
}

export function pnlHighlights(days, basis = "net") {
  const known = days.filter((d) => dailyPnl(d, basis) !== null);
  const profitable = known.filter((d) => dailyPnl(d, basis) > 0);
  const losing = known.filter((d) => dailyPnl(d, basis) < 0);
  return {
    best: profitable.length ? profitable.reduce((a, b) => dailyPnl(a, basis) > dailyPnl(b, basis) ? a : b) : null,
    worst: losing.length ? losing.reduce((a, b) => dailyPnl(a, basis) < dailyPnl(b, basis) ? a : b) : null,
    profitable: profitable.length, losing: losing.length, flat: known.length-profitable.length-losing.length,
    pending: days.filter((d) => d.fills > 0 && dailyPnl(d, basis) === null).length,
  };
}

const round2 = (n) => Math.round(n * 100) / 100;
const settled = (d) => d?.fills > 0 && dailyPnl(d) !== null;

/** Trading days whose after-charges result is known, oldest first. */
export function settledDays(days) {
  return days.filter(settled).sort((a, b) => a.date.localeCompare(b.date));
}

/** Days with trades but no funds statement yet. */
export function pendingDays(days) {
  return days.filter((d) => d?.fills > 0 && dailyPnl(d) === null);
}

/** Day-level habits, after charges. Only settled trading days count. */
export function tradingStats(days) {
  const list = settledDays(days);
  let won = 0, lost = 0, wins = 0, losses = 0, charges = 0, charged = 0;
  let run = null, longestWin = 0, longestLoss = 0;
  let total = 0, peak = 0, peakDate = null, drawdown = null;
  for (const d of list) {
    const value = dailyPnl(d);
    if (value > 0) { won += value; wins++; } else if (value < 0) { lost -= value; losses++; }
    if (typeof d.costs_and_adjustments === "number") { charges += d.costs_and_adjustments; charged++; }
    const kind = value > 0 ? "profit" : value < 0 ? "loss" : "flat";
    run = run?.kind === kind ? { kind, length: run.length + 1 } : { kind, length: 1 };
    if (kind === "profit") longestWin = Math.max(longestWin, run.length);
    if (kind === "loss") longestLoss = Math.max(longestLoss, run.length);
    total += value;
    if (total > peak) { peak = total; peakDate = d.date; }
    if (peak - total > (drawdown?.amount || 0)) drawdown = { amount: round2(peak - total), from: peakDate, to: d.date };
  }
  const n = list.length;
  return {
    days: n, wins, losses, flat: n - wins - losses,
    won: round2(won), lost: round2(lost),
    winRate: n ? wins / n : null,
    averageWin: wins ? round2(won / wins) : null,
    averageLoss: losses ? round2(-lost / losses) : null,
    wonPerRupeeLost: lost ? won / lost : null,
    averageDay: n ? round2((won - lost) / n) : null,
    longestWinStreak: longestWin, longestLossStreak: longestLoss,
    currentStreak: run && run.kind !== "flat" ? run : null,
    drawdown,
    charges: round2(charges), chargedDays: charged,
    chargesPerDay: charged ? round2(charges / charged) : null,
  };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Results grouped by weekday, Monday first. Weekdays without trades are left out. */
export function weekdayStats(days, basis = "net") {
  const rows = new Map();
  for (const d of days) {
    const value = dailyPnl(d, basis);
    if (!(d?.fills > 0) || value === null) continue;
    const weekday = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    const row = rows.get(weekday) || { weekday, label: WEEKDAYS[weekday], days: 0, total: 0, wins: 0, losses: 0 };
    row.days++; row.total += value;
    if (value > 0) row.wins++; else if (value < 0) row.losses++;
    rows.set(weekday, row);
  }
  return [...rows.values()]
    .sort((a, b) => (a.weekday + 6) % 7 - (b.weekday + 6) % 7)
    .map((r) => ({ ...r, total: round2(r.total), average: round2(r.total / r.days), winRate: r.wins / r.days }));
}

/**
 * Underlying and option type from a broker symbol. Zerodha writes
 * NIFTY26N0425900PE or SENSEX26OCT81000CE; Dhan writes NIFTY 02 DEC 26000 CALL.
 */
export function parseContract(symbol = "") {
  const s = String(symbol).toUpperCase().trim();
  const underlying = s.match(/^[A-Z][A-Z&-]*/)?.[0] || s || "Other";
  const kind = /(CE|CALL)$/.test(s) ? "call" : /(PE|PUT)$/.test(s) ? "put" : /FUT$/.test(s) ? "future" : "other";
  return { underlying, kind };
}

/** Instrument results (before charges) rolled up by underlying, with calls and puts apart. */
export function underlyingStats(instruments) {
  const groups = new Map();
  const blank = () => ({ gross: 0, fills: 0, contracts: 0 });
  for (const s of instruments) {
    const { underlying, kind } = parseContract(s.symbol);
    const g = groups.get(underlying) || { underlying, gross: 0, fills: 0, contracts: 0, call: blank(), put: blank(), other: blank() };
    const side = g[kind === "call" || kind === "put" ? kind : "other"];
    const value = s.gross_pnl || 0, fills = s.fills || 0;
    g.gross += value; g.fills += fills; g.contracts++;
    side.gross += value; side.fills += fills; side.contracts++;
    groups.set(underlying, g);
  }
  const tidy = (x) => ({ ...x, gross: round2(x.gross) });
  return [...groups.values()]
    .map((g) => ({ ...tidy(g), call: tidy(g.call), put: tidy(g.put), other: tidy(g.other) }))
    .sort((a, b) => Math.abs(b.gross) - Math.abs(a.gross));
}

/**
 * The year's trading result split so the three figures always add up:
 * before charges - charges = after charges. "After" is what the brokers settled;
 * charges are measured on the same days, so "before" is derived from both.
 */
export function resultSplit(h) {
  if (typeof h?.net_settlements !== "number") return null;
  const charges = h.costs_and_adjustments ?? 0;
  const after = h.net_settlements;
  const before = round2(after + charges);
  const share = charges > 0 && after < 0 ? { of: "loss", value: charges / -after }
    : charges > 0 && before > 0 ? { of: "profit", value: charges / before } : null;
  return { before, charges, after, share };
}

/**
 * Balance walk from the opening balance to the latest ledger balance. Anything the
 * statement does not explain is shown as its own step rather than hidden.
 */
export function moneyBridge(h) {
  if (typeof h?.opening_balance !== "number" || typeof h?.closing_balance !== "number") return null;
  const split = resultSplit(h) || { before: 0, charges: 0 };
  const steps = [
    { key: "opening", value: h.opening_balance, total: true },
    { key: "deposits", value: h.deposits ?? 0 },
    { key: "withdrawals", value: -(h.withdrawals ?? 0) },
    { key: "trading", value: split.before },
    { key: "charges", value: -split.charges },
  ];
  if (h.other_ledger_change) steps.push({ key: "other", value: h.other_ledger_change });
  const explained = steps.reduce((total, s) => total + s.value, 0);
  const gap = round2(h.closing_balance - explained);
  if (Math.abs(gap) > 0.05) steps.push({ key: "unexplained", value: gap });
  steps.push({ key: "closing", value: h.closing_balance, total: true });
  let running = 0;
  return steps.map((s) => {
    const start = s.total ? 0 : running;
    running = s.total ? s.value : running + s.value;
    return { ...s, value: round2(s.value), start: round2(start), end: round2(running) };
  });
}
