import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";

import { getLeftOut, markOwner, unmarkOwner } from "@/admin/lib/api";
import { PersonRow, VisitHistory } from "@/admin/components/people";
import { Empty, ErrorNotice, Panel, PanelSkeleton, Segmented } from "@/admin/components/ui";
import { useAsync } from "@/admin/lib/useAdmin";
import { daysSeen, placeOf, useTraffic } from "@/admin/lib/traffic";
import { hostOf, num, timeAgo } from "@/admin/lib/format";

const VIEWS = [
  { value: "everyone", label: "Everyone" },
  { value: "back", label: "Came back" },
  { value: "resume", label: "Opened the resume" },
  { value: "left-out", label: "Left out" },
];
const REASONS = { you: "You", testing: "Local testing", bot: "Bot", hosting: "Hosting network" };
const PAGE = 50;

// `openId` comes from the address: a visitor to open, or "left-out".
export function Visitors({ toast, openId }) {
  const traffic = useTraffic();
  const [view, setView] = useState(openId === "left-out" ? "left-out" : "everyone");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(openId);
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState(false);

  async function setMine(ids, mine) {
    setBusy(true);
    try {
      for (const id of ids) await (mine ? markOwner : unmarkOwner)(id);
      toast(mine ? "Marked as you. All its visits are left out." : "This browser counts again.");
      traffic.refresh();
      return true;
    } catch (caught) {
      toast(caught.message || "Could not change that visitor", { tone: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const people = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (traffic.data?.people || []).map((person, i) => ({ ...person, order: i })).filter((person) => {
      if (view === "back" && daysSeen(person.visits) < 2) return false;
      if (view === "resume" && !person.visits.some((visit) => visit.resume)) return false;
      return !needle || [placeOf(person), person.browser, person.os, person.device_type,
        ...person.visits.flatMap((visit) => [visit.source, ...visit.sections, ...visit.posts, ...visit.projects])]
        .filter(Boolean).join(" ").toLowerCase().includes(needle);
    });
  }, [traffic.data, query, view]);
  // Opened from the Overview, someone further down the list still has to be on the page
  const at = people.findIndex((person) => person.id === openId);
  const visible = people.slice(0, Math.max(shown, at + 1));

  // Arriving from the Overview: bring the chosen person into view, once
  const found = at >= 0;
  useEffect(() => {
    if (found) document.querySelector(`[data-person="${CSS.escape(openId)}"]`)?.scrollIntoView({ block: "start" });
  }, [found]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="admin-screen">
      <div className="screen-lead">
        <Segmented value={view} onChange={(next) => { setView(next); setShown(PAGE); }} options={VIEWS} />
        <div className="screen-lead-controls">
          <label className="search">
            <Search size={14} aria-hidden="true" />
            <input className="input" type="search" placeholder="Place, source, section, browser" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search visitors" />
          </label>
          <button type="button" className="btn btn-icon btn-ghost" onClick={traffic.refresh} disabled={traffic.status === "refreshing"} aria-label="Read again">
            <RefreshCw className={traffic.status === "refreshing" ? "animate-spin" : undefined} />
          </button>
        </div>
      </div>

      {view === "left-out" ? (
        <LeftOut query={query} setMine={setMine} busy={busy} totals={traffic.data?.left_out} />
      ) : !traffic.data ? (
        traffic.status === "error" ? <ErrorNotice error={traffic.error} onRetry={traffic.reload} /> : <Panel title="Visitors"><PanelSkeleton rows={8} /></Panel>
      ) : (
        <Panel title={people.length === 1 ? "1 visitor" : `${num(people.length)} visitors`} note="last seen first, with what they opened last time" flush>
          {people.length ? (
            <>
              <ul className="people">
                {visible.map((person) => (
                  <PersonRow key={person.id} person={person} open={open === person.id} onToggle={() => setOpen(open === person.id ? null : person.id)}>
                    <VisitHistory person={person} action={
                      <div className="person-act">
                        <button type="button" className="btn" disabled={busy} onClick={() => setMine(person.ids, true)}>This is me</button>
                        <span>Leaves out every visit from this browser. You can undo it under Left out.</span>
                      </div>
                    } />
                  </PersonRow>
                ))}
              </ul>
              {visible.length < people.length && <button type="button" className="btn btn-ghost people-more" onClick={() => setShown(visible.length + PAGE)}>Show {num(Math.min(PAGE, people.length - visible.length))} more</button>}
            </>
          ) : <Empty title={query ? "Nobody matches that search" : "Nobody here yet"} hint={query ? "Try a country, LinkedIn, or a section name." : "Your own visits and robots are left out."} />}
        </Panel>
      )}
    </div>
  );
}

function LeftOut({ query, setMine, busy, totals }) {
  const load = useCallback((signal) => getLeftOut(250, signal), []);
  const { status, data, error, reload } = useAsync(load);
  if (!data) return status === "error" ? <ErrorNotice error={error} onRetry={reload} /> : <Panel title="Left out"><PanelSkeleton rows={8} /></Panel>;

  const needle = query.trim().toLowerCase();
  const rows = data.filter((visit) => !needle || [visit.page_path, visit.country, visit.city, visit.browser, visit.os, hostOf(visit.referrer), REASONS[visit.left_out]]
    .filter(Boolean).join(" ").toLowerCase().includes(needle));

  return (
    <Panel title="Left out" note={totals ? Object.entries(REASONS).map(([key, name]) => `${name} ${num(totals[key]?.views)}`).join(", ") + " page views" : null} aside={`latest ${num(rows.length)}`} flush>
      {rows.length ? (
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Why</th><th>Page</th><th>Device</th><th>Location</th><th className="num">When</th><th><span className="sr-only">Change</span></th></tr></thead>
            <tbody>
              {rows.map((visit, index) => (
                <tr key={`${visit.visitor_id}-${visit.created_at}-${index}`}>
                  <td><span className="chip">{REASONS[visit.left_out]}</span></td>
                  <td style={{ color: "var(--ink)" }}>{visit.page_path}</td>
                  <td>{visit.browser || "Unknown"} on {visit.os || "Unknown"}</td>
                  <td>{[visit.city, visit.country].filter(Boolean).join(", ") || "Unknown"}</td>
                  <td className="num">{timeAgo(visit.created_at)}</td>
                  <td>{visit.left_out === "you" && <button type="button" className="btn btn-ghost" disabled={busy} onClick={async () => { if (await setMine([visit.visitor_id], false)) reload(); }}>Count it again</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty title={query ? "Nothing matches that search" : "Nothing has been left out"} />}
    </Panel>
  );
}
