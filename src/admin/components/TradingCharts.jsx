import { useLayoutEffect, useRef, useState } from "react";
import { Empty } from "@/admin/components/ui";
import { longDay, money, monthLabel, shortDay, shortMoney, shortNumber, signed } from "@/admin/lib/tradingFormat";

const isNumber = (n) => typeof n === "number" && Number.isFinite(n);
const DAY = 86400000;

function useWidth(fallback = 640) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(node);
    setWidth(Math.max(240, node.getBoundingClientRect().width));
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Round axis steps (1, 2, 2.5, 5 x 10^n) so gridlines land on numbers people use. */
export function niceTicks(min, max, count = 5) {
  if (min === max) max = min + 1;
  const raw = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw);
  const ticks = [];
  for (let v = Math.floor(min / step) * step; v <= Math.ceil(max / step) * step + step / 2; v += step) ticks.push(Math.round(v * 100) / 100 || 0);
  return ticks;
}

function timeLabels(t0, t1) {
  if (t1 - t0 < 60 * DAY) return [t0, (t0 + t1) / 2, t1].map((t) => ({ t, label: shortDay(new Date(t).toISOString().slice(0, 10)) }));
  const labels = [];
  const first = new Date(t0);
  for (let m = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1); m <= t1; m = Date.UTC(new Date(m).getUTCFullYear(), new Date(m).getUTCMonth() + 1, 1)) {
    labels.push({ t: m, label: new Date(m).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }) });
  }
  return labels;
}

/**
 * Dated line chart, one y-axis. Hover or arrow keys move a crosshair; the readout
 * above the plot carries the exact values, so no number is printed on the line.
 */
export function LineChart({ points, series, height = 220, includeZero = true, breakAfterDays = null, area = false, label }) {
  const [wrap, width] = useWidth();
  const [cursor, setCursor] = useState(null);
  const valid = points.filter((d) => series.some((s) => isNumber(d[s.key])));
  if (!valid.length) return <Empty title="Nothing recorded yet" hint="Values appear here once the first day is saved." />;

  const values = valid.flatMap((d) => series.map((s) => d[s.key]).filter(isNumber));
  const ticks = niceTicks(includeZero ? Math.min(0, ...values) : Math.min(...values), includeZero ? Math.max(0, ...values) : Math.max(...values));
  const lo = ticks[0], hi = ticks.at(-1);
  const pad = { l: 58, r: 14, t: 10, b: 26 };
  const t0 = Date.parse(valid[0].date), t1 = Date.parse(valid.at(-1).date);
  const x = (d) => t1 > t0 ? pad.l + (Date.parse(d.date) - t0) / (t1 - t0) * (width - pad.l - pad.r) : (pad.l + width - pad.r) / 2;
  const y = (v) => pad.t + (hi - v) / (hi - lo || 1) * (height - pad.t - pad.b);
  const focusIndex = Math.min(cursor ?? valid.length - 1, valid.length - 1);
  const focus = valid[focusIndex];

  const segments = (key) => {
    const runs = [];
    let run = [];
    for (const d of valid) {
      if (!isNumber(d[key])) continue;
      const prev = run.at(-1);
      if (prev && breakAfterDays && Date.parse(d.date) - Date.parse(prev.date) > breakAfterDays * DAY) { runs.push(run); run = []; }
      run.push(d);
    }
    if (run.length) runs.push(run);
    return runs;
  };
  const line = (run, key) => run.map((d, i) => `${i ? "L" : "M"}${x(d).toFixed(1)},${y(d[key]).toFixed(1)}`).join("");
  const base = y(Math.max(lo, Math.min(0, hi)));

  const pick = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const mx = (event.clientX - box.left) * (width / box.width);
    let best = 0;
    valid.forEach((d, i) => { if (Math.abs(x(d) - mx) < Math.abs(x(valid[best]) - mx)) best = i; });
    setCursor(best);
  };
  const keys = (event) => {
    const moves = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setCursor(Math.max(0, Math.min(valid.length - 1, focusIndex + moves[event.key])));
  };

  return <div className="tchart" ref={wrap}>
    <div className="tchart-readout" aria-live="polite">
      <strong>{longDay(focus.date)}</strong>
      {series.map((s) => <span key={s.key}><i data-dash={s.dashed || undefined} style={{ "--swatch": s.color }} />{s.name} <b>{isNumber(focus[s.key]) ? (s.signed === false ? money(focus[s.key]) : signed(focus[s.key])) : "Not recorded"}</b></span>)}
    </div>
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" tabIndex="0" onPointerMove={pick} onPointerLeave={() => setCursor(null)} onKeyDown={keys}
      aria-label={`${label || series[0].name}. Use the left and right arrow keys to read each date.`}>
      {ticks.map((t) => <g key={t} className="tchart-grid">
        <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} data-zero={t === 0 && lo < 0 ? "" : undefined} />
        <text x={pad.l - 8} y={y(t) + 4} textAnchor="end">{shortMoney(t)}</text>
      </g>)}
      {timeLabels(t0, t1).filter((_, i, all) => (width - pad.l) / all.length >= 40 || i % 2 === 0).map(({ t, label: text }) => <text key={t} className="tchart-time" x={x({ date: new Date(t).toISOString() })} y={height - 6} textAnchor="middle">{text}</text>)}
      {series.map((s) => segments(s.key).map((run, i) => <g key={`${s.key}-${i}`}>
        {area && !s.dashed && run.length > 1 && <path className="tchart-area" d={`${line(run, s.key)}L${x(run.at(-1)).toFixed(1)},${base}L${x(run[0]).toFixed(1)},${base}Z`} style={{ fill: s.color }} />}
        <path className="tchart-line" d={line(run, s.key)} style={{ stroke: s.color }} strokeDasharray={s.dashed ? "5 4" : undefined} />
        {run.length === 1 && <circle cx={x(run[0])} cy={y(run[0][s.key])} r="2.5" style={{ fill: s.color }} />}
      </g>))}
      <line className="tchart-cursor" x1={x(focus)} x2={x(focus)} y1={pad.t} y2={height - pad.b} />
      {series.map((s) => isNumber(focus[s.key]) && <circle key={s.key} className="tchart-dot" cx={x(focus)} cy={y(focus[s.key])} r="4.5" style={{ fill: s.color }} />)}
    </svg>
  </div>;
}

/**
 * Signed columns from a zero line, each labelled with its value. rows are
 * { key, label, value, empty }: a null value draws a dashed "pending" outline
 * unless the row is marked empty (nothing happened there). readout(row) fills
 * the line above the chart for the hovered or focused column.
 */
export function SignedColumns({ rows, readout, label, height = 210, initial = rows.length - 1 }) {
  const [wrap, width] = useWidth(420);
  const [cursor, setCursor] = useState(null);
  if (!rows.length) return null;
  const values = rows.map((r) => r.value).filter(isNumber);
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const pad = { t: 20, b: 40 };
  const plot = height - pad.t - pad.b;
  const y = (v) => pad.t + (hi - v) / span * plot;
  const slot = width / rows.length;
  const bar = Math.min(34, slot * 0.6);
  const focus = rows[Math.max(0, Math.min(cursor ?? initial, rows.length - 1))];
  // On narrow screens label only the focused column and the extremes; the readout has the rest.
  const crowded = slot < 34;
  const labelled = (r) => !crowded || r === focus || r.value === Math.max(...values) || r.value === Math.min(...values);
  const keys = (event) => {
    const moves = { ArrowLeft: -1, ArrowRight: 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setCursor((c) => Math.max(0, Math.min(rows.length - 1, (c ?? initial) + moves[event.key])));
  };
  return <div className="tchart" ref={wrap}>
    <div className="tchart-readout" aria-live="polite">{readout(focus)}</div>
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" tabIndex="0" onKeyDown={keys} onPointerLeave={() => setCursor(null)}
      aria-label={`${label}. Use the left and right arrow keys to read each column.`}>
      <line className="tchart-baseline" x1="0" x2={width} y1={y(0)} y2={y(0)} />
      {rows.map((r, i) => {
        const cx = slot * i + slot / 2;
        const v = r.value;
        const known = isNumber(v);
        const top = known ? Math.min(y(v), y(0)) : y(0) - 6;
        const h = known ? Math.max(1.5, Math.abs(y(v) - y(0))) : 12;
        return <g key={r.key} className="tbar" data-focus={focus === r || undefined} onPointerEnter={() => setCursor(i)}>
          <rect className="tbar-hit" x={slot * i} y="0" width={slot} height={height} />
          {(known || !r.empty) && <rect className="tbar-fill" data-sign={!known ? "pending" : v < 0 ? "loss" : "profit"} x={cx - bar / 2} y={top} width={bar} height={h} rx="2" />}
          {known && labelled(r) && <text className="tbar-value" x={cx} y={v < 0 ? y(v) + 13 : y(v) - 6} textAnchor="middle">{shortNumber(v)}</text>}
          {(!crowded || i % 2 === 0 || r === focus) && <text className="tchart-time" x={cx} y={height - 8} textAnchor="middle">{r.label}</text>}
        </g>;
      })}
    </svg>
  </div>;
}

/** Monthly results after charges. */
export function MonthlyBars({ months }) {
  const rows = months.filter((m) => m.fills > 0).map((m) => ({ key: m.month, label: monthLabel(m.month, "short"), value: m.net_settlement, month: m }));
  if (!rows.length) return <Empty title="No months yet" hint="Months appear once trades are saved." />;
  return <SignedColumns rows={rows} label="Result after charges for each month" readout={({ month: m }) => <>
    <strong>{monthLabel(m.month)}</strong>
    <span>After charges <b className={m.net_settlement < 0 ? "trading-loss" : m.net_settlement > 0 ? "trading-gain" : ""}>{isNumber(m.net_settlement) ? signed(m.net_settlement) : "Pending"}</b></span>
    <span>Before charges <b>{isNumber(m.gross_pnl) ? signed(m.gross_pnl) : "Not available"}</b></span>
    <span>{m.fills.toLocaleString("en-IN")} fills</span>
  </>} />;
}

/** Signed magnitude bar for table rows: losses grow left of centre, profits right. */
export function DivergingBar({ value, max }) {
  const share = max && isNumber(value) ? Math.min(1, Math.abs(value) / max) * 50 : 0;
  return <span className="dbar" aria-hidden="true">
    <span className="dbar-fill" data-sign={value < 0 ? "loss" : "profit"} style={{ width: `${share}%`, [value < 0 ? "right" : "left"]: "50%" }} />
  </span>;
}

/** The balance walk: each step floats from the running total, totals sit on zero. */
export function MoneyBridge({ steps, labels, notes = {} }) {
  const ends = steps.flatMap((s) => [s.start, s.end]);
  const lo = Math.min(0, ...ends), hi = Math.max(0, ...ends);
  const at = (v) => (v - lo) / (hi - lo || 1) * 100;
  return <ol className="bridge">
    {steps.map((s) => {
      const left = at(Math.min(s.start, s.end)), right = at(Math.max(s.start, s.end));
      const tone = s.total ? "total" : s.key === "deposits" || s.key === "withdrawals" ? "funding" : s.key === "unexplained" ? "gap" : s.value < 0 ? "loss" : "profit";
      return <li key={s.key} data-tone={tone}>
        <span className="bridge-label">{labels[s.key]}{notes[s.key] && <small>{notes[s.key]}</small>}</span>
        <span className="bridge-track">
          {lo < 0 && <i className="bridge-zero" style={{ left: `${at(0)}%` }} />}
          <span className="bridge-bar" style={{ left: `${left}%`, width: `${Math.max(right - left, 0.6)}%` }} />
        </span>
        <span className={`bridge-value ${tone === "loss" || tone === "profit" ? `trading-${tone === "loss" ? "loss" : "gain"}` : ""}`}>{s.total ? money(s.value) : signed(s.value)}</span>
      </li>;
    })}
  </ol>;
}

/** Magnitude list in the admin's shared bar-list style: one hue, every row labelled. */
export function BarList({ rows, format = money }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  return <div className="barlist">
    {rows.map((r) => <div className="barlist-row" key={r.key}>
      <span className="barlist-name">{r.label}</span>
      <span className="barlist-value">{format(r.value)}</span>
      <div className="barlist-track"><div className="barlist-fill" style={{ width: `${Math.abs(r.value) / max * 100}%` }} /></div>
    </div>)}
  </div>;
}
