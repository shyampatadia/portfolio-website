import { Empty, Panel } from "@/admin/components/ui";
import { LineChart } from "@/admin/components/TradingCharts";
import { BROKER_LABELS, count, istDateTime, money, plural, pnlClass, signed } from "@/admin/lib/tradingFormat";

/** The latest broker snapshot: margin, open positions and delivery holdings. */
export function TradingLive({ data, combined }) {
  const t = data.totals;
  if (!t) return <Empty title="No snapshot yet" hint="Connect a broker to read its balances, positions and holdings. Snapshots are saved from then on." />;
  const open = data.positions.filter((p) => p.quantity !== 0);
  const closed = data.positions.length - open.length;
  return <>
    <section className="stat-strip trading-live-strip" aria-label="Latest account snapshot">
      <div className="stat"><span className="stat-label">Available margin</span><span className="stat-value">{money(t.available_margin)}</span><span className="stat-foot">Margin used {money(t.used_margin)}</span></div>
      <div className="stat"><span className="stat-label">Positions today</span><span className={`stat-value ${pnlClass(t.positions_pnl)}`}>{signed(t.positions_pnl)}</span><span className="stat-foot">{plural(open.length, "open position")}{closed ? `, ${count(closed)} closed` : ""}</span></div>
      <div className="stat"><span className="stat-label">Holdings value</span><span className="stat-value">{money(t.holdings_value)}</span><span className="stat-foot">Cost {money(t.invested)}</span></div>
      <div className="stat"><span className="stat-label">Unrealized on holdings</span><span className={`stat-value ${pnlClass(t.unrealized_pnl)}`}>{signed(t.unrealized_pnl)}</span><span className="stat-foot">{t.return_percent == null ? "No cost basis" : `${t.return_percent >= 0 ? "+" : "−"}${Math.abs(t.return_percent).toFixed(2)}% on cost`}</span></div>
    </section>
    <p className="trading-caption trading-snapshot-note">Snapshot saved {istDateTime(data.synced_at)}. Opening cash {money(t.cash)}. Margin is buying power, not a withdrawable balance.</p>

    <Panel title="Positions" note="Today's net positions, including ones closed during the day" flush>
      {data.positions.length ? <div className="trading-table-scroll"><table className="trading-table">
        <thead><tr><th>Contract</th>{combined && <th className="tl">Account</th>}<th className="tl">Product</th><th>Net quantity</th><th>P&L</th></tr></thead>
        <tbody>{data.positions.map((p) => <tr key={`${p.broker}:${p.exchange}:${p.symbol}:${p.product}`} data-closed={p.quantity === 0 || undefined}>
          <td>{p.symbol}<span className="trading-cell-note">{p.exchange}{p.quantity === 0 ? " · closed" : ""}</span></td>
          {combined && <td className="tl">{BROKER_LABELS[p.broker]}</td>}
          <td className="tl">{p.product}</td><td>{p.quantity}</td>
          <td className={pnlClass(p.pnl)}>{signed(p.pnl)}</td>
        </tr>)}</tbody>
      </table></div> : <Empty title="No positions today" />}
    </Panel>

    <Panel title="Holdings" note={plural(data.holdings.length, "instrument")} flush>
      {data.holdings.length ? <div className="trading-table-scroll"><table className="trading-table">
        <thead><tr><th>Instrument</th>{combined && <th className="tl">Account</th>}<th>Quantity</th><th>Avg. cost</th><th>Last price</th><th>Value</th><th>Unrealized</th></tr></thead>
        <tbody>{data.holdings.map((h) => <tr key={`${h.broker}:${h.exchange}:${h.symbol}`}>
          <td><strong>{h.symbol}</strong><span className="trading-cell-note">{h.exchange}</span></td>
          {combined && <td className="tl">{BROKER_LABELS[h.broker]}</td>}
          <td>{count(h.quantity)}</td><td>{money(h.average_price)}</td><td>{money(h.last_price)}</td><td>{money(h.value)}</td>
          <td className={pnlClass(h.pnl)}>{signed(h.pnl)}<span className="trading-cell-note">{h.invested ? `${h.pnl >= 0 ? "+" : "−"}${Math.abs(h.pnl / h.invested * 100).toFixed(1)}%` : ""}</span></td>
        </tr>)}</tbody>
      </table></div> : <Empty title="No delivery holdings" hint="Holdings appear after a successful sync." />}
    </Panel>

    <Panel title="Holdings value" note="Latest snapshot each day; buying and selling move it too">
      {data.activity.filter((d) => d.holdings_value != null).length < 2
        ? <Empty title="Needs two captured days" hint="Past values are never filled in; the line starts from the days this page saw." />
        : <LineChart points={data.activity} includeZero={false} breakAfterDays={4} label="Holdings value by day"
          series={[{ key: "holdings_value", name: "Holdings value", color: "var(--series-1)", signed: false }]} />}
    </Panel>
  </>;
}
