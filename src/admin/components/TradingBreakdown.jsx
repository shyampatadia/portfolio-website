import { useMemo, useState } from "react";
import { Empty, Panel, Segmented } from "@/admin/components/ui";
import { DivergingBar } from "@/admin/components/TradingCharts";
import { underlyingStats, weekdayStats } from "@/admin/lib/tradingAnalysis";
import { count, dayLabel, money, percent, plural, pnlClass, rupees, signed, signedRupees } from "@/admin/lib/tradingFormat";

const BASES = [{ value: "net", label: "After charges" }, { value: "gross", label: "Before charges" }];

export function TradingBreakdown({ h, onSelectDate }) {
  if (!h.active_days) return <Empty title="Nothing to break down yet" hint="Results by weekday, underlying and contract appear once trades are saved." />;
  return <>
    <div className="trading-pair trading-pair-even">
      <Weekdays days={h.daily} />
      <Underlyings instruments={h.instruments} />
    </div>
    <Instruments rows={h.instruments} />
    <DailyResults days={h.daily} onSelectDate={onSelectDate} />
  </>;
}

function Weekdays({ days }) {
  const [basis, setBasis] = useState("net");
  const rows = useMemo(() => weekdayStats(days, basis), [days, basis]);
  const max = Math.max(...rows.map((r) => Math.abs(r.total)), 1);
  return <Panel title="By weekday" note="Settled days" aside={<Segmented value={basis} onChange={setBasis} options={BASES} />} flush>
    {rows.length ? <div className="trading-table-scroll"><table className="trading-table trading-bars-table">
      <thead><tr><th>Day</th><th className="col-bar"><span className="sr-only">Total, as a bar</span></th><th>Total</th><th>Average day</th><th>Win rate</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.weekday}>
        <td><strong>{r.label}</strong><span className="trading-cell-note">{plural(r.days, "day")}</span></td>
        <td className="col-bar"><DivergingBar value={r.total} max={max} /></td>
        <td className={pnlClass(r.total)}>{signedRupees(r.total)}</td>
        <td className={pnlClass(r.average)}>{signedRupees(r.average)}</td>
        <td>{percent(r.winRate)}<span className="trading-cell-note">{r.wins} of {r.days}</span></td>
      </tr>)}</tbody>
    </table></div> : <Empty title="No settled days in this view" />}
  </Panel>;
}

function Underlyings({ instruments }) {
  const rows = useMemo(() => underlyingStats(instruments), [instruments]);
  const max = Math.max(...rows.map((r) => Math.abs(r.gross)), 1);
  const total = (side) => rows.reduce((sum, r) => sum + r[side].gross, 0);
  const anyOther = rows.some((r) => r.other.contracts);
  return <Panel title="By underlying" note="Before charges, matched days" flush>
    {rows.length ? <div className="trading-table-scroll"><table className="trading-table trading-bars-table">
      <thead><tr><th>Underlying</th><th className="col-bar"><span className="sr-only">Total, as a bar</span></th><th>Total</th><th>Calls</th><th>Puts</th>{anyOther && <th>Other</th>}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.underlying}>
        <td><strong>{r.underlying}</strong><span className="trading-cell-note">{plural(r.contracts, "contract")} · {plural(r.fills, "fill")}</span></td>
        <td className="col-bar"><DivergingBar value={r.gross} max={max} /></td>
        <td className={pnlClass(r.gross)}>{signedRupees(r.gross)}</td>
        <td className={pnlClass(r.call.gross)}>{r.call.contracts ? signedRupees(r.call.gross) : "None"}</td>
        <td className={pnlClass(r.put.gross)}>{r.put.contracts ? signedRupees(r.put.gross) : "None"}</td>
        {anyOther && <td className={pnlClass(r.other.gross)}>{r.other.contracts ? signedRupees(r.other.gross) : "None"}</td>}
      </tr>)}</tbody>
      {rows.length > 1 && <tfoot><tr>
        <td>All</td><td className="col-bar" />
        <td className={pnlClass(total("call") + total("put") + total("other"))}>{signedRupees(total("call") + total("put") + total("other"))}</td>
        <td className={pnlClass(total("call"))}>{signedRupees(total("call"))}</td>
        <td className={pnlClass(total("put"))}>{signedRupees(total("put"))}</td>
        {anyOther && <td className={pnlClass(total("other"))}>{signedRupees(total("other"))}</td>}
      </tr></tfoot>}
    </table></div> : <Empty title="No matched contracts yet" />}
  </Panel>;
}

function Instruments({ rows }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 12);
  const max = Math.max(...rows.map((r) => Math.abs(r.gross_pnl)), 1);
  return <Panel title="Contracts" note="Largest results first, before charges" flush
    aside={rows.length > 12 && <button type="button" className="btn btn-ghost" onClick={() => setAll((v) => !v)}>{all ? "Show top 12" : `Show all ${count(rows.length)}`}</button>}>
    {rows.length ? <div className="trading-table-scroll trading-scroll-tall"><table className="trading-table trading-bars-table">
      <thead><tr><th>Contract</th><th className="col-bar"><span className="sr-only">Result, as a bar</span></th><th>Result</th><th>Fills</th></tr></thead>
      <tbody>{shown.map((s) => <tr key={`${s.exchange}:${s.symbol}`}>
        <td>{s.symbol}<span className="trading-cell-note">{s.exchange}</span></td>
        <td className="col-bar"><DivergingBar value={s.gross_pnl} max={max} /></td>
        <td className={pnlClass(s.gross_pnl)}>{signed(s.gross_pnl)}</td>
        <td>{count(s.fills)}</td>
      </tr>)}</tbody>
    </table></div> : <Empty title="No matched contracts yet" hint="A contract appears once its buys and sells balance within a day." />}
  </Panel>;
}

function DailyResults({ days, onSelectDate }) {
  const rows = useMemo(() => days.filter((d) => d.fills > 0).reverse(), [days]);
  const itemized = rows.some((d) => d.charges != null);
  return <Panel title="Every trading day" note="Newest first. Choose a date to see it on the calendar." flush>
    <div className="trading-table-scroll trading-scroll-tall"><table className="trading-table">
      <thead><tr><th>Date</th><th>Fills</th><th>Traded value</th><th>Before charges</th><th>Charges & adjustments</th>{itemized && <th>Dhan itemized</th>}<th>After charges</th></tr></thead>
      <tbody>{rows.map((d) => <tr key={d.date}>
        <td><button type="button" className="trading-date-link" onClick={() => onSelectDate(d.date)}>{dayLabel(d.date)}</button></td>
        <td>{count(d.fills)}</td>
        <td>{rupees((d.buy_value || 0) + (d.sell_value || 0))}</td>
        <td className={pnlClass(d.gross_pnl)}>{d.gross_pnl == null ? "Unmatched" : signed(d.gross_pnl)}</td>
        <td>{d.costs_and_adjustments == null ? "" : money(-d.costs_and_adjustments)}</td>
        {itemized && <td>{d.charges == null ? "" : money(-d.charges)}</td>}
        <td className={pnlClass(d.net_settlement)}>{d.net_settlement == null ? "Pending" : signed(d.net_settlement)}</td>
      </tr>)}</tbody>
    </table></div>
  </Panel>;
}
