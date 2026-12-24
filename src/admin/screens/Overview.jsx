import { useCallback, useMemo, useState } from "react";
import { ArrowRight, Check, RefreshCw } from "lucide-react";

import { getBooks, getPosts } from "@/admin/lib/api";
import { BarList, SplitBar, TimeGrid, VisitorColumns } from "@/admin/components/charts";
import { PersonRow } from "@/admin/components/people";
import { Empty, ErrorNotice, Panel, PanelSkeleton, Segmented, Skeleton, Stat } from "@/admin/components/ui";
import { useAsync } from "@/admin/lib/useAdmin";
import { RANGES, placeOf, summarize, useTraffic } from "@/admin/lib/traffic";
import { clockTime, num, shortDate, timeAgo } from "@/admin/lib/format";

const RANGE_KEY = "admin_range";
const savedRange = () => {
  try { const saved = window.localStorage.getItem(RANGE_KEY); return RANGES.some((r) => r.value === saved) ? saved : "90"; } catch { return "90"; }
};
const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);
const titled = (items) => items.map((item) => ({ ...item, label: capital(item.label) }));

function change(now, before, words) {
  if (before === null || !words) return null;
  const by = now - before;
  if (!by) return { dir: "flat", label: `same as the ${words} before` };
  return { dir: by > 0 ? "up" : "down", label: `${num(Math.abs(by))} ${by > 0 ? "more" : "fewer"} than the ${words} before` };
}

export function Overview({ navigate }) {
  const { status, data, error, reload, refresh } = useTraffic();
  const [range, setRange] = useState(savedRange);
  const stats = useMemo(() => (data ? summarize(data, range) : null), [data, range]);

  const pick = (value) => {
    setRange(value);
    try { window.localStorage.setItem(RANGE_KEY, value); } catch { /* the choice just isn't kept */ }
  };

  if (!data) {
    return (
      <div className="admin-screen">
        {status === "error" ? <ErrorNotice error={error} onRetry={reload} /> : <OverviewSkeleton />}
        <Content navigate={navigate} />
      </div>
    );
  }

  const { words } = RANGES.find((item) => item.value === range);
  const period = words ? `last ${words}` : "all time";
  const latest = data.people[0];
  const leftOut = Object.values(data.left_out).reduce((sum, item) => sum + item.views, 0);
  const nobody = `No visitors in the ${period}`;

  return (
    <div className="admin-screen">
      <div className="screen-lead">
        <p>
          {latest ? (
            <><b>{num(data.people.length)} people</b> since {shortDate(data.first)}. The last one was here <b>{timeAgo(latest.visits[latest.visits.length - 1].time)}</b>{latest.country ? `, from ${placeOf(latest)}` : ""}.</>
          ) : "No visitors yet. The first one shows up here within a minute."}
        </p>
        <div className="screen-lead-controls">
          <Segmented value={range} onChange={pick} options={RANGES} />
          <button type="button" className="btn btn-icon btn-ghost" onClick={refresh} disabled={status === "refreshing"} aria-label="Read again" title={`Read at ${clockTime(new Date(data.readAt))}. Read again`}>
            <RefreshCw className={status === "refreshing" ? "animate-spin" : undefined} />
          </button>
        </div>
      </div>
      {status === "error" && <ErrorNotice error={error} onRetry={refresh} />}

      <div className="stat-strip stat-strip-5">
        <Stat label="Visitors" value={num(stats.visitors)} delta={change(stats.visitors, stats.before, words)} foot={stats.before === null ? period : undefined} />
        <Stat label="Visits" value={num(stats.visits)} foot={stats.visitors ? `${(stats.visits / stats.visitors).toFixed(1)} each on average` : ""} />
        <Stat label="Came back" value={num(stats.cameBack)} foot="here on more than one day" />
        <Stat label="Opened the resume" value={num(stats.resume)} foot={`${num(stats.downloads)} downloaded it`} />
        <Stat label="Read a post" value={num(stats.postReaders)} foot={stats.posts.length === 1 ? "1 post opened" : `${num(stats.posts.length)} posts opened`} />
      </div>

      <div className="grid-lead grid-even">
        <Panel title="Visitors" note={`by ${range === "30" ? "day" : range === "90" ? "week" : "month"}, ${period}`}>
          <VisitorColumns columns={stats.columns} empty={nobody} />
        </Panel>
        <Panel title="Where they came from" note="visitors">
          <BarList items={stats.sources.slice(0, 7)} empty={nobody} />
        </Panel>
      </div>

      <div className="grid-3">
        <Panel title="What they opened" note={stats.readers ? `out of ${num(stats.readers)} ${stats.readers === 1 ? "visitor" : "visitors"}` : null}>
          <BarList items={titled(stats.sections)} max={stats.readers} empty="No sections recorded in this period" />
        </Panel>
        <Panel title="Where they are" note="visitors">
          <BarList items={stats.countries.slice(0, 6)} empty={nobody} />
          {stats.cities.length > 0 && <p className="panel-foot">Most common cities: {stats.cities.slice(0, 4).map((city) => `${city.label} (${city.count})`).join(", ")}</p>}
        </Panel>
        <Panel title="When they visit" note="visits, your time">
          <TimeGrid times={stats.times} />
          <div className="panel-split">
            <h3>On what</h3>
            <SplitBar items={titled(stats.devices)} empty={nobody} />
            {stats.browsers.length > 0 && <p className="panel-foot">{stats.browsers.slice(0, 4).map((browser) => `${browser.label} ${browser.count}`).join(", ")}</p>}
          </div>
        </Panel>
      </div>

      <Panel
        title="Latest visitors"
        note="what each one opened last time"
        aside={<button type="button" className="btn btn-ghost" onClick={() => navigate("visitors")}>See everyone <ArrowRight /></button>}
        flush
      >
        {data.people.length ? (
          <ul className="people">
            {data.people.slice(0, 6).map((person) => <PersonRow key={person.id} person={person} open={false} onToggle={() => navigate("visitors", person.id)} />)}
          </ul>
        ) : <Empty title="Nobody yet" />}
      </Panel>

      <Content navigate={navigate} />

      <p className="panel-note">
        {num(leftOut)} page views are left out of every number here: local testing, robots, and your own browsers.{" "}
        <button type="button" className="link" onClick={() => navigate("visitors", "left-out")}>See which</button>
      </p>
    </div>
  );
}

// What is on the site, and what still needs filling in. Loads on its own, so it never holds up the numbers.
function Content({ navigate }) {
  const load = useCallback(async (signal) => {
    const [posts, books] = await Promise.all([getPosts(signal), getBooks(signal)]);
    return { posts: posts.posts || [], books: books || [] };
  }, []);
  const { status, data, error, reload } = useAsync(load);

  if (!data) {
    return <Panel title="Writing and books">{status === "error" ? <ErrorNotice error={error} onRetry={reload} /> : <PanelSkeleton rows={3} />}</Panel>;
  }

  const { posts, books } = data;
  const live = posts.filter((post) => post.published);
  const drafts = posts.filter((post) => !post.published);
  const newest = live.map((post) => post.published_at || post.created_at).filter(Boolean).sort().pop();
  const todo = [
    ...drafts.map((post) => ({ key: post.id, what: post.title || "Untitled post", why: "draft, not published", go: () => navigate("writing", post.id) })),
    ...books.filter((book) => book.visible !== false).flatMap((book) => {
      const missing = [
        !book.cover_image_url && "cover",
        !book.author?.trim() && "author",
        book.status === "read" && !book.date_finished && "finish date",
      ].filter(Boolean);
      return missing.length ? [{ key: book.id, what: book.title, why: `no ${missing.join(", ").replace(/, ([^,]*)$/, " or $1")}`, go: () => navigate("reading", book.id) }] : [];
    }),
  ];
  const having = (status) => books.filter((book) => book.status === status).length;

  return (
    <div className="grid-lead">
      <Panel title="Needs filling in" note={todo.length ? num(todo.length) : null} flush>
        {todo.length ? (
          <ul className="todo">
            {todo.slice(0, 6).map((item) => (
              <li key={item.key}><button type="button" onClick={item.go}><b>{item.what}</b><span>{item.why}</span><ArrowRight size={14} aria-hidden="true" /></button></li>
            ))}
            {todo.length > 6 && <li className="todo-more">and {num(todo.length - 6)} more</li>}
          </ul>
        ) : <p className="todo-done"><Check size={15} aria-hidden="true" />Every post is published and every book is complete.</p>}
      </Panel>
      <Panel title="On the site">
        <dl className="facts">
          <div><dt>Posts</dt><dd>{num(live.length)} published, {num(drafts.length)} in drafts</dd></div>
          <div><dt>Newest post</dt><dd>{newest ? timeAgo(newest) : "none yet"}</dd></div>
          <div><dt>Books</dt><dd>{num(having("read"))} read, {num(having("reading"))} being read, {num(having("to-read"))} to read</dd></div>
        </dl>
      </Panel>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <Skeleton height={30} width="60%" />
      <div className="stat-strip stat-strip-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div className="stat" key={index}><Skeleton height={12} width="55%" /><Skeleton height={28} width="45%" style={{ marginTop: 6 }} /><Skeleton height={11} width="70%" style={{ marginTop: 6 }} /></div>
        ))}
      </div>
      <div className="grid-lead">
        <Panel title="Visitors"><Skeleton height={220} /></Panel>
        <Panel title="Where they came from"><PanelSkeleton rows={5} /></Panel>
      </div>
    </>
  );
}
