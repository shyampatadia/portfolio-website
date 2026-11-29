import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Link2, RefreshCw, Unplug, Upload } from "lucide-react";

import { connectTrading, disconnectTrading, getTradingDashboard, getTradingHistory, syncTrading } from "@/admin/lib/api";
import { ErrorNotice, Notice, Panel, PanelSkeleton, Segmented } from "@/admin/components/ui";
import { useAsync } from "@/admin/lib/useAdmin";
import { TradingOverview } from "@/admin/components/TradingOverview";
import { TradingBreakdown } from "@/admin/components/TradingBreakdown";
import { TradingInsights } from "@/admin/components/TradingInsights";
import { TradingTradebook } from "@/admin/components/TradingTradebook";
import { ImportReports, TradingFunds } from "@/admin/components/TradingFunds";
import { TradingLive } from "@/admin/components/TradingLive";
import { pendingDays } from "@/admin/lib/tradingAnalysis";
import { BROKER_LABELS, currentYear, dayLabel, istMoment, plural } from "@/admin/lib/tradingFormat";
import "@/styles/trading.css";

const VIEWS = [{ value: "all", label: "All accounts" }, { value: "zerodha", label: "Zerodha" }, { value: "dhan", label: "Dhan" }];
const TABS = [["overview", "Overview"], ["insights", "Insights"], ["breakdown", "Breakdown"], ["trades", "Trades"], ["funds", "Funds"], ["account", "Live account"]];
const LOGIN_ORIGINS = { zerodha: "https://kite.zerodha.com", dhan: "https://auth.dhan.co" };
const VIEW_KEY = "trading_broker_view";
const TAB_KEY = "trading_tab";

function remembered(key, allowed, fallback) {
  try {
    const value = window.localStorage.getItem(key);
    return allowed.includes(value) ? value : fallback;
  } catch { return fallback; }
}
function remember(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* the choice just isn't remembered */ }
}

export function Trading({ toast }) {
  const [year, setYear] = useState(currentYear);
  const [view, setView] = useState(() => remembered(VIEW_KEY, VIEWS.map((v) => v.value), "all"));
  const [tab, setTab] = useState(() => remembered(TAB_KEY, TABS.map(([id]) => id), "overview"));
  const [selectedDate, setSelectedDate] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [connecting, setConnecting] = useState(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [importVersion, setImportVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [syncErrors, setSyncErrors] = useState({});

  const load = useCallback((signal) => getTradingDashboard(year, view, signal), [year, view]);
  const { data, status, error, reload, setData } = useAsync(load, [year, view]);
  const updateData = useRef(setData);
  updateData.current = setData;
  const historyVersion = `${data?.synced_at || ""}:${importVersion}`;
  const loadHistory = useCallback((signal) => getTradingHistory(year, view, signal), [year, view]);
  const history = useAsync(loadHistory, [year, view, historyVersion]);
  const h = history.data;

  const changeView = (next) => { setView(next); setSyncErrors({}); setSelectedDate(null); remember(VIEW_KEY, next); if (next === "dhan") setShowImport(false); };
  const changeTab = (next) => { setTab(next); remember(TAB_KEY, next); };

  // Saved history is useful even if a broker is slow or unavailable. Never hold
  // the workspace behind fresh broker requests; each broker reports its own error.
  useEffect(() => {
    if (!data?.connected || document.visibilityState === "hidden") { setSyncing(false); return undefined; }
    const controller = new AbortController();
    let alive = true;
    setSyncing(true);
    syncTrading(year, view, controller.signal)
      .then((next) => { if (alive) { updateData.current(next); setSyncError(null); setSyncErrors(next.sync_errors || {}); } })
      .catch((err) => { if (alive && err.name !== "AbortError" && err.status !== 401) setSyncError(err.message); })
      .finally(() => { if (alive) setSyncing(false); });
    return () => { alive = false; controller.abort(); };
  }, [year, view, data?.connected, importVersion]);

  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") { setImportVersion((n) => n + 1); reload(); } };
    const timer = window.setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  const refresh = () => { setImportVersion((n) => n + 1); reload(); };

  const connect = async (broker) => {
    setConnecting(broker);
    try {
      const { url } = await connectTrading(broker);
      if (new URL(url).origin !== LOGIN_ORIGINS[broker]) throw new Error(`Unexpected ${BROKER_LABELS[broker]} login address.`);
      window.location.assign(url);
    } catch (err) {
      toast(err.message, { tone: "error" });
      setConnecting(null);
    }
  };

  const disconnect = async (broker) => {
    setDisconnecting(true);
    try {
      await disconnectTrading(broker);
      setConfirmDisconnect(null);
      toast(`${BROKER_LABELS[broker]} disconnected. Saved history stays.`);
      reload();
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setDisconnecting(false);
    }
  };

  const brokers = (data?.brokers || []).filter((b) => view === "all" || b.broker === view);
  const busy = status === "loading" || status === "refreshing" || syncing || history.status === "refreshing";
  const years = [...new Set([year, ...(h?.available_years || []), currentYear()])].sort((a, b) => b - a);
  const pending = h ? pendingDays(h.daily) : [];
  const selectDay = (day) => { setSelectedDate(day); changeTab("overview"); };
  const viewTrades = (day) => { setSelectedDate(day); changeTab("trades"); };
  const tabKeys = (event) => {
    const index = TABS.findIndex(([id]) => id === tab);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const id = TABS[(next + TABS.length) % TABS.length][0];
    changeTab(id);
    document.getElementById(`trading-tab-${id}`)?.focus();
  };

  return (
    <div className="admin-screen trading-screen" aria-busy={busy}>
      <header className="trading-head">
        <div className="trading-head-scope">
          <Segmented value={view} onChange={changeView} options={VIEWS} />
          <label className="trading-select"><span className="sr-only">Year</span>
            <select value={year} onChange={(e) => { setSelectedDate(null); setYear(Number(e.target.value)); }}>{years.map((y) => <option key={y}>{y}</option>)}</select>
          </label>
        </div>
        <div className="trading-actions">
          {view !== "dhan" && data?.configured && <button type="button" className="btn btn-ghost" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport}><Upload /> Import reports</button>}
          <button type="button" className="btn" onClick={refresh} disabled={busy || !data?.configured}>
            <RefreshCw className={busy ? "trading-spin" : undefined} /> {busy ? "Refreshing" : "Refresh"}
          </button>
        </div>
      </header>

      {error && <ErrorNotice error={error} onRetry={reload} />}
      {!data && status === "loading" && <Panel><PanelSkeleton rows={6} /></Panel>}
      {data && !data.configured && <SetupPanel brokers={brokers} />}

      {data?.configured && <>
        <section className="trading-connections" aria-label="Broker connections">
          {brokers.map((b) => <Connection key={b.broker} status={b} connecting={connecting === b.broker} onConnect={() => connect(b.broker)}
            confirming={confirmDisconnect === b.broker} disconnecting={disconnecting} error={syncErrors[b.broker]}
            onAskDisconnect={() => setConfirmDisconnect(b.broker)} onCancel={() => setConfirmDisconnect(null)} onDisconnect={() => disconnect(b.broker)} />)}
        </section>
        {syncError && <Notice>Couldn't refresh the accounts: {syncError} Saved history is still shown.</Notice>}
        {showImport && <ImportReports toast={toast} onClose={() => setShowImport(false)} onImported={refresh} />}

        <nav className="trading-tabs" role="tablist" aria-label="Trading views" onKeyDown={tabKeys}>
          {TABS.map(([id, label]) => <button key={id} id={`trading-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="trading-tabpanel"
            tabIndex={tab === id ? 0 : -1} onClick={() => changeTab(id)}>{label}</button>)}
        </nav>

        <div className="trading-tabpanel" id="trading-tabpanel" role="tabpanel" aria-labelledby={`trading-tab-${tab}`}>
          {(tab === "overview" || tab === "breakdown") && h && (pending.length > 0 || h.incomplete_days > 0) && <div className="trading-coverage">
            {pending.length > 0 && <p><strong>{plural(pending.length, "trading day")}</strong> since {dayLabel(pending[0].date)} {pending.length === 1 ? "is" : "are"} waiting for a funds statement, so {pending.length === 1 ? "it is" : "they are"} not in the after-charges figures yet.
              {view !== "dhan" && pending.some((d) => d.date > (h.by_broker.find((b) => b.broker === "zerodha")?.ledger_as_of || "")) && <button type="button" className="trading-link" onClick={() => setShowImport(true)}>Import a Zerodha statement</button>}</p>}
            {h.incomplete_days > 0 && <p><strong>{plural(h.incomplete_days, "day")}</strong> had unmatched buy and sell quantities, so {h.incomplete_days === 1 ? "its" : "their"} before-charges result is unknown.</p>}
          </div>}

          {tab === "insights" ? <TradingInsights year={year} broker={view} version={historyVersion} onViewDay={viewTrades} />
            : tab === "trades" ? <TradingTradebook year={year} broker={view} selectedDate={selectedDate} onClearDate={() => setSelectedDate(null)} version={historyVersion} />
            : tab === "account" ? <TradingLive data={data} combined={view === "all"} />
            : <>
              {history.error && <ErrorNotice error={history.error} onRetry={history.reload} />}
              {!h && history.status === "loading" && <Panel><PanelSkeleton rows={6} /></Panel>}
              {h && tab === "overview" && <TradingOverview h={h} broker={view} selectedDate={selectedDate} onSelectDate={setSelectedDate} onViewTrades={viewTrades} />}
              {h && tab === "breakdown" && <TradingBreakdown h={h} onSelectDate={selectDay} />}
              {h && tab === "funds" && <TradingFunds h={h} broker={view} />}
            </>}
        </div>
        <p className="trading-caption trading-foot">Connected accounts refresh every minute while this page is open. Records stay in your private database.</p>
      </>}
    </div>
  );
}

function Connection({ status, connecting, onConnect, confirming, disconnecting, onAskDisconnect, onCancel, onDisconnect, error }) {
  const { broker, label, configured, connected, needs_reconnect: expired } = status;
  const state = !configured ? "setup" : error ? "error" : connected ? "connected" : expired ? "expired" : "idle";
  const word = { setup: "Not set up", error: "Refresh failed", connected: "Connected", expired: "Login expired", idle: "Not connected" }[state];
  const detail = {
    setup: "Add its keys to the backend; see backend/TRADING.md.",
    error: `${error} Saved history is still shown.`,
    connected: [status.synced_at && `Saved ${istMoment(status.synced_at)}`, status.session_expires_at && `login valid until ${istMoment(status.session_expires_at)}`].filter(Boolean).join(" · "),
    expired: `${broker === "zerodha" ? "Kite" : "Dhan"} needs a fresh login each day. History stays saved.`,
    idle: broker === "dhan" ? "Connecting also fills in Dhan's trade history and ledger." : "Connect to save today's trades and balances.",
  }[state];
  return <div className="trading-connection" data-state={state}>
    <span className="trading-connection-name"><i aria-hidden="true" />{label}</span>
    <span className="trading-connection-state">{word}</span>
    <span className="trading-connection-detail">{detail}</span>
    <span className="trading-connection-actions">
      {configured && !connected && <button type="button" className="btn btn-primary" onClick={onConnect} disabled={connecting}>
        <Link2 /> {connecting ? "Opening..." : expired ? "Reconnect" : "Connect"}</button>}
      {connected && (confirming ? <>
        <span className="trading-caption">Stop syncing {label}?</span>
        <button type="button" className="btn" disabled={disconnecting} onClick={onDisconnect}>{disconnecting ? "Disconnecting..." : "Disconnect"}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Keep</button>
      </> : <button type="button" className="btn btn-ghost btn-icon" onClick={onAskDisconnect} aria-label={`Disconnect ${label}`} title={`Disconnect ${label}`}><Unplug /></button>)}
    </span>
  </div>;
}

function SetupPanel({ brokers }) {
  const needs = brokers.filter((b) => !b.configured).map((b) => b.broker);
  return (
    <Panel title="Connect your trading accounts">
      <p className="trading-intro">See what you deposited, what you made or lost after charges, and how each day went. Records stay in private Supabase tables.</p>
      {needs.includes("zerodha") && <ol className="trading-setup" aria-label="Zerodha setup">
        <li><a href="https://developers.kite.trade/" target="_blank" rel="noreferrer">Create a Kite Connect app <ExternalLink size={13} /></a> for your Zerodha account.</li>
        <li>Add its API key, secret and the encryption key to the backend.</li>
      </ol>}
      {needs.includes("dhan") && <ol className="trading-setup" aria-label="Dhan setup">
        <li>On <a href="https://web.dhan.co/" target="_blank" rel="noreferrer">web.dhan.co <ExternalLink size={13} /></a>, open Profile, then Trading APIs, and create an API key.</li>
        <li>Add your Dhan client ID, API key and API secret to the backend.</li>
      </ol>}
      <p className="trading-caption">Run the trading migrations in Supabase first; the steps are in <code>backend/TRADING.md</code>. Keys never belong in the frontend or a Git commit.</p>
    </Panel>
  );
}
