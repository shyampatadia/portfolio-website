// Shared money and date formatting for the trading screens. Negative amounts use
// a true minus sign so columns of figures line up and read cleanly.
const MINUS = "−";
const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const compactCurrency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });

export const NA = "Not available";
export const BROKER_LABELS = { zerodha: "Zerodha", dhan: "Dhan" };
export const SCOPE_LABELS = { all: "Zerodha and Dhan", zerodha: "Zerodha", dhan: "Dhan" };

const isNumber = (n) => typeof n === "number" && Number.isFinite(n);
const sign = (n, plus) => n < 0 ? MINUS : n > 0 && plus ? "+" : "";

/** ₹1,234.50, or −₹1,234.50 */
export const money = (n) => isNumber(n) ? sign(n) + exact.format(Math.abs(n)) : NA;
/** +₹1,234.50 / −₹1,234.50 */
export const signed = (n) => isNumber(n) ? sign(n, true) + exact.format(Math.abs(n)) : NA;
/** ₹1,235 */
export const rupees = (n) => isNumber(n) ? sign(n) + whole.format(Math.abs(n)) : NA;
/** +₹1,235 */
export const signedRupees = (n) => isNumber(n) ? sign(n, true) + whole.format(Math.abs(n)) : NA;
/** ₹1.2L, ₹56.3K: chart axes and tight labels only. */
export const shortMoney = (n) => isNumber(n) ? sign(n) + compactCurrency.format(Math.abs(n)) : "";
/** −6.5K: bar labels where the panel already says ₹. */
export const shortNumber = (n) => isNumber(n) ? sign(n, true) + compact.format(Math.abs(n)) : "";
export const percent = (n, digits = 0) => isNumber(n) ? `${(n * 100).toFixed(digits)}%` : NA;
export const count = (n) => (n || 0).toLocaleString("en-IN");
export const plural = (n, one, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const pnlClass = (n) => !isNumber(n) ? "" : n < 0 ? "trading-loss" : n > 0 ? "trading-gain" : "";

const utc = (day) => new Date(`${day}T00:00:00Z`);
/** 27 Nov 2026 */
export const dayLabel = (day) => day ? utc(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
/** 27 Nov */
export const shortDay = (day) => day ? utc(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "";
/** Fri, 27 Nov 2026 */
export const longDay = (day) => day ? utc(day).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
export const monthLabel = (month, style = "long") => utc(`${month}-01`).toLocaleDateString("en-IN", { month: style, year: style === "long" ? "numeric" : undefined, timeZone: "UTC" });

const IST = "Asia/Kolkata";
/** 10:41 am today, otherwise 30 Nov, 6:00 am. Always IST. */
export function istMoment(iso) {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const time = at.toLocaleTimeString("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit" });
  const day = (d) => d.toLocaleDateString("en-CA", { timeZone: IST });
  return day(at) === day(new Date()) ? time : `${at.toLocaleDateString("en-IN", { timeZone: IST, day: "numeric", month: "short" })}, ${time}`;
}
export const istDateTime = (iso) => iso ? `${new Date(iso).toLocaleString("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })} IST` : "";
export const currentYear = () => Number(new Date().toLocaleDateString("en-CA", { timeZone: IST, year: "numeric" }));
