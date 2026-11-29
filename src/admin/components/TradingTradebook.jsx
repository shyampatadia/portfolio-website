import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { getTradePage } from "@/admin/lib/api";
import { Empty, ErrorNotice, Panel, PanelSkeleton, Segmented } from "@/admin/components/ui";
import { useAsync } from "@/admin/lib/useAdmin";
import { BROKER_LABELS, count, dayLabel, money, rupees } from "@/admin/lib/tradingFormat";

const SOURCES = { console: "Console import", kite: "Kite sync", dhan: "Dhan sync" };
const PAGE = 25;

export function TradingTradebook({ year, broker = "all", selectedDate, onClearDate, version }) {
  const [page, setPage] = useState(1);
  const [symbol, setSymbol] = useState("");
  const [search, setSearch] = useState("");
  const [side, setSide] = useState("");
  useEffect(() => { const timer = setTimeout(() => { setSearch(symbol.trim()); setPage(1); }, 250); return () => clearTimeout(timer); }, [symbol]);
  useEffect(() => setPage(1), [year, broker, selectedDate, side]);
  const params = useMemo(() => ({ year, broker, page, page_size: PAGE, ...(selectedDate ? { day: selectedDate } : {}), ...(search ? { symbol: search } : {}), ...(side ? { side } : {}) }), [year, broker, page, selectedDate, search, side]);
  const combined = broker === "all";
  const showCharges = broker !== "zerodha";
  const load = useCallback((signal) => getTradePage(params, signal), [params]);
  const { data, status, error, reload } = useAsync(load, [params, version]);
  const pages = Math.max(1, Math.ceil((data?.total || 0) / PAGE));
  const time = (iso) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

  return <Panel title="Tradebook" note={data ? `${count(data.total)} matching fills` : "Every saved fill"} flush>
    <div className="trading-filters">
      <label className="field"><span className="field-label">Contract</span><input type="search" placeholder="NIFTY, 26000, CE..." value={symbol} onChange={(e) => setSymbol(e.target.value)} /></label>
      <div className="field"><span className="field-label">Side</span><Segmented value={side} onChange={setSide} options={[{ value: "", label: "Both" }, { value: "BUY", label: "Buy" }, { value: "SELL", label: "Sell" }]} /></div>
      {selectedDate && <div className="field"><span className="field-label">Day</span><button type="button" className="trading-filter-chip" onClick={onClearDate} aria-label={`Clear the ${dayLabel(selectedDate)} filter`}>{dayLabel(selectedDate)} <X /></button></div>}
    </div>
    {error && <ErrorNotice error={error} onRetry={reload} />}
    {!data && status === "loading" && <div className="panel-body"><PanelSkeleton rows={5} /></div>}
    {data && <>
      {data.rows.length ? <div className="trading-table-scroll trading-scroll-tall"><table className="trading-table">
        <thead><tr><th>Filled at (IST)</th><th className="tl">Contract</th>{combined && <th className="tl">Account</th>}<th className="tl">Side</th><th>Quantity</th><th>Price</th><th>Value</th>{showCharges && <th>Charges</th>}<th className="tl">Source</th></tr></thead>
        <tbody>{data.rows.map((t) => <tr key={`${t.broker}:${t.traded_at.slice(0, 10)}:${t.exchange}:${t.trade_id}`}>
          <td>{time(t.traded_at)}</td>
          <td className="tl">{t.symbol}<span className="trading-cell-note">{t.exchange}</span></td>
          {combined && <td className="tl">{BROKER_LABELS[t.broker]}</td>}
          <td className="tl"><span className="trading-side" data-side={t.side}>{t.side === "BUY" ? "Buy" : "Sell"}</span></td>
          <td>{count(t.quantity)}</td><td>{money(t.price)}</td><td>{rupees(t.quantity * t.price)}</td>
          {showCharges && <td>{t.charges == null ? "" : money(t.charges)}</td>}
          <td className="tl trading-muted">{SOURCES[t.source] || t.source}</td>
        </tr>)}</tbody>
      </table></div> : <Empty title="No fills match these filters" hint={selectedDate ? "Clear the day filter to search the whole year." : undefined} />}
      <div className="trading-pagination">
        <span>Page {page} of {pages}</span>
        <div className="trading-actions">
          <button type="button" className="btn" disabled={page <= 1 || status === "refreshing"} onClick={() => setPage((n) => n - 1)}><ChevronLeft /> Newer</button>
          <button type="button" className="btn" disabled={page >= pages || status === "refreshing"} onClick={() => setPage((n) => n + 1)}>Older <ChevronRight /></button>
        </div>
      </div>
    </>}
  </Panel>;
}
