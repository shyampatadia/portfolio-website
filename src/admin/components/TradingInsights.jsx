import { useCallback, useMemo, useState } from "react";
import { getTradingInsights } from "@/admin/lib/api";
import { Empty, ErrorNotice, Panel, PanelSkeleton, Segmented } from "@/admin/components/ui";
import { DivergingBar, SignedColumns } from "@/admin/components/TradingCharts";
import { useAsync } from "@/admin/lib/useAdmin";
import {
  afterBuckets, duration, enrichTrips, EXPIRY_BUCKETS, groupTrips, HOLD_BUCKETS, KIND_BUCKETS, observations,
  PREMIUM_BUCKETS, result, SEQUENCE_BUCKETS, summarize, TIME_SLOTS,
} from "@/admin/lib/tradingInsights";
import { count, money, percent, plural, pnlClass, rupees, shortDay, signed, signedRupees } from "@/admin/lib/tradingFormat";

const BASES = [{ value: "net", label: "After charges" }, { value: "gross", label: "Before charges" }];
const SIDES = [{ value: "all", label: "Calls and puts" }, { value: "call", label: "Calls" }, { value: "put", label: "Puts" }];
const FEW = 10;

export function TradingInsights({ year, broker, version, onViewDay }) {
  const load = useCallback((signal) => getTradingInsights(year, broker, signal), [year, broker]);
  const { data, error, reload } = useAsync(load, [year, broker, version]);
  const [basis, setBasis] = useState("net");
  const [side, setSide] = useState("all");
  const enriched = useMemo(() => data ? enrichTrips(data.trips) : [], [data]);
  const trips = useMemo(() => side === "all" ? enriched : enriched.filter((t) => t.kind === side), [enriched, side]);
  const s = useMemo(() => summarize(trips, basis), [trips, basis]);
  const notes = useMemo(() => observations(trips, basis), [trips, basis]);

  if (error) return <ErrorNotice error={error} onRetry={reload} />;
  if (!data) return <Panel><PanelSkeleton rows={6} /></Panel>;
  if (!enriched.length) return <Empty title="No completed trades yet" hint="A trade counts once a position in a contract opens and goes back to zero on the same day." />;

  const unknown = basis === "net" ? trips.filter((t) => t.net === null).length : 0;
  const estimated = trips.filter((t) => t.charges_estimated).length;
  const approximateExpiry = trips.some((t) => t.dteApproximate);
  const coverage = [
    `${plural(s.trades, "trade")} on ${plural(s.days, "day")}`,
    basis === "net" && estimated ? `${count(estimated)} with estimated Zerodha charges` : null,
    unknown ? `${count(unknown)} left out until their charges are known` : null,
    data.unclosed ? `${plural(data.unclosed, "position")} not closed the same day left out` : null,
  ].filter(Boolean).join(" · ");

  return <>
    <div className="insights-controls">
      <Segmented value={basis} onChange={setBasis} options={BASES} />
      <Segmented value={side} onChange={setSide} options={SIDES} />
      <p className="trading-caption">{coverage}</p>
    </div>

    {notes.length > 0 && <Panel title="What stands out" note={`${basis === "net" ? "After" : "Before"} charges${side === "all" ? "" : `, ${side}s only`}`}>
      <ul className="insight-list">{notes.map((n) => <li key={n.id}>{n.parts.map((p, i) => typeof p === "string" ? p : <strong key={i}>{p.b}</strong>)}</li>)}</ul>
    </Panel>}

    <section className="trading-facts" aria-label="Trade statistics">
      <Fact label="Trades" value={count(s.trades)} foot={s.days ? `${(s.trades / s.days).toFixed(1)} a day on average` : ""} />
      <Fact label="Win rate" value={percent(s.winRate)} foot={s.breakevenWinRate == null ? `${s.wins} won, ${s.losses} lost` : `Break-even needs ${percent(s.breakevenWinRate)}`} />
      <Fact label="Average win" value={signedRupees(s.averageWin)} tone={pnlClass(s.averageWin)} foot={s.best ? `Best ${signedRupees(result(s.best, basis))}` : "No wins yet"} />
      <Fact label="Average loss" value={signedRupees(s.averageLoss)} tone={pnlClass(s.averageLoss)} foot={s.worst ? `Worst ${signedRupees(result(s.worst, basis))}` : "No losses yet"} />
      <Fact label="Per trade" value={signedRupees(s.expectancy)} tone={pnlClass(s.expectancy)} foot={s.profitFactor == null ? "No losing trades" : `₹${s.profitFactor.toFixed(2)} won for every ₹1 lost`} />
      <Fact label="Typical hold" value={duration(s.medianHold)} foot={`Wins ${duration(s.medianHoldWin)} · losses ${duration(s.medianHoldLoss)}`} />
      <Fact label="Charges per trade" value={rupees(s.averageCharges)} foot={`${rupees(s.charges)} across ${plural(s.trades, "trade")}`} />
      <Fact label="Longest losing streak" value={plural(s.longestLosingRun, "trade")} foot={`${plural(s.erasedByCharges, "win")} lost to charges`} />
    </section>

    <div className="trading-pair">
      <TimeOfDay trips={trips} basis={basis} />
      <CallsAndPuts trips={enriched} basis={basis} selected={side} />
    </div>
    <div className="trading-pair trading-pair-even">
      <Buckets title="Holding time" head="Held for" note={`Typical win ${duration(s.medianHoldWin)}, typical loss ${duration(s.medianHoldLoss)}`} groups={groupTrips(trips, HOLD_BUCKETS, basis)} />
      <Buckets title="Trade number in the day" head="Trade" note="Across both accounts, by opening time" groups={groupTrips(trips, SEQUENCE_BUCKETS, basis)} />
    </div>
    <div className="trading-pair trading-pair-even">
      <Buckets title="After a win or a loss" head="When" note="Compared with the trade that closed just before" groups={groupTrips(trips, afterBuckets(basis), basis)}
        extra={{ head: "Avg qty", cell: (g) => g.summary.trades ? count(Math.round(g.summary.averageQuantity)) : "" }} />
      <Buckets title="Entry premium" head="Bought at" note="Option price when the trade opened" groups={groupTrips(trips, PREMIUM_BUCKETS, basis)} />
    </div>
    <div className="trading-pair trading-pair-even">
      <Buckets title="Days to expiry" head="Traded" note={approximateExpiry ? "Monthly expiries are worked out; see the notes below" : "On the day the trade opened"} groups={groupTrips(trips, EXPIRY_BUCKETS, basis)} />
      <BiggestTrades trips={trips} basis={basis} onViewDay={onViewDay} />
    </div>

    <details className="trading-method">
      <summary>How trades are put together</summary>
      <ul>
        <li><strong>A trade</strong> runs from the fill that opens a position in a contract until the position is back to zero the same day. Adding to it or exiting in parts stays within the same trade.</li>
        <li><strong>After charges:</strong> Dhan itemizes charges on every fill. Zerodha only settles a whole day, so that day's charges are shared across its orders (brokerage is charged per order); days without a statement yet use your average per order. Those trades are estimates.</li>
        <li><strong>Time of day</strong> uses when the trade opened. <strong>Within 2 minutes of a loss</strong> means a trade opened within two minutes of a losing trade closing, in either account.</li>
        <li><strong>Days to expiry:</strong> weekly contracts carry their date. Monthly contracts use the last expiry weekday of the month, learned from your weekly contracts, so an exchange holiday can move it by a day.</li>
        <li>Rows with fewer than {FEW} trades are marked "few trades". The statements at the top need at least 15 trades behind them.</li>
      </ul>
    </details>
  </>;
}

function Fact({ label, value, foot, tone = "" }) {
  return <div className="fact">
    <span className="fact-label">{label}</span>
    <strong className={`fact-value ${tone}`}>{value}</strong>
    <span className="fact-foot">{foot}</span>
  </div>;
}

function TimeOfDay({ trips, basis }) {
  const groups = groupTrips(trips, TIME_SLOTS, basis);
  const rows = groups.map((g) => ({ key: g.key, label: g.label, value: g.summary.trades ? g.summary.total : null, empty: !g.summary.trades, group: g }));
  const busiest = groups.reduce((best, g, i) => g.summary.trades > groups[best].summary.trades ? i : best, 0);
  return <Panel title="Time of day" note="Result by the half hour a trade opened">
    <SignedColumns rows={rows} initial={busiest} label="Result for each half hour of the trading day" readout={({ group: g }) => <>
      <strong>{g.long}</strong>
      {g.summary.trades ? <>
        <span>Result <b className={pnlClass(g.summary.total)}>{signedRupees(g.summary.total)}</b></span>
        <span>{plural(g.summary.trades, "trade")}</span>
        <span>Won <b>{percent(g.summary.winRate)}</b></span>
        <span>Per trade <b className={pnlClass(g.summary.expectancy)}>{signedRupees(g.summary.expectancy)}</b></span>
      </> : <span>No trades</span>}
    </>} />
  </Panel>;
}

function CallsAndPuts({ trips, basis, selected }) {
  const [calls, puts] = groupTrips(trips, KIND_BUCKETS, basis).map((g) => g.summary);
  const rows = [
    ["Trades", (s) => count(s.trades)],
    ["Result", (s) => signedRupees(s.total), (s) => pnlClass(s.total)],
    ["Win rate", (s) => percent(s.winRate)],
    ["Average win", (s) => signedRupees(s.averageWin), (s) => pnlClass(s.averageWin)],
    ["Average loss", (s) => signedRupees(s.averageLoss), (s) => pnlClass(s.averageLoss)],
    ["Per trade", (s) => signedRupees(s.expectancy), (s) => pnlClass(s.expectancy)],
    ["Typical hold", (s) => duration(s.medianHold)],
    ["Charges", (s) => rupees(s.charges)],
  ];
  const max = Math.max(Math.abs(calls.total), Math.abs(puts.total), 1);
  return <Panel title="Calls against puts" note="All trades, whichever filter is on" flush>
    <div className="trading-table-scroll"><table className="trading-table insights-compare">
      <thead><tr><th><span className="sr-only">Measure</span></th><th data-selected={selected === "call" || undefined}>Calls</th><th data-selected={selected === "put" || undefined}>Puts</th></tr></thead>
      <tbody>
        <tr className="insights-compare-bars"><td>Result</td>
          <td data-selected={selected === "call" || undefined}><DivergingBar value={calls.total} max={max} /></td>
          <td data-selected={selected === "put" || undefined}><DivergingBar value={puts.total} max={max} /></td></tr>
        {rows.map(([label, show, tone]) => <tr key={label}><td>{label}</td>
          {[[calls, "call"], [puts, "put"]].map(([summary, kind]) => <td key={kind} data-selected={selected === kind || undefined}
            className={summary.trades && tone ? tone(summary) : ""}>{summary.trades ? show(summary) : "None"}</td>)}
        </tr>)}
      </tbody>
    </table></div>
  </Panel>;
}

function Buckets({ title, head, note, groups, extra }) {
  const rows = groups.filter((g) => g.summary.trades > 0);
  const max = Math.max(...rows.map((g) => Math.abs(g.summary.total)), 1);
  return <Panel title={title} note={note} flush>
    {rows.length ? <div className="trading-table-scroll"><table className="trading-table trading-bars-table">
      <thead><tr><th>{head}</th><th className="col-bar"><span className="sr-only">Result, as a bar</span></th><th>Result</th><th>Won</th><th>Per trade</th>{extra && <th>{extra.head}</th>}</tr></thead>
      <tbody>{rows.map((g) => <tr key={g.key}>
        <td><strong>{g.label}</strong><span className="trading-cell-note">{plural(g.summary.trades, "trade")}{g.summary.trades < FEW ? " · few trades" : ""}{g.note ? ` · ${g.note}` : ""}</span></td>
        <td className="col-bar"><DivergingBar value={g.summary.total} max={max} /></td>
        <td className={pnlClass(g.summary.total)}>{signedRupees(g.summary.total)}</td>
        <td>{percent(g.summary.winRate)}</td>
        <td className={pnlClass(g.summary.expectancy)}>{signedRupees(g.summary.expectancy)}</td>
        {extra && <td>{extra.cell(g)}</td>}
      </tr>)}</tbody>
    </table></div> : <Empty title="No trades here yet" />}
  </Panel>;
}

function BiggestTrades({ trips, basis, onViewDay }) {
  const [which, setWhich] = useState("worst");
  const list = trips.filter((t) => result(t, basis) !== null)
    .sort((a, b) => which === "worst" ? result(a, basis) - result(b, basis) : result(b, basis) - result(a, basis))
    .slice(0, 8).filter((t) => which === "worst" ? result(t, basis) < 0 : result(t, basis) > 0);
  return <Panel title="Biggest trades" note="Choose a date to see its fills" flush
    aside={<Segmented value={which} onChange={setWhich} options={[{ value: "worst", label: "Losses" }, { value: "best", label: "Wins" }]} />}>
    {list.length ? <div className="trading-table-scroll"><table className="trading-table">
      <thead><tr><th>Opened</th><th className="tl">Contract</th><th>Held</th><th>Qty</th><th>Result</th></tr></thead>
      <tbody>{list.map((t) => <tr key={`${t.broker}:${t.symbol}:${t.opened_at}`}>
        <td><button type="button" className="trading-date-link" onClick={() => onViewDay(t.day)}>{shortDay(t.day)}, {t.opened_at.slice(11, 16)}</button></td>
        <td className="tl">{t.symbol}<span className="trading-cell-note">{money(t.entry_price)} to {money(t.exit_price)}</span></td>
        <td>{duration(t.hold_seconds)}</td>
        <td>{count(t.quantity)}</td>
        <td className={pnlClass(result(t, basis))}>{signed(result(t, basis))}{basis === "net" && t.charges != null && <span className="trading-cell-note">charges {money(t.charges)}{t.charges_estimated ? " est." : ""}</span>}</td>
      </tr>)}</tbody>
    </table></div> : <Empty title={which === "worst" ? "No losing trades" : "No winning trades"} />}
  </Panel>;
}
