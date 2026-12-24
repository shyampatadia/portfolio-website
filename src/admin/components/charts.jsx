import { useLayoutEffect, useRef, useState } from "react";

import { num } from "@/admin/lib/format";

function useElementWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;

    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect?.width ?? 0;
      setWidth(next);
    });
    observer.observe(node);
    setWidth(node.getBoundingClientRect().width);

    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

/*
  Visitors per day, week or month: first-timers at the bottom, people who had been
  here before on top. Hover or arrow keys read a column; the same numbers are in a
  screen-reader table.
*/
const KINDS = [
  { key: "fresh", label: "First visit", color: "var(--series-1)" },
  { key: "back", label: "Been here before", color: "var(--series-2)" },
];

export function VisitorColumns({ columns, height = 230, empty }) {
  const [wrapRef, width] = useElementWidth();
  const [cursor, setCursor] = useState(null);
  const pad = { top: 12, right: 4, bottom: 24, left: 26 };
  const innerWidth = Math.max(0, width - pad.left - pad.right);
  const innerHeight = height - pad.top - pad.bottom;
  const totals = columns.map((column) => column.fresh + column.back);
  const peak = Math.max(...totals);
  // Whole people only: steps of 1, 2, 5, 10...
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((n) => peak / n <= 4) || 10000;
  const top = Math.max(step, Math.ceil(peak / step) * step);
  const slot = innerWidth / columns.length;
  const bar = Math.max(3, Math.min(24, slot * 0.62));
  const yOf = (value) => pad.top + innerHeight * (1 - value / top);
  const every = Math.max(1, Math.ceil(columns.length / Math.max(1, Math.floor(innerWidth / 58))));

  const move = (event) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - pad.left;
    setCursor(Math.min(columns.length - 1, Math.max(0, Math.floor(x / slot))));
  };
  const onKeyDown = (event) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    setCursor((now) => Math.min(columns.length - 1, Math.max(0, (now ?? columns.length) + by)));
  };

  if (!peak) return <p className="panel-note">{empty}</p>;
  const active = cursor === null ? null : columns[Math.min(cursor, columns.length - 1)];

  return (
    <div className="trend" ref={wrapRef}>
      <div className="splitbar-key columns-key">
        {KINDS.map((kind) => <span className="splitbar-key-item" key={kind.key}><span className="splitbar-swatch" style={{ background: kind.color }} />{kind.label}</span>)}
      </div>
      <div className="columns-plot">
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`Visitors, ${columns[0].label} to ${columns[columns.length - 1].label}`} tabIndex={0}
            onPointerMove={move} onPointerDown={move} onPointerLeave={() => setCursor(null)} onFocus={(event) => { if (event.target.matches(":focus-visible")) setCursor(columns.length - 1); }} onBlur={() => setCursor(null)} onKeyDown={onKeyDown}>
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((tick) => (
              <g key={tick}>
                <line x1={pad.left} x2={width - pad.right} y1={yOf(tick)} y2={yOf(tick)} stroke={tick ? "var(--grid)" : "var(--baseline)"} shapeRendering="crispEdges" />
                <text x={pad.left - 8} y={yOf(tick) + 4} fontSize="11" textAnchor="end" fill="var(--axis-ink)">{num(tick)}</text>
              </g>
            ))}
            {active && <rect x={pad.left + cursor * slot} y={pad.top} width={slot} height={innerHeight} fill="var(--hover)" />}
            {columns.map((column, i) => {
              const x = pad.left + i * slot + (slot - bar) / 2;
              const parts = KINDS.filter((kind) => column[kind.key]);
              let base = 0;
              return <g key={column.from}>
                {parts.map((kind, n) => {
                  const from = yOf(base), to = yOf(base + column[kind.key]), last = n === parts.length - 1;
                  base += column[kind.key];
                  const low = n ? from - 2 : from, r = last ? Math.min(4, bar / 2, low - to) : 0; // 2px of air between the two
                  return <path key={kind.key} fill={kind.color} d={`M${x},${low}V${to + r}Q${x},${to} ${x + r},${to}H${x + bar - r}Q${x + bar},${to} ${x + bar},${to + r}V${low}Z`} />;
                })}
                {(columns.length - 1 - i) % every === 0 && <text x={pad.left + (i + 0.5) * slot} y={height - 6} fontSize="11" textAnchor="middle" fill="var(--axis-ink)">{column.short}</text>}
              </g>;
            })}
          </svg>
        )}
        {active && (
          <div className="trend-tip" style={{ left: Math.min(Math.max(pad.left + (cursor + 0.5) * slot, 82), Math.max(82, width - 82)), top: -8, transform: "translateX(-50%)" }}>
            <b>{active.label}</b>
            {KINDS.map((kind) => <span key={kind.key}><i style={{ background: kind.color }} />{kind.label}<b>{num(active[kind.key])}</b></span>)}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>Visitors</caption>
        <thead><tr><th>Period</th>{KINDS.map((kind) => <th key={kind.key}>{kind.label}</th>)}</tr></thead>
        <tbody>{columns.map((column) => <tr key={column.from}><th scope="row">{column.label}</th><td>{column.fresh}</td><td>{column.back}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

// Visits by weekday and three-hour block: one hue, darker for more. A real table, so every count can be read.
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BLOCKS = ["12am", "3am", "6am", "9am", "12pm", "3pm", "6pm", "9pm"];

export function TimeGrid({ times }) {
  const [at, setAt] = useState(null);
  const most = Math.max(...times.flat());
  const busiest = times.flatMap((row, day) => row.map((count, block) => ({ day, block, count }))).reduce((a, b) => (b.count > a.count ? b : a));
  const told = at || (most ? busiest : null);
  return (
    <div className="timegrid" onPointerLeave={() => setAt(null)}>
      <table>
        <caption>{told ? <>{at ? "" : "Busiest: "}{WEEKDAYS[told.day]}, {BLOCKS[told.block]} to {BLOCKS[(told.block + 1) % 8]}, <b>{num(told.count)} {told.count === 1 ? "visit" : "visits"}</b></> : "No visits in this period"}</caption>
        <thead><tr><td />{BLOCKS.map((block, i) => <th key={block} scope="col"><span className={i % 2 ? "sr-only" : undefined}>{block}</span></th>)}</tr></thead>
        <tbody>
          {times.map((row, day) => (
            <tr key={WEEKDAYS[day]}>
              <th scope="row">{WEEKDAYS[day]}</th>
              {row.map((count, block) => (
                <td key={BLOCKS[block]} onPointerEnter={() => setAt({ day, block, count })} onPointerDown={() => setAt({ day, block, count })}>
                  <span style={{ "--much": count ? `${22 + 78 * (count / most)}%` : "0%" }}><span className="sr-only">{count}</span></span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/*
  Magnitude across categories: one hue, never a rainbow. Name and value are
  always visible, which is also the relief the light-mode contrast WARN requires.
*/
export function BarList({ items, total, max: maxOverride, empty = "Nothing recorded yet" }) {
  if (!items.length) return <p className="panel-note">{empty}</p>;

  const max = maxOverride ?? Math.max(...items.map((item) => item.count));

  return (
    <div className="barlist">
      {items.map((item) => (
        <div className="barlist-row" key={item.label}>
          <span className="barlist-name" title={item.label}>
            {item.label}
          </span>
          <span className="barlist-value">
            {num(item.count)}
            {total ? (
              <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>
                {" "}
                · {Math.round((item.count / total) * 100)}%
              </span>
            ) : null}
          </span>
          <span className="barlist-track">
            <span
              className="barlist-fill"
              style={{ width: `${Math.max(2, (item.count / max) * 100)}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

// At most three categorical slots, which is the validated all-pairs limit.
const SPLIT_SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];

export function SplitBar({ items, empty = "Nothing recorded yet" }) {
  if (!items.length) return <p className="panel-note">{empty}</p>;

  const top = items.slice(0, 3);
  const rest = items.slice(3);
  const segments = rest.length
    ? [...top, { label: "Other", count: rest.reduce((sum, item) => sum + item.count, 0) }]
    : top;

  const total = segments.reduce((sum, item) => sum + item.count, 0) || 1;

  return (
    <div>
      <div className="splitbar">
        {segments.map((item, index) => (
          <span
            key={item.label}
            className="splitbar-seg"
            style={{
              width: `${(item.count / total) * 100}%`,
              background: SPLIT_SERIES[index] ?? "var(--ink-muted)",
            }}
          />
        ))}
      </div>
      <div className="splitbar-key">
        {segments.map((item, index) => (
          <span className="splitbar-key-item" key={item.label}>
            <span
              className="splitbar-swatch"
              style={{ background: SPLIT_SERIES[index] ?? "var(--ink-muted)" }}
            />
            {item.label} <b>{num(item.count)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

// Clarity's behavioural counts are problems, so they wear status colours with an
// icon and a label, never colour alone.
export function SignalRow({ items }) {
  return (
    <div style={{ display: "grid", gap: "0.6rem" }}>
      {items.map((item) => (
        <div
          key={item.label}
          style={{ display: "flex", alignItems: "baseline", gap: "0.6rem" }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              background: item.color,
              flexShrink: 0,
              transform: "translateY(-1px)",
            }}
          />
          <span style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>{item.label}</span>
          <span
            style={{
              marginLeft: "auto",
              fontVariantNumeric: "tabular-nums",
              fontWeight: 550,
              color: "var(--ink)",
            }}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

