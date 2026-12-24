// Education: a notebook you leaf through. The first page lists everything; then Mumbai, the years
// in between, and one spread per semester, each class with a small live drawing on the paper
// (class-scenes.js) and its projects taped in. On wide screens it is a real book: every leaf has a
// front and a back and turns about the spine (tabs, edges you can drag, arrow keys). On phones it is
// a ring-bound pocket pad, one class to a page, that turns under your finger (`Pad`). The words come from `educationContent`.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { animate, motion, motionValue, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { educationContent, experienceContent, workContent } from "./content";
import { EASE } from "./interactions";
import { DISTANCE_KM, JourneyGlobe } from "./journey-globe";
import * as scenes from "./class-scenes";
import nmimsLogo from "./assets/nmims-tight.png";
import wpiLogo from "./assets/wpi-tight.png";
import xlmLogo from "./assets/xlm.svg";

const [wpi, nmims] = ["wpi", "nmims"].map((key) => educationContent.find((school) => school.key === key));
const jobs = experienceContent.flatMap((org) => org.roles.filter((role) => org.logo === "xlm").map((role) => ({ year: role.start.slice(0, 4), title: role.title, start: role.start }))).sort((a, b) => a.start.localeCompare(b.start));
const touch = matchMedia("(hover: none)").matches;
const NAMES = { paper: "--page", ink: "--ink", muted: "--muted", line: "--line-strong", ember: "--ember", emberInk: "--ember-ink", soft: "--ember-soft", sage: "--data-base" };
const noteOf = (text) => touch ? text.replace("Move over the points to drag a centre", "Tap near a centre to pull it").replace("Move it around", "Tap to move it").replace("Move the", "Tap to move the").replace("Move to", "Tap to").replace("Click", "Tap") : text;

// Runs one drawing while its page is open. With nobody touching it, the pointer wanders by itself.
function Drawing({ name, live }) {
  const host = useRef(null), wake = useRef(null), on = useRef(live); on.current = live;
  useLayoutEffect(() => {
    const cv = host.current, g = cv.getContext("2d"), scene = scenes[name](), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, p = { x: 0, y: 0, on: false }, hand = { x: 0, y: 0, until: 0 };
    let C, w = 0, h = 0, k = 1, t = 0, last = 0, raf = 0, seen = false;
    const colours = () => { const css = getComputedStyle(document.documentElement); C = Object.fromEntries(Object.entries(NAMES).map(([n, v]) => [n, css.getPropertyValue(v).trim()])); };
    const paint = (snap) => {
      p.on = performance.now() < hand.until; const x = p.on ? hand.x : w * (.5 + .32 * Math.sin(t * .42 + .4)), y = p.on ? hand.y : h * (.42 + .22 * Math.sin(t * .67 + 1)), e = snap ? 1 : p.on ? .35 : .06;
      p.x += (x - p.x) * e; p.y += (y - p.y) * e; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); scene.draw(g, w, h, t, C, p);
    };
    const size = () => { const nw = cv.clientWidth, nh = cv.clientHeight; if (!nw || !nh || (nw === w && nh === h)) return; w = nw; h = nh; k = Math.min(devicePixelRatio, 2); cv.width = Math.round(w * k); cv.height = Math.round(h * k); scene.size?.(w, h); for (let i = 60; i--;) { t += .03; paint(true); } };
    const frame = (now) => { t += Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; paint(); raf = requestAnimationFrame(frame); };
    const run = () => { cancelAnimationFrame(raf); if (on.current && seen && !calm && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const spot = (e) => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * w, y: (e.clientY - b.top) / b.height * h }; };
    const move = (e) => { Object.assign(hand, spot(e)); hand.until = e.pointerType === "mouse" ? Infinity : performance.now() + 2600; if (calm) paint(true); };
    const events = { pointermove: move, pointerdown: move, pointerleave: (e) => { if (e.pointerType === "mouse") hand.until = 0; }, click: (e) => { scene.tap?.(t, spot(e), w, h); if (calm) paint(true); } }; for (const [n, f] of Object.entries(events)) cv.addEventListener(n, f);
    wake.current = run; colours(); size(); document.fonts?.ready.then(() => w && paint(true));
    const ro = new ResizeObserver(size); ro.observe(cv); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(cv);
    const mo = new MutationObserver(() => { colours(); paint(); }); mo.observe(document.documentElement, { attributeFilter: ["data-theme"] }); document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener("visibilitychange", run); for (const [n, f] of Object.entries(events)) cv.removeEventListener(n, f); };
  }, [name]);
  useEffect(() => { wake.current?.(); }, [live]);
  return <canvas ref={host} aria-hidden="true" />;
}

// A project from the class: a note taped onto the page.
function Taped({ slugs, label, openWork }) {
  return <div className="taped"><h4>{label}</h4><ul>{slugs.map((slug, i) => { const at = workContent.findIndex((item) => item.slug === slug); return <li key={slug} style={{ "--tilt": `${[-.8, .7, -.4][i % 3]}deg` }}><button type="button" onClick={() => openWork("projects", at)}><span>{workContent[at].story.title}</span><ArrowRight size={15} aria-hidden="true" /></button></li>; })}</ul></div>;
}

function Class({ item, live, openWork, big }) {
  return <article className={`note-class${big ? " is-big" : ""}`}>
    <div className="note-words"><p className="note-code">{item.code}</p><h3>{item.name}</h3><p>{noteOf(item.note)}</p>{!big && item.built && <Taped slugs={item.built} label={item.builtLabel} openWork={openWork} />}</div>
    <div className="note-art"><Drawing name={item.scene} live={live} /></div>
    {big && item.built && <Taped slugs={item.built} label={item.builtLabel} openWork={openWork} />}
  </article>;
}

function Flight({ live }) {
  const host = useRef(null), seen = useInView(host, { amount: .4 }), calm = useReducedMotion(), progress = useMotionValue(0), run = useRef(null), flown = useRef(false);
  const km = useTransform(progress, (v) => Math.round(Math.min(1, Math.max(0, (v - .14) / .66)) * DISTANCE_KM).toLocaleString("en-US"));
  const fly = () => { flown.current = true; run.current?.stop(); if (calm) { progress.set(1); return; } progress.set(0); run.current = animate(progress, 1, { duration: 6, delay: .5, ease: [.45, 0, .3, 1] }); };
  useEffect(() => { if (seen && live && !flown.current) fly(); }, [seen, live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => run.current?.stop(), []);
  return <button type="button" className="note-flight" ref={host} onClick={fly} aria-label="Play the trip from Mumbai to Worcester again"><JourneyGlobe progress={progress} /><span><b><motion.span>{km}</motion.span> km</b> from Mumbai to Worcester</span></button>;
}

// The pages in reading order, two to a spread.
const tabs = ["Contents", "In between", ...wpi.terms.map((term) => term.name)];
const contents = [
  { group: "Mumbai", rows: [{ name: nmims.degree.replace("B.S. in ", ""), page: 1, built: nmims.built }] },
  { group: "In between", rows: [{ name: "Four years at xLM, then Worcester", page: 2 }] },
  ...wpi.terms.map((term, t) => ({ group: term.name, rows: term.classes.map((item, i) => ({ name: item.name, page: 4 + t * 2 + (i ? 1 : 0), built: item.built })) })),
];
function pagesFor({ openWork, navigate, go }) {
  return [
    { head: "Shyam Patadia", body: () => <div className="note-contents"><h2>Contents</h2><dl>{contents.map(({ group, rows }) => <div key={group}><dt>{group}</dt>{rows.map((row) => <dd key={row.name}><button type="button" onClick={() => go(row.page)}><span>{row.name}</span>{row.built && <em>{row.built.length} {row.built.length > 1 ? "projects" : "project"}</em>}<i /><b>{row.page + 1}</b></button></dd>)}</div>)}</dl></div> },
    { head: "Mumbai", body: (live) => <article className="note-class is-big"><div className="note-words"><h3>Statistics in Mumbai</h3><p>{nmims.notes[0]}</p><ul className="note-list">{nmims.courses.map((course) => <li key={course}>{course}</li>)}</ul></div><div className="note-art"><Drawing name={nmims.scene} live={live} /></div><p className="note-caption">{noteOf(nmims.sceneNote)}</p><Taped slugs={nmims.built} label={nmims.builtLabel} openWork={openWork} /></article> },
    { head: "2021 to 2025", body: () => <article className="note-between"><img src={xlmLogo} alt="xLM" /><h3>Four years at work in between</h3><p>I finished my bachelor’s and went to xLM. I started out testing software and ended up tech lead on Manava.</p><ol>{jobs.map((job) => <li key={job.start}><b>{job.year}</b>{job.title}</li>)}</ol><button type="button" className="text-link" onClick={() => navigate("experience")}>See what I did there<ArrowRight size={15} aria-hidden="true" /></button></article> },
    { head: "August 2025", body: (live) => <article className="note-move"><h3>Then I went back to school</h3><Flight live={live} /></article> },
    ...wpi.terms.flatMap((term) => [
      { head: term.name, body: (live) => <Class item={term.classes[0]} live={live} openWork={openWork} big /> },
      { head: term.name, body: (live) => <div className="note-pair">{term.classes.slice(1).map((item) => <Class key={item.code} item={item} live={live} openWork={openWork} />)}</div> },
    ]),
  ];
}
function Page({ page, number, live, side }) {
  return <div className="nb-page" data-side={side} {...(live ? {} : { inert: "" })}><p className="page-head"><span>{page.head}</span></p><div className="page-body">{page.body(live)}</div><p className="page-number">{number}</p></div>;
}

// One leaf: page `front` on the right, page `back` on its other side.
function Leaf({ turn, z, count, children }) {
  const ref = useRef(null), bend = useTransform(turn, (v) => Math.sin(v * Math.PI / 180) * 2.2), dim = useTransform(turn, (v) => Math.sin(-v * Math.PI / 180) * .5);
  useLayoutEffect(() => { const set = (v) => { ref.current.style.zIndex = v > -90 ? count - z + 1 : z + 2; }; set(turn.get()); return turn.on("change", set); }, [turn, z, count]);
  return <motion.div className="leaf" ref={ref} style={{ rotateY: turn, skewY: bend }}>{children}<motion.i className="leaf-dim" style={{ opacity: dim }} /><motion.i className="leaf-dim is-back" style={{ opacity: dim }} /></motion.div>;
}

let bookmark = 0; // the page left open, so coming back from a project finds it again
function Book({ pages, spread, setSpread }) {
  const last = pages.length / 2 - 1, calm = useReducedMotion(), turns = useMemo(() => Array.from({ length: last }, () => motionValue(0)), [last]), grab = useRef(null), first = useRef(true);
  useEffect(() => {
    let n = 0; const back = turns.filter((turn, i) => i >= spread && turn.get() < -1).length;
    turns.forEach((turn, i) => { const goal = i < spread ? -180 : 0; if (Math.abs(turn.get() - goal) < .5) return; if (calm || first.current) { turn.set(goal); return; } animate(turn, goal, { type: "spring", stiffness: 58, damping: 15, mass: 1, restDelta: .1, delay: (goal ? n : back - 1 - n) * .11 }); n++; });
    first.current = false;
  }, [spread, turns, calm]);
  // on arrival the first leaf lifts a little, to show that it turns
  useEffect(() => { if (calm || spread) return; const id = setTimeout(() => { if (turns[0].get() > -1) animate(turns[0], [0, -24, 0], { duration: 1.3, ease: "easeInOut" }); }, 1300); return () => clearTimeout(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // an edge: hover lifts the leaf, a click turns it, and a drag turns it by hand
  const edge = (dir) => {
    const i = dir > 0 ? spread : spread - 1, turn = turns[i], rest = dir > 0 ? 0 : -180, home = () => animate(turn, rest, { type: "spring", stiffness: 160, damping: 22 });
    return {
      onPointerEnter: (e) => { if (e.pointerType === "mouse" && !calm && !grab.current) animate(turn, rest - dir * 13, { duration: .35, ease: EASE }); },
      onPointerLeave: () => { if (!grab.current && !calm) home(); },
      onPointerDown: (e) => { const box = e.currentTarget.closest(".nb").getBoundingClientRect(); grab.current = { x: e.clientX, mid: box.left + box.width / 2, half: box.width / 2, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); },
      onPointerMove: (e) => { const d = grab.current; if (!d || calm) return; if (Math.abs(e.clientX - d.x) > 5) d.moved = true; if (d.moved) { turn.stop(); turn.set(-Math.acos(Math.min(1, Math.max(-1, (e.clientX - d.mid) / d.half))) * 180 / Math.PI); } },
      onPointerUp: () => { const d = grab.current; if (!d?.moved) return; const over = dir > 0 ? turn.get() < -60 : turn.get() > -120; if (over) setSpread(spread + dir); else home(); },
      onPointerCancel: () => { grab.current = null; home(); },
      onClick: () => { const moved = grab.current?.moved; grab.current = null; if (!moved) setSpread(spread + dir); },
    };
  };
  const page = (i, side) => <Page page={pages[i]} number={i + 1} side={side} live={Math.floor(i / 2) === spread} />;
  return <div className="nb" style={{ "--left": spread + 1, "--right": last - spread + 1 }}>
    <div className="nb-cover" aria-hidden="true" />
    <div className="nb-half is-left">{page(0, "left")}</div><div className="nb-half is-right">{page(pages.length - 1, "right")}</div>
    {turns.map((turn, i) => <Leaf key={i} turn={turn} z={i} count={last}><div className="face">{page(i * 2 + 1, "right")}</div><div className="face is-back">{page(i * 2 + 2, "left")}</div></Leaf>)}
    {spread > 0 && <button type="button" className="nb-edge is-left" aria-label="Previous pages" {...edge(-1)}><ChevronLeft size={22} aria-hidden="true" /></button>}
    {spread < last && <button type="button" className="nb-edge is-right" aria-label="Next pages" {...edge(1)}><ChevronRight size={22} aria-hidden="true" /></button>}
  </div>;
}

// Phones: the pad. `pos` counts turned pages, fractions included, so a finger, a tab and the autoplay
// all move the same number. It leafs by itself until someone touches it.
const padTabs = [["Mumbai", 0], ["xLM", 1], ...wpi.terms.map((term, t) => [term.name.replace(" 20", " ’"), 3 + wpi.terms.slice(0, t).reduce((n, x) => n + x.classes.length, 0)])];
function padPages(pages, openWork) {
  return [pages[1], pages[2], pages[3], ...wpi.terms.flatMap((term) => term.classes.map((item) => ({ head: term.name, body: (live) => <Class item={item} live={live} openWork={openWork} big /> })))];
}
function Sheet({ pos, i, count, children }) {
  const turn = useTransform(pos, (v) => Math.min(1, Math.max(0, v - i)) * -180), dim = useTransform(pos, (v) => Math.min(.14, Math.max(0, i - v) * .14)), seen = useTransform(pos, (v) => v - i > .97 || i - v > 1.98 ? "hidden" : "visible");
  return <motion.div className="sheet" style={{ rotateY: turn, visibility: seen, zIndex: count - i }}><div className="sheet-face">{children}<motion.i className="sheet-dim" style={{ opacity: dim }} /></div><div className="sheet-back" /></motion.div>;
}
let padOpen = 0;
function Pad({ pages }) {
  const last = pages.length - 1, calm = useReducedMotion(), host = useRef(null), pos = useMotionValue(padOpen), [open, setOpen] = useState(padOpen), [auto, setAuto] = useState(!padOpen), seen = useInView(host, { amount: .7 }), grab = useRef(null), dragged = useRef(false);
  const to = (i, velocity = 0) => { const goal = Math.min(last, Math.max(0, i)); padOpen = goal; setOpen(goal); if (calm) pos.set(goal); else animate(pos, goal, { type: "spring", stiffness: 120, damping: 22, velocity, restDelta: .001 }); };
  const now = padTabs.reduce((n, [, at], i) => open >= at ? i : n, 0);
  useEffect(() => { if (!auto || !seen || calm || open === last) return; const id = setTimeout(() => to(open + 1), open === 2 ? 9000 : 6500); return () => clearTimeout(id); }, [auto, seen, calm, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (e) => { setAuto(false); dragged.current = false; if (e.isPrimary) grab.current = { x: e.clientX, y: e.clientY, from: pos.get(), at: open, trail: [], on: false }; };
  const move = (e) => {
    const d = grab.current; if (!d || !e.isPrimary) return; const dx = e.clientX - d.x;
    if (!d.on) { if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return; d.on = dragged.current = true; d.x = e.clientX; d.from = pos.get(); pos.stop(); e.currentTarget.setPointerCapture(e.pointerId); return; }
    d.trail = [...d.trail.slice(-4), { x: e.clientX, t: e.timeStamp }]; const v = d.from - dx / (e.currentTarget.clientWidth * 1.1);
    if (!calm) pos.set(Math.min(last, Math.max(0, Math.min(d.at + 1, Math.max(d.at - 1, v)))));
  };
  const up = (e) => {
    const d = grab.current; grab.current = null; if (!d?.on) return; const a = d.trail[0], z = d.trail.at(-1), speed = a && z.t > a.t && e.timeStamp - z.t < 80 ? (z.x - a.x) / (z.t - a.t) : 0, gone = (d.x - e.clientX) / e.currentTarget.clientWidth;
    const step = Math.abs(speed) > .25 ? -Math.sign(speed) : gone > .28 ? 1 : gone < -.28 ? -1 : 0; to(d.at + step, Math.max(-8, Math.min(8, -speed * 3)));
  };
  return <div className="pad" ref={host}>
    <nav className="pad-tabs" aria-label="Notebook sections">{padTabs.map(([name, at], i) => <button key={name} type="button" aria-current={i === now ? "true" : undefined} onClick={() => { setAuto(false); to(at); }}>{name}</button>)}</nav>
    <div className="pad-book" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { const d = grab.current; grab.current = null; if (d?.on) to(d.at); }} onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}>
      {pages.map((page, i) => <Sheet key={i} pos={pos} i={i} count={pages.length}><Page page={page} number={`${i + 1} of ${pages.length}`} live={i === open} /></Sheet>)}
      <div className="pad-rings" aria-hidden="true" />
    </div>
    <div className="pad-turn"><button type="button" aria-label="Previous page" disabled={!open} onClick={() => { setAuto(false); to(open - 1); }}><ChevronLeft size={20} aria-hidden="true" /></button><span>Swipe to turn the page</span><button type="button" aria-label="Next page" disabled={open === last} onClick={() => { setAuto(false); to(open + 1); }}><ChevronRight size={20} aria-hidden="true" /></button></div>
  </div>;
}

function useWide() {
  const query = "(min-width: 901px)", [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query), on = () => setWide(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return wide;
}

function Degree({ school, logo }) {
  return <article className="degree"><img src={logo} alt={school.school} /><div><h2>{school.degree}</h2><p><span className="degree-school">{school.school}, </span>{school.place}</p><p><b>{school.range}</b><span>{school.score}</span></p></div></article>;
}

export function EducationNotebook({ openWork, navigate }) {
  const wide = useWide(), [spread, setSpread] = useState(() => Math.floor(bookmark / 2));
  const go = (page) => setSpread(Math.floor(page / 2));
  useEffect(() => { if (wide) bookmark = spread * 2; }, [wide, spread]);
  const pages = pagesFor({ openWork, navigate, go }), top = pages.length / 2 - 1;
  const keys = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || !wide) return; e.preventDefault(); setSpread((s) => Math.min(top, Math.max(0, s + d))); };
  return <motion.div className="edu" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55, delay: .08, ease: EASE }}>
    <div className="degrees"><Degree school={nmims} logo={nmimsLogo} /><Degree school={wpi} logo={wpiLogo} /></div>
    <section className="notebook" aria-label="Notebook" onKeyDown={keys}>
      {wide && <nav className="nb-tabs" aria-label="Notebook sections">{tabs.map((name, i) => <button key={name} type="button" aria-current={i === spread ? "true" : undefined} onClick={() => setSpread(i)}>{name}</button>)}</nav>}
      {wide ? <Book pages={pages} spread={spread} setSpread={setSpread} /> : <Pad pages={padPages(pages, openWork)} />}
    </section>
    <p className="edu-foot">Each drawing is one idea from the class, with made-up data. {touch ? "Tap" : "Move over"} them to play.</p>
  </motion.div>;
}
