import { ChevronDown, FileDown, FileText, Monitor, NotebookPen, Smartphone, Tablet } from "lucide-react";

import { daysSeen, placeOf, sourceOf } from "@/admin/lib/traffic";
import { timeAgo } from "@/admin/lib/format";

const deviceIcon = { desktop: Monitor, mobile: Smartphone, tablet: Tablet };
const words = (slug) => slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()).replace("Github", "GitHub");
const stamp = (time) => new Date(time).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

// What someone opened during a visit, in order.
export function Trail({ visit }) {
  const empty = !visit.sections.length && !visit.posts.length && !visit.projects.length && !visit.resume;
  return (
    <span className="trail">
      {visit.sections.map((name) => <span key={name}>{words(name)}</span>)}
      {visit.projects.map((slug) => <span key={slug}>{words(slug)}</span>)}
      {visit.posts.map((slug) => <span key={slug} className="trail-key" title={words(slug)}><NotebookPen size={12} aria-hidden="true" />Post</span>)}
      {visit.resume && <span className="trail-key">{visit.resume === "download" ? <FileDown size={12} aria-hidden="true" /> : <FileText size={12} aria-hidden="true" />}{visit.resume === "download" ? "Downloaded resume" : "Resume"}</span>}
      {empty && <em>Opened the site, nothing more recorded</em>}
    </span>
  );
}

export function PersonRow({ person, open, onToggle, children }) {
  const Icon = deviceIcon[String(person.device_type || "").toLowerCase()] || Monitor;
  const latest = person.visits[person.visits.length - 1];
  const days = daysSeen(person.visits);
  return (
    <li className="person" data-person={person.id} data-open={open || undefined}>
      <button type="button" className="person-head" aria-expanded={children ? open : undefined} onClick={onToggle}>
        <span className="person-icon"><Icon size={16} aria-hidden="true" /></span>
        <span className="person-who">
          <b>{placeOf(person)}</b>
          <span>{[person.browser, person.os].filter(Boolean).join(" on ") || "Unknown browser"}</span>
        </span>
        <span className="person-source">
          <b>{sourceOf(person.visits)}</b>
          <span>{person.visits.length === 1 ? "1 visit" : `${person.visits.length} visits${days > 1 ? ` on ${days} days` : ""}`}</span>
        </span>
        <Trail visit={latest} />
        <time dateTime={latest.at} title={stamp(latest.time)}>{timeAgo(latest.time)}</time>
        <ChevronDown size={15} className="person-more" aria-hidden="true" />
      </button>
      {open && children}
    </li>
  );
}

export function VisitHistory({ person, action }) {
  return (
    <div className="person-body">
      <ol>
        {[...person.visits].reverse().map((visit) => (
          <li key={visit.at}>
            <time dateTime={visit.at}>{stamp(visit.time)}</time>
            <span className="person-from">{visit.source ? `from ${visit.source}` : "direct or unknown"}</span>
            <Trail visit={visit} />
          </li>
        ))}
      </ol>
      {action}
    </div>
  );
}
