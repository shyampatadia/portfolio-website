import { useMemo, useState } from "react";
import { Empty, Panel } from "@/admin/components/ui";
import { ProfitCalendar } from "@/admin/components/ProfitCalendar";
import { BarList, LineChart, MoneyBridge, MonthlyBars } from "@/admin/components/TradingCharts";
import { moneyBridge, pnlHighlights, resultSplit, tradingStats } from "@/admin/lib/tradingAnalysis";
import {
  dayLabel, money, percent, plural, pnlClass, rupees, shortDay, signed, signedRupees,
} from "@/admin/lib/tradingFormat";

const CHARGES = [["brokerage", "Brokerage"], ["stt", "STT"], ["exchange", "Exchange charges"], ["gst", "GST"], ["stamp_duty", "Stamp duty"], ["sebi", "SEBI fee"]];

export function TradingOverview({ h, broker, selectedDate, onSelectDate, onViewTrades }) {
  const [compareGross, setCompareGross] = useState(false);
  const split = resultSplit(h);
  const bridge = moneyBridge(h);
  const stats = useMemo(() => tradingStats(h.daily), [h.daily]);
  const extremes = useMemo(() => pnlHighlights(h.daily), [h.daily]);
  if (!h.active_days) {
    return <Empty title="No trades saved for this year"
      hint={broker === "dhan" ? "Connect Dhan and its trade history fills in automatically." : "Connect a broker, or import a Zerodha tradebook and funds statement."} />;
  }
  const after = split?.after;
  const resultWord = after < 0 ? "Net loss" : after > 0 ? "Net profit" : "Net result";
  const yearStart = `${h.year}-01-01`;

  return <>
    <section className="panel trading-summary" aria-label="Result for the year">
      <div className="trading-summary-body">
        <div className="summary-result">
          <p className="summary-label">{resultWord} after charges</p>
          <strong className={`summary-amount ${pnlClass(after)}`} data-testid="net-trading-result">{split ? signed(after) : "Not available"}</strong>
          <p className="summary-period">{dayLabel(h.date_from)} to {dayLabel(h.date_to)} · {plural(h.active_days, "trading day")} · {plural(h.fill_count, "fill")}</p>
          {split && <dl className="summary-split">
            <div><dt>Before charges</dt><dd className={pnlClass(split.before)}>{signed(split.before)}</dd></div>
            <div><dt>Charges & adjustments</dt><dd>{money(-split.charges)}</dd></div>
            <div className="summary-split-total"><dt>After charges</dt><dd className={pnlClass(after)}>{signed(after)}</dd></div>
          </dl>}
          {split?.share && <p className="summary-share">Charges were <strong>{percent(split.share.value)}</strong> of your {split.share.of === "loss" ? "net loss" : "profit before charges"}.</p>}
          {h.charges_paid != null && <details className="summary-itemized">
            <summary>Itemized by Dhan <strong>{money(h.charges_paid)}</strong></summary>
            <BarList rows={CHARGES.filter(([key]) => key in h.charges_breakdown).map(([key, label]) => ({ key, label, value: h.charges_breakdown[key] })).sort((a, b) => b.value - a.value)} />
            <p className="trading-caption">From {plural(h.charged_fills, "Dhan fill")}. {broker === "all" ? "Zerodha does not itemize charges, so its share is only in the total above." : "The total above compares trades with Dhan's settlements, so it can differ slightly."}</p>
          </details>}
        </div>

        <div className="summary-bridge">
          <h2 className="summary-subtitle">Where the money went</h2>
          {bridge ? <MoneyBridge steps={bridge}
            labels={{ opening: `Balance on ${shortDay(yearStart)}`, deposits: "Deposits", withdrawals: "Withdrawn to bank", trading: "Trading before charges", charges: "Charges & adjustments", other: "Other ledger entries", unexplained: "Not explained by statements", closing: `Balance on ${shortDay(h.ledger_as_of)}` }}
            notes={{ withdrawals: h.withdrawals && broker !== "dhan" ? "Includes quarterly settlements" : null, unexplained: "Check statement coverage" }} />
            : <Empty title="No funds statement yet" hint={broker === "dhan" ? "Dhan's ledger arrives with the next sync." : "Import a Zerodha funds statement to see deposits, withdrawals and balance."} />}
        </div>
      </div>
    </section>

    {stats.days > 0 && <section className="trading-facts" aria-label="How your trading days went">
      <Fact label="Win rate" value={percent(stats.winRate)} foot={`${stats.wins} profit · ${stats.losses} loss days`} />
      <Fact label="Average profit day" value={signedRupees(stats.averageWin)} tone={pnlClass(stats.averageWin)}
        foot={extremes.best ? `Best ${signedRupees(extremes.best.net_settlement)} on ${shortDay(extremes.best.date)}` : "No profit days yet"} />
      <Fact label="Average loss day" value={signedRupees(stats.averageLoss)} tone={pnlClass(stats.averageLoss)}
        foot={extremes.worst ? `Worst ${signedRupees(extremes.worst.net_settlement)} on ${shortDay(extremes.worst.date)}` : "No loss days yet"} />
      <Fact label="Won for every ₹1 lost" value={stats.wonPerRupeeLost == null ? "No losses" : `₹${stats.wonPerRupeeLost.toFixed(2)}`}
        foot={`${rupees(stats.won)} won, ${rupees(stats.lost)} lost`} />
      <Fact label="Average trading day" value={signedRupees(stats.averageDay)} tone={pnlClass(stats.averageDay)} foot={`Over ${plural(stats.days, "settled day")}`} />
      <Fact label="Deepest drawdown" value={stats.drawdown ? rupees(-stats.drawdown.amount) : "None"} tone={stats.drawdown ? "trading-loss" : ""}
        foot={stats.drawdown ? `${stats.drawdown.from ? shortDay(stats.drawdown.from) : "Start of year"} to ${shortDay(stats.drawdown.to)}` : "Never below a previous high"} />
      <Fact label="Longest losing run" value={plural(stats.longestLossStreak, "day")}
        foot={stats.currentStreak ? `Latest: ${plural(stats.currentStreak.length, `${stats.currentStreak.kind} day`)} in a row` : `Longest winning run ${plural(stats.longestWinStreak, "day")}`} />
      <Fact label="Charges per trading day" value={rupees(stats.chargesPerDay)} foot={`${rupees(stats.charges)} over ${plural(stats.chargedDays, "day")}`} />
    </section>}

    {broker === "all" && h.by_broker.length > 1 && <Accounts rows={h.by_broker} />}

    <ProfitCalendar year={h.year} days={h.daily} ledgerAsOf={h.ledger_as_of} selected={selectedDate} onSelect={onSelectDate} onViewTrades={onViewTrades} />

    <div className="trading-pair">
      <Panel title="Running result" note="Settled days only; deposits and withdrawals excluded"
        aside={<label className="trading-check"><input type="checkbox" checked={compareGross} onChange={(e) => setCompareGross(e.target.checked)} /> Before charges</label>}>
        <LineChart points={h.daily} area label="Cumulative trading result"
          series={[{ key: "cumulative_net", name: "After charges", color: after < 0 ? "var(--pnl-loss-mark)" : "var(--pnl-profit-mark)" },
            ...(compareGross ? [{ key: "cumulative_gross", name: "Before charges", color: "var(--series-1)", dashed: true }] : [])]} />
      </Panel>
      <Panel title="Month by month" note="After charges, in ₹">
        <MonthlyBars months={h.monthly} />
      </Panel>
    </div>

    <details className="trading-method">
      <summary>How these numbers are worked out</summary>
      <ul>
        <li><strong>After charges</strong> is what each broker actually settled for the day, read from its funds statement or ledger.</li>
        <li><strong>Before charges</strong> matches each contract's buys and sells within the day. A day with unmatched quantities counts at its settled amount.</li>
        <li><strong>Charges & adjustments</strong> is the gap between the two on the same days: brokerage, taxes, exchange fees and any broker adjustments. Dhan also itemizes its charges on every fill.</li>
        <li><strong>Pending</strong> days have trades but no statement yet. Zerodha settles when you import a newer funds statement; Dhan refreshes about once an hour while connected.</li>
        <li>Day statistics use settled days only. Withdrawals include Zerodha's automatic quarterly settlements.</li>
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

function Accounts({ rows }) {
  return <Panel title="By account" flush>
    <div className="trading-table-scroll"><table className="trading-table">
      <thead><tr><th>Account</th><th>After charges</th><th>Before charges</th><th>Charges & adjustments</th><th>Deposited</th><th>Withdrawn</th><th>Ledger balance</th></tr></thead>
      <tbody>{rows.map((a) => {
        const split = resultSplit(a);
        return <tr key={a.broker}>
          <td><strong>{a.label}</strong><span className="trading-cell-note">{a.fills ? plural(a.fills, "fill") : "No fills yet"}</span></td>
          <td className={pnlClass(a.net_settlements)}>{signed(a.net_settlements)}</td>
          <td className={pnlClass(split?.before)}>{split ? signed(split.before) : "Not available"}</td>
          <td>{split ? money(-split.charges) : "Not available"}{a.charges_paid != null && <span className="trading-cell-note">Dhan itemized {money(a.charges_paid)}</span>}</td>
          <td>{money(a.deposits)}</td>
          <td>{money(a.withdrawals)}</td>
          <td>{money(a.closing_balance)}<span className="trading-cell-note">{a.ledger_as_of ? `As of ${dayLabel(a.ledger_as_of)}` : "No statement yet"}</span></td>
        </tr>;
      })}</tbody>
    </table></div>
  </Panel>;
}

