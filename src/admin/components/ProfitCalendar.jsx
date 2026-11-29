import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Panel, Segmented } from "@/admin/components/ui";
import { dailyPnl, pnlCell, pnlHighlights, PNL_LIMITS } from "@/admin/lib/tradingAnalysis";
import { count, dayLabel, longDay, money, plural, rupees, shortDay, signed, signedRupees } from "@/admin/lib/tradingFormat";

const BANDS = `Shade bands for both colours: up to ${PNL_LIMITS.map((n) => rupees(n)).join(", ")}, then above ${rupees(PNL_LIMITS.at(-1))}.`;

export function ProfitCalendar({ year, days, ledgerAsOf, selected, onSelect, onViewTrades }) {
  const [basis, setBasis] = useState("net");
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const scroll = useRef(null);
  const lookup = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const highlights = useMemo(() => pnlHighlights(days, basis), [days, basis]);
  const lastKnown = [...days].reverse().find((d) => dailyPnl(d, basis) !== null)?.date;
  const inspected = hovered || selected || lastKnown;
  const day = lookup.get(inspected);
  const cell = pnlCell(day, basis);
  // Markets are shut at weekends, so those rows only appear when a weekend session was traded.
  const rowsPerWeek = days.some((d) => d.fills > 0 && [0, 6].includes(new Date(`${d.date}T00:00:00Z`).getUTCDay())) ? 7 : 5;
  const cells = useMemo(() => {
    const list = [];
    for (let d = new Date(Date.UTC(year, 0, 1)); d <= new Date(Date.UTC(year, 11, 31)); d.setUTCDate(d.getUTCDate() + 1)) {
      const row = (d.getUTCDay() + 6) % 7;
      if (row >= rowsPerWeek) continue;
      if (!list.length) list.push(...Array.from({ length: row }, () => null));
      list.push({ date: d.toISOString().slice(0, 10), month: d.getUTCDate() <= 7 && !list.some((c) => c?.date.slice(0, 7) === d.toISOString().slice(0, 7)) ? d.toLocaleDateString("en", { month: "short", timeZone: "UTC" }) : null });
    }
    return list;
  }, [year, rowsPerWeek]);
  useEffect(() => { setHovered(null); setFocused(null); }, [year]);
  useEffect(() => {
    // On a phone, scroll the recorded period into view rather than an empty January.
    const first = days.find((d) => dailyPnl(d, basis) !== null);
    const node = first && scroll.current?.querySelector(`[data-date="${first.date}"]`);
    if (node && scroll.current.scrollWidth > scroll.current.clientWidth) scroll.current.scrollLeft = Math.max(0, node.offsetLeft - 85);
  }, [year, days, basis]);
  const weeks = Math.ceil(cells.length / rowsPerWeek);
  const basisWords = basis === "net" ? "after charges" : "before charges";
  const describe = (date) => {
    const d = lookup.get(date), c = pnlCell(d, basis);
    const text = c.kind === "unknown" ? "No trades" : c.kind === "pending" ? basis === "net" ? "Waiting for the funds statement" : "Result unknown: unmatched quantities" : `${c.value < 0 ? "Loss" : c.value > 0 ? "Profit" : "Break-even"} ${money(Math.abs(c.value))}`;
    return `${dayLabel(date)}: ${text}${d?.fills ? `, ${plural(d.fills, "fill")}` : ""}, ${basisWords}`;
  };
  const moveFocus = (e, index) => {
    const offset = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -rowsPerWeek, ArrowRight: rowsPerWeek }[e.key];
    if (!offset) return;
    e.preventDefault();
    e.currentTarget.parentElement.querySelector(`[data-index="${index + offset}"]`)?.focus();
  };
  const turnover = day ? (day.buy_value || 0) + (day.sell_value || 0) : 0;

  return <Panel title="Daily results" note={`${highlights.profitable} profit days · ${highlights.losing} loss days${highlights.pending ? ` · ${highlights.pending} pending` : ""}`}
    aside={<Segmented value={basis} onChange={setBasis} options={[{ value: "net", label: "After charges" }, { value: "gross", label: "Before charges" }]} />}>
    <div className="pnl-calendar-scroll" ref={scroll}>
      <div className="pnl-calendar-grid" style={{ "--weeks": weeks }}>
        <div className="pnl-months" aria-hidden="true">{Array.from({ length: weeks }, (_, w) => <span key={w}>{cells.slice(w * rowsPerWeek, (w + 1) * rowsPerWeek).find((d) => d?.month)?.month}</span>)}</div>
        <div className="pnl-weekdays" aria-hidden="true">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].slice(0, rowsPerWeek).map((d) => <span key={d}>{d}</span>)}</div>
        <div className="pnl-dates" style={{ "--rows": rowsPerWeek }} role="group" aria-label={`${year} daily results, ${basisWords}. Arrow keys move between days; Enter selects one.`} onMouseLeave={() => setHovered(null)}>
          {cells.map((d, i) => {
            if (!d) return <span key={`pad-${i}`} />;
            const c = pnlCell(lookup.get(d.date), basis);
            return <button key={d.date} type="button" className="pnl-day" data-date={d.date} data-index={i} data-kind={c.kind} data-level={c.level}
              aria-label={describe(d.date)} title={describe(d.date)} aria-pressed={selected === d.date}
              tabIndex={d.date === (focused || selected || lastKnown || `${year}-01-01`) ? 0 : -1}
              onMouseEnter={() => setHovered(d.date)} onFocus={() => { setFocused(d.date); setHovered(d.date); }}
              onBlur={() => setHovered(null)} onKeyDown={(e) => moveFocus(e, i)} onClick={() => { setHovered(null); onSelect(d.date); }} />;
          })}
        </div>
      </div>
    </div>

    <div className="pnl-foot">
      <div className="pnl-legend" title={BANDS}>
        <span>Loss</span>
        <span className="pnl-legend-ramp">{[5, 4, 3, 2, 1].map((l) => <i key={`l${l}`} className="pnl-day" data-kind="loss" data-level={l} />)}<i className="pnl-day" data-kind="flat" />{[1, 2, 3, 4, 5].map((l) => <i key={`p${l}`} className="pnl-day" data-kind="profit" data-level={l} />)}</span>
        <span>Profit</span>
        <span className="pnl-legend-key"><i className="pnl-day" data-kind="pending" /> Pending</span>
        <span className="pnl-legend-key"><i className="pnl-day" data-kind="unknown" /> No trades</span>
      </div>
      <div className="pnl-extremes">
        {[["Best", highlights.best], ["Worst", highlights.worst]].map(([label, d]) => <button type="button" key={label} className="pnl-extreme" disabled={!d} onClick={() => { setHovered(null); onSelect(d.date); }}>
          {label} <strong className={label === "Best" ? "trading-gain" : "trading-loss"}>{d ? signedRupees(dailyPnl(d, basis)) : "None yet"}</strong> {d && <span>{shortDay(d.date)}</span>}
        </button>)}
      </div>
    </div>

    <div className="pnl-day-detail" aria-live="polite">
      <div className="pnl-day-head">
        <span>{inspected ? longDay(inspected) : "Choose a day"}</span>
        <strong className={cell.kind === "loss" ? "trading-loss" : cell.kind === "profit" ? "trading-gain" : ""}>
          {cell.value === null ? cell.kind === "pending" ? basis === "net" ? "Waiting for statement" : "Result unknown" : "No trades" : signed(cell.value)}
        </strong>
        <span>{cell.value === null ? cell.kind === "pending" && basis === "net" ? "This day settles when its funds statement arrives." : cell.kind === "pending" ? "Buys and sells did not match on this day." : "Nothing was traded on this day." : basisWords}</span>
      </div>
      {day?.fills > 0 && <dl className="pnl-day-facts">
        <div><dt>Before charges</dt><dd>{day.gross_pnl == null ? "Not available" : signed(day.gross_pnl)}</dd></div>
        <div><dt>Charges & adjustments</dt><dd>{day.costs_and_adjustments == null ? "Not available" : money(-day.costs_and_adjustments)}</dd></div>
        {day.charges != null && <div><dt>Itemized by Dhan</dt><dd>{money(-day.charges)}</dd></div>}
        <div><dt>Fills</dt><dd>{count(day.fills)}</dd></div>
        {turnover > 0 && <div><dt>Traded value</dt><dd>{rupees(turnover)}</dd></div>}
      </dl>}
      {day?.fills > 0 && <button type="button" className="btn" onClick={() => onViewTrades(inspected)}>View trades <ChevronRight /></button>}
    </div>
    {basis === "net" && ledgerAsOf && <p className="trading-caption">Settled through {dayLabel(ledgerAsOf)}. Later trading days stay pending until their statement arrives.</p>}
  </Panel>;
}
