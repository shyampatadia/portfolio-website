// Trade-level behaviour analysis for the Insights tab. A trade is a round trip
// built by the backend: one flat-to-flat cycle in one contract on one day.
import { parseContract } from "./tradingAnalysis.js";

const round2 = (n) => Math.round(n * 100) / 100;
const isNumber = (n) => typeof n === "number" && Number.isFinite(n);
const sum = (list) => list.reduce((total, n) => total + n, 0);
const DAY = 86400000;

export const result = (trip, basis = "net") => {
  const value = basis === "net" ? trip.net : trip.gross;
  return isNumber(value) ? value : null;
};

export function median(values) {
  const list = values.filter(isNumber).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
}

/* ---------- Expiry ---------- */

const MONTHS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const WEEKLY_MONTHS = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, O: 10, N: 11, D: 12 };
const MONTH_NAMES = Object.keys(MONTHS).join("|");
// Used only when the data has no weekly contracts to learn from. NSE moved its
// expiries to Tuesday and BSE to Thursday in September 2025.
const USUAL_EXPIRY_WEEKDAY = { NIFTY: 2, BANKNIFTY: 2, FINNIFTY: 2, MIDCPNIFTY: 2, SENSEX: 4, BANKEX: 4 };
const pad = (n) => String(n).padStart(2, "0");

/**
 * Expiry from a broker symbol. Zerodha weeklies carry the date (NIFTY26N0425900PE),
 * Zerodha monthlies only the month (SENSEX26OCT81000CE), Dhan the day and month
 * (NIFTY 02 DEC 26000 CALL). Returns { underlying, date } or { underlying, month }.
 */
export function parseExpiry(symbol = "", tradeDay = "") {
  const s = String(symbol).toUpperCase().trim();
  const sane = (date) => date >= tradeDay && Date.parse(date) - Date.parse(tradeDay) <= 120 * DAY ? date : null;
  let m = s.match(/^([A-Z&-]+)(\d{2})([1-9OND])(\d{2})\d+(?:\.\d+)?(CE|PE)$/);
  if (m) {
    const date = sane(`20${m[2]}-${pad(WEEKLY_MONTHS[m[3]])}-${m[4]}`);
    return date ? { underlying: m[1], date } : null;
  }
  m = s.match(new RegExp(`^([A-Z&-]+)(\\d{2})(${MONTH_NAMES})\\d*(?:\\.\\d+)?(CE|PE|FUT)$`));
  if (m) return { underlying: m[1], month: `20${m[2]}-${pad(MONTHS[m[3]])}` };
  m = s.match(new RegExp(`^([A-Z&-]+)\\s+(\\d{1,2})\\s+(${MONTH_NAMES})(?:\\s+(\\d{4}))?\\s+[\\d.]+\\s+(CALL|PUT|CE|PE)$`));
  if (m) {
    const year = Number(m[4] || tradeDay.slice(0, 4));
    let date = `${year}-${pad(MONTHS[m[3]])}-${pad(m[2])}`;
    if (!m[4] && date < tradeDay) date = `${year + 1}-${pad(MONTHS[m[3]])}-${pad(m[2])}`;
    date = sane(date);
    return date ? { underlying: m[1], date } : null;
  }
  return null;
}

/**
 * Expiry dates for every symbol. A monthly contract's date is the last usual
 * expiry weekday of its month, learned from the weekly contracts in the same data.
 */
export function expiryDates(trips) {
  const parsed = new Map();
  const weekdays = {};
  for (const t of trips) {
    if (parsed.has(t.symbol)) continue;
    const e = parseExpiry(t.symbol, t.day);
    parsed.set(t.symbol, e);
    if (e?.date) {
      const counts = weekdays[e.underlying] ||= {};
      const weekday = new Date(`${e.date}T00:00:00Z`).getUTCDay();
      counts[weekday] = (counts[weekday] || 0) + 1;
    }
  }
  const usual = (underlying) => {
    const counts = weekdays[underlying];
    if (counts) return Number(Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]);
    return USUAL_EXPIRY_WEEKDAY[underlying] ?? null;
  };
  const dates = new Map();
  for (const [symbol, e] of parsed) {
    if (!e) continue;
    if (e.date) { dates.set(symbol, { date: e.date, approximate: false }); continue; }
    const weekday = usual(e.underlying);
    if (weekday === null) continue;
    const [y, m] = e.month.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0));
    while (last.getUTCDay() !== weekday) last.setUTCDate(last.getUTCDate() - 1);
    dates.set(symbol, { date: last.toISOString().slice(0, 10), approximate: true });
  }
  return dates;
}

/* ---------- Enrichment ---------- */

/**
 * Adds what the analysis groups by: underlying, call or put, minute of the day,
 * the trade's number within its day, the trade that closed just before it (across
 * both accounts), the gap since then, and days to expiry.
 */
export function enrichTrips(trips) {
  const expiries = expiryDates(trips);
  const sorted = [...trips].sort((a, b) => Date.parse(a.opened_at) - Date.parse(b.opened_at));
  const byDay = new Map();
  return sorted.map((t) => {
    const { underlying, kind } = parseContract(t.symbol);
    const earlier = byDay.get(t.day) || [];
    const opened = Date.parse(t.opened_at);
    let previous = null;
    for (const p of earlier) {
      const closed = Date.parse(p.closed_at);
      if (closed <= opened && (!previous || closed > Date.parse(previous.closed_at))) previous = p;
    }
    const expiry = expiries.get(t.symbol);
    const dte = expiry ? Math.round((Date.parse(expiry.date) - Date.parse(t.day)) / DAY) : null;
    const row = {
      ...t, underlying, kind,
      minute: Number(t.opened_at.slice(11, 13)) * 60 + Number(t.opened_at.slice(14, 16)),
      sequence: earlier.length + 1,
      previous,
      gapSeconds: previous ? Math.round((opened - Date.parse(previous.closed_at)) / 1000) : null,
      dte: dte !== null && dte >= 0 ? dte : null,
      dteApproximate: Boolean(expiry?.approximate),
    };
    earlier.push(row);
    byDay.set(t.day, earlier);
    return row;
  });
}

/* ---------- Summaries ---------- */

export function summarize(trips, basis = "net") {
  const known = trips.filter((t) => result(t, basis) !== null);
  const values = known.map((t) => result(t, basis));
  const wins = known.filter((t) => result(t, basis) > 0);
  const losses = known.filter((t) => result(t, basis) < 0);
  const won = sum(wins.map((t) => result(t, basis)));
  const lost = -sum(losses.map((t) => result(t, basis)));
  const averageWin = wins.length ? won / wins.length : null;
  const averageLoss = losses.length ? lost / losses.length : null;
  let run = 0, longestLosingRun = 0;
  for (const v of values) { run = v < 0 ? run + 1 : 0; longestLosingRun = Math.max(longestLosingRun, run); }
  const charged = known.filter((t) => isNumber(t.charges));
  const byResult = [...known].sort((a, b) => result(a, basis) - result(b, basis));
  return {
    trades: known.length,
    days: new Set(known.map((t) => t.day)).size,
    wins: wins.length, losses: losses.length,
    total: round2(won - lost),
    won: round2(won), lost: round2(lost),
    winRate: known.length ? wins.length / known.length : null,
    averageWin: averageWin === null ? null : round2(averageWin),
    averageLoss: averageLoss === null ? null : round2(-averageLoss),
    payoff: averageWin !== null && averageLoss ? averageWin / averageLoss : null,
    breakevenWinRate: averageWin !== null && averageLoss ? averageLoss / (averageWin + averageLoss) : null,
    expectancy: known.length ? round2((won - lost) / known.length) : null,
    profitFactor: lost ? won / lost : null,
    medianHold: median(known.map((t) => t.hold_seconds)),
    medianHoldWin: median(wins.map((t) => t.hold_seconds)),
    medianHoldLoss: median(losses.map((t) => t.hold_seconds)),
    averageQuantity: known.length ? sum(known.map((t) => t.quantity)) / known.length : null,
    charges: round2(sum(charged.map((t) => t.charges))),
    averageCharges: charged.length ? round2(sum(charged.map((t) => t.charges)) / charged.length) : null,
    erasedByCharges: trips.filter((t) => t.gross > 0 && isNumber(t.net) && t.net <= 0).length,
    longestLosingRun,
    best: byResult.at(-1) && result(byResult.at(-1), basis) > 0 ? byResult.at(-1) : null,
    worst: byResult[0] && result(byResult[0], basis) < 0 ? byResult[0] : null,
  };
}

/** Summaries for each bucket, in bucket order. Empty buckets stay, with zero trades. */
export function groupTrips(trips, buckets, basis = "net") {
  return buckets.map((b) => ({ ...b, summary: summarize(trips.filter(b.test), basis) }));
}

const slot = (start) => {
  const label = (m) => `${Math.floor(m / 60)}:${pad(m % 60)}`;
  const end = Math.min(start + 30, 930);
  return { key: `t${start}`, label: label(start), long: `${label(start)} to ${label(end)}`, test: (t) => t.minute >= start && t.minute < end };
};
/** Half-hour slots from the 9:15 open to the 15:30 close, by when the trade opened. */
export const TIME_SLOTS = Array.from({ length: 13 }, (_, i) => slot(555 + i * 30));

export const HOLD_BUCKETS = [
  ["h0", "Under 30 seconds", 0, 30], ["h1", "30 seconds to 1 minute", 30, 60], ["h2", "1 to 2 minutes", 60, 120],
  ["h3", "2 to 5 minutes", 120, 300], ["h4", "5 to 15 minutes", 300, 900], ["h5", "15 to 60 minutes", 900, 3600], ["h6", "Over an hour", 3600, Infinity],
].map(([key, label, lo, hi]) => ({ key, label, test: (t) => t.hold_seconds >= lo && t.hold_seconds < hi }));

export const SEQUENCE_BUCKETS = [
  ["s1", "1st trade", 1, 1], ["s2", "2nd trade", 2, 2], ["s3", "3rd trade", 3, 3],
  ["s4", "4th and 5th", 4, 5], ["s6", "6th to 10th", 6, 10], ["s11", "11th onwards", 11, Infinity],
].map(([key, label, lo, hi]) => ({ key, label, test: (t) => t.sequence >= lo && t.sequence <= hi }));

export const PREMIUM_BUCKETS = [
  ["p0", "Under ₹25", 0, 25], ["p1", "₹25 to ₹50", 25, 50], ["p2", "₹50 to ₹100", 50, 100],
  ["p3", "₹100 to ₹200", 100, 200], ["p4", "₹200 and above", 200, Infinity],
].map(([key, label, lo, hi]) => ({ key, label, test: (t) => t.entry_price >= lo && t.entry_price < hi }));

export const EXPIRY_BUCKETS = [
  { key: "e0", label: "Expiry day", test: (t) => t.dte === 0 },
  { key: "e1", label: "1 day before", test: (t) => t.dte === 1 },
  { key: "e2", label: "2 to 3 days before", test: (t) => t.dte >= 2 && t.dte <= 3 },
  { key: "e4", label: "4 or more days before", test: (t) => t.dte >= 4 },
  { key: "eu", label: "Expiry not known", test: (t) => t.dte === null },
];

export const QUICK_REENTRY_SECONDS = 120;
/** How the trade before shaped the next one. The last row is a subset of "After a loss". */
export function afterBuckets(basis = "net") {
  const before = (t) => t.previous ? result(t.previous, basis) : null;
  return [
    { key: "a0", label: "First trade of the day", test: (t) => !t.previous },
    { key: "a1", label: "After a winning trade", test: (t) => before(t) > 0 },
    { key: "a2", label: "After a losing trade", test: (t) => before(t) < 0 },
    { key: "a3", label: "Within 2 minutes of a loss", note: "Part of the row above", test: (t) => before(t) < 0 && t.gapSeconds <= QUICK_REENTRY_SECONDS },
  ];
}

export const KIND_BUCKETS = [
  { key: "call", label: "Calls", test: (t) => t.kind === "call" },
  { key: "put", label: "Puts", test: (t) => t.kind === "put" },
];

/* ---------- Observations ---------- */

const MIN_SAMPLE = 15;
const rupee = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const amount = (n) => `${n < 0 ? "−" : ""}${rupee.format(Math.abs(n))}`;
const signedAmount = (n) => `${n > 0 ? "+" : ""}${amount(n)}`;
const pct = (n) => `${Math.round(n * 100)}%`;
export function duration(seconds) {
  if (!isNumber(seconds)) return "Not available";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`;
  return `${Math.floor(s / 3600)}h ${pad(Math.floor(s % 3600 / 60))}m`;
}
const made = (n) => n >= 0 ? "made" : "lost";

/**
 * Plain statements about the trades, strongest first. Each needs enough trades
 * behind it; a pattern in a handful of trades is left unsaid. Parts in { b } are
 * shown in bold.
 */
export function observations(trips, basis = "net") {
  const all = summarize(trips, basis);
  if (all.trades < MIN_SAMPLE) return [];
  const notes = [];
  const say = (id, ...parts) => notes.push({ id, parts });

  if (all.medianHoldWin !== null && all.medianHoldLoss !== null && all.wins >= MIN_SAMPLE && all.losses >= MIN_SAMPLE) {
    const ratio = all.medianHoldLoss / Math.max(all.medianHoldWin, 1);
    if (ratio >= 1.3) say("hold", "You held losing trades ", { b: `${ratio.toFixed(1)}×` }, ` as long as winning ones (${duration(all.medianHoldLoss)} against ${duration(all.medianHoldWin)}, typical trade).`);
    else if (ratio <= 1 / 1.3) say("hold", "Winning trades ran ", { b: `${(1 / ratio).toFixed(1)}×` }, ` longer than losing ones (${duration(all.medianHoldWin)} against ${duration(all.medianHoldLoss)}): losses are being cut quickly.`);
  }
  if (all.breakevenWinRate !== null) {
    const short = all.winRate < all.breakevenWinRate;
    say("payoff", `An average win made ${amount(all.averageWin)} and an average loss cost ${amount(-all.averageLoss)}. At that ratio you need to win `,
      { b: pct(all.breakevenWinRate) }, ` of trades to break even; you won `, { b: pct(all.winRate) }, short ? "." : ", which is enough.");
  }
  const worst = [...trips].filter((t) => result(t, basis) !== null).sort((a, b) => result(a, basis) - result(b, basis)).slice(0, 10);
  const worstTotal = sum(worst.map((t) => result(t, basis)));
  if (all.won > 0 && worstTotal < 0 && -worstTotal >= all.won * 0.4) {
    say("tail", "Your 10 worst trades cost ", { b: amount(-worstTotal) }, `, ${pct(-worstTotal / all.won)} of everything your ${all.wins} winning trades made.`);
  }
  const quick = trips.filter(afterBuckets(basis)[3].test);
  const quickSummary = summarize(quick, basis);
  if (quickSummary.trades >= MIN_SAMPLE) {
    say("revenge", `${quickSummary.trades} times you traded again within 2 minutes of a loss. Those trades won `, { b: pct(quickSummary.winRate) },
      ` and ${made(quickSummary.total)} ${amount(Math.abs(quickSummary.total))}, against a ${pct(all.winRate)} win rate overall.`);
  }
  const firstThree = summarize(trips.filter((t) => t.sequence <= 3), basis);
  const later = summarize(trips.filter((t) => t.sequence >= 6), basis);
  if (firstThree.trades >= MIN_SAMPLE && later.trades >= MIN_SAMPLE && later.expectancy < 0 && later.expectancy < firstThree.expectancy) {
    say("overtrading", `The first three trades of a day averaged ${signedAmount(firstThree.expectancy)} a trade. From the sixth trade on, they averaged `,
      { b: signedAmount(later.expectancy) }, ` across ${later.trades} trades, ${made(later.total)} ${amount(Math.abs(later.total))} in all.`);
  }
  const slots = groupTrips(trips, TIME_SLOTS, basis).filter((g) => g.summary.trades >= 10);
  if (slots.length >= 3) {
    const best = slots.reduce((a, b) => b.summary.total > a.summary.total ? b : a);
    const worstSlot = slots.reduce((a, b) => b.summary.total < a.summary.total ? b : a);
    if (best.summary.total > 0 || worstSlot.summary.total < 0) {
      say("time", best.summary.total > 0 ? `${best.long} was your strongest half hour (${signedAmount(best.summary.total)} over ${best.summary.trades} trades). ` : "",
        `${worstSlot.long} was the weakest: `, { b: signedAmount(worstSlot.summary.total) }, ` over ${worstSlot.summary.trades} trades.`);
    }
  }
  const [calls, puts] = groupTrips(trips, KIND_BUCKETS, basis).map((g) => g.summary);
  if (calls.trades >= MIN_SAMPLE && puts.trades >= MIN_SAMPLE) {
    say("sides", "Calls ", { b: `${made(calls.total)} ${amount(Math.abs(calls.total))}` }, ` over ${calls.trades} trades (${pct(calls.winRate)} won); puts `,
      { b: `${made(puts.total)} ${amount(Math.abs(puts.total))}` }, ` over ${puts.trades} (${pct(puts.winRate)} won).`);
  }
  const expiryDay = summarize(trips.filter((t) => t.dte === 0), basis);
  const otherDays = summarize(trips.filter((t) => t.dte !== null && t.dte > 0), basis);
  if (expiryDay.trades >= MIN_SAMPLE && otherDays.trades >= MIN_SAMPLE) {
    say("expiry", "On expiry days you averaged ", { b: `${signedAmount(expiryDay.expectancy)} a trade` }, ` (${pct(expiryDay.winRate)} won); on other days ${signedAmount(otherDays.expectancy)} (${pct(otherDays.winRate)} won).`);
  }
  if (basis === "net" && all.erasedByCharges >= 5) {
    say("charges", { b: `${all.erasedByCharges} trades` }, ` were profitable before charges and lost money after them. Charges averaged ${amount(all.averageCharges)} a trade.`);
  }
  const afterLoss = summarize(trips.filter(afterBuckets(basis)[2].test), basis);
  const afterWin = summarize(trips.filter(afterBuckets(basis)[1].test), basis);
  if (afterLoss.trades >= MIN_SAMPLE && afterWin.trades >= MIN_SAMPLE && afterLoss.averageQuantity >= afterWin.averageQuantity * 1.2) {
    say("size", "After a loss your next trade was ", { b: `${pct(afterLoss.averageQuantity / afterWin.averageQuantity - 1)} bigger` }, " on average than after a win.");
  }
  return notes;
}
