import { useRef, useState } from "react";
import { X } from "lucide-react";
import { commitTradingImport, previewTradingImport } from "@/admin/lib/api";
import { Empty, ErrorNotice, Panel } from "@/admin/components/ui";
import { LineChart } from "@/admin/components/TradingCharts";
import { BROKER_LABELS, count, dayLabel, istDateTime, money, plural, signed } from "@/admin/lib/tradingFormat";

const CATEGORIES = { deposit: "Deposit", withdrawal: "Withdrawal", fo_settlement: "F&O settlement", other: "Other" };
const NOTES = {
  zerodha: "Zerodha's ledger moves forward when you import a newer funds statement.",
  dhan: "Dhan's ledger refreshes about once an hour while Dhan is connected.",
  all: "Dhan's ledger refreshes about once an hour while connected. Zerodha's moves forward when you import a newer funds statement.",
};

export function TradingFunds({ h, broker }) {
  return <>
    <section className="stat-strip trading-funds-strip" aria-label="Money in and out">
      <Figure label="Deposited" value={money(h.deposits)} foot={`Into ${broker === "all" ? "both accounts" : BROKER_LABELS[broker]}`} />
      <Figure label="Withdrawn to bank" value={money(h.withdrawals)} foot="Includes quarterly settlements" />
      <Figure label="Net money added" value={money(h.net_funding)} foot="Deposits minus withdrawals" />
      <Figure label="Ledger balance" value={money(h.closing_balance)} foot={h.ledger_as_of ? `As of ${dayLabel(h.ledger_as_of)}` : "No statement yet"} />
    </section>
    <Panel title="Ledger balance" note="Cash in the trading ledger, including deposits and withdrawals">
      <LineChart points={h.daily} includeZero label="Ledger balance" series={[{ key: "ledger_balance", name: "Balance", color: "var(--series-1)", signed: false }]} />
    </Panel>
    <Ledger rows={h.ledger} combined={broker === "all"} opening={h.opening_balance} />
    <p className="trading-caption">{NOTES[broker]}</p>
    {h.imports.length > 0 && <details className="trading-more">
      <summary>{plural(h.imports.length, "imported report")}</summary>
      <div className="trading-table-scroll"><table className="trading-table">
        <thead><tr><th>Report</th><th className="tl">Covers</th><th>Records</th><th>Imported</th></tr></thead>
        <tbody>{h.imports.map((r, i) => <tr key={i}><td>{r.kind === "ledger" ? "Funds statement" : "Tradebook"}</td><td className="tl">{dayLabel(r.date_from)} to {dayLabel(r.date_to)}</td><td>{count(r.row_count)}</td><td>{istDateTime(r.imported_at)}</td></tr>)}</tbody>
      </table></div>
    </details>}
  </>;
}

function Figure({ label, value, foot }) {
  return <div className="stat"><span className="stat-label">{label}</span><span className="stat-value">{value}</span><span className="stat-foot">{foot}</span></div>;
}

function Ledger({ rows, combined, opening }) {
  const [category, setCategory] = useState("all");
  const filtered = rows.filter((r) => category === "all" || r.category === category);
  return <Panel title="Funds statement" note={`${plural(rows.length, "entry", "entries")} · opening balance ${money(opening)}`} flush
    aside={<label className="trading-select">Show <select value={category} onChange={(e) => setCategory(e.target.value)}>
      <option value="all">All entries</option>{Object.entries(CATEGORIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>}>
    {filtered.length ? <div className="trading-table-scroll trading-scroll-tall"><table className="trading-table">
      <thead><tr><th>Date</th>{combined && <th className="tl">Account</th>}<th className="tl">Description</th><th className="tl">Type</th><th>Amount</th><th>Balance</th></tr></thead>
      <tbody>{filtered.map((r) => <tr key={`${r.broker}:${r.entry_id}`}>
        <td>{dayLabel(r.posting_date)}</td>{combined && <td className="tl">{BROKER_LABELS[r.broker]}</td>}
        <td className="trading-description">{r.particulars}</td>
        <td className="tl"><span className="trading-tag" data-category={r.category}>{CATEGORIES[r.category] || r.category}</span></td>
        <td className={r.credit - r.debit < 0 ? "trading-loss" : r.credit - r.debit > 0 ? "trading-gain" : ""}>{signed(r.credit - r.debit)}</td>
        <td>{money(r.balance)}</td>
      </tr>)}</tbody>
    </table></div> : <Empty title="No entries of this type" />}
  </Panel>;
}

export function ImportReports({ onImported, onClose, toast }) {
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const input = useRef(null);
  const preview = async () => {
    setBusy(true); setError(null); setReceipts([]); setPreviews([]);
    try { setPreviews(await Promise.all(files.map((file) => previewTradingImport(file)))); }
    catch (e) { setError(e); }
    finally { setBusy(false); }
  };
  const commit = async () => {
    setBusy(true); setError(null);
    let completed = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const receipt = await commitTradingImport(files[i], previews[i].file_hash);
        setReceipts((rows) => [...rows, receipt]); completed++;
      }
      setFiles([]); setPreviews([]); if (input.current) input.current.value = "";
      toast("Reports imported. History updated.");
    } catch (e) { setError(e); }
    finally { setBusy(false); if (completed) onImported(); }
  };
  return <Panel title="Import Zerodha Console reports" note="Tradebook or funds statement, CSV, up to 5 MB each"
    aside={<button type="button" className="btn btn-ghost btn-icon" aria-label="Close import" onClick={onClose}><X /></button>}>
    <div className="trading-import">
      <label className="field" htmlFor="trading-reports"><span className="field-label">Choose files</span>
        <input id="trading-reports" ref={input} type="file" accept=".csv,text/csv" multiple disabled={busy}
          onChange={(e) => { setFiles(Array.from(e.target.files)); setPreviews([]); setReceipts([]); setError(null); }} /></label>
      <div className="trading-actions">
        <button type="button" className="btn" disabled={!files.length || busy} onClick={preview}>{busy && !previews.length ? "Checking..." : "Check files"}</button>
        {previews.length === files.length && previews.length > 0 && <button type="button" className="btn btn-primary" disabled={busy} onClick={commit}>
          {busy ? "Importing..." : `Import ${count(previews.reduce((n, p) => n + p.row_count, 0))} records`}</button>}
      </div>
    </div>
    {previews.length > 0 && <ul className="trading-import-list">{previews.map((p, i) => <li key={`${p.file_hash}:${i}`}>
      <strong>{p.kind === "ledger" ? "Funds statement" : "Tradebook"}</strong><span>{count(p.row_count)} records · {dayLabel(p.date_from)} to {dayLabel(p.date_to)}</span></li>)}</ul>}
    {error && <ErrorNotice error={error} />}
    {receipts.map((r, i) => <p key={i} role="status" className="trading-caption">{r.already_imported ? "Already imported; nothing was duplicated." : `Saved ${count(r.new_trades)} new fills and ${count(r.new_ledger_entries)} ledger entries.`}</p>)}
    <p className="trading-caption">Files are read in memory on the backend. Repeated reports and overlapping trades are skipped; a file with conflicting trades is rejected as a whole.</p>
  </Panel>;
}
