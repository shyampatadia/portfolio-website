import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, MotionConfig, animate, motion, useInView, useReducedMotion } from "motion/react";
import { ContourField } from "./contour-field";
import { EducationNotebook } from "./education-notebook";
import { ExperienceStory } from "./experience-story";
import { SkillSand, skillAreas } from "./skill-sand";
import { LivingWords } from "./living-words";
import { PaperLine } from "./paper-line";
import { SliceMark } from "./slice-mark";
import { ArrowRight, ArrowUpRight, Award, BookOpen, BriefcaseBusiness, Code2, GraduationCap, Layers3, Link2, Mail, Moon, NotebookText, Sun, UserRound } from "lucide-react";
import { aboutContent, credentialsContent, experienceContent, heroContent, workContent } from "./content";
import { SkillLogo } from "./logos";
import { getBlogPosts, getBooks, getVisitorCount } from "@/utils/api";
import { trackPageView, trackTabView } from "@/utils/analytics";
import xlmLogo from "./assets/xlm.svg";
import wpiLogo from "./assets/wpi-tight.png";
import nmimsLogo from "./assets/nmims-tight.png";
import bookCover from "./assets/book-infinity.jpg";
import spgdSurface from "./assets/spgd-surface.png";
import spgdResults from "./assets/spgd-results.png";
import driverTask from "./assets/driver-task.png";
import { Figure, hasRealData } from "./figures";
import { BookRow } from "./book-row";
import { WorkSand } from "./work-sand";
import { DUR, Disclosure, EASE, EASE_IN, EASE_MOVE, FloatingNavigation, MorphDialog, PageTransition, Reveal, SmoothScroll, SlidingNumber, WordReveal, revealItem, useGlide, useLenis } from "./interactions";
import "./contour.css";

// The navigation, in four groups so nine sections read as a structure, not a row.
const navGroups = [
  { label: "Home", items: ["About"] },
  { label: "Work", items: ["Projects", "Experience"] },
  { label: "Background", items: ["Education", "Skills", "Credentials"] },
  { label: "Notes", items: ["Writing", "Reading"] },
];
const sections = navGroups.flatMap((group) => group.items);
const navIcons = { About: UserRound, Projects: Layers3, Experience: BriefcaseBusiness, Education: GraduationCap, Skills: Code2, Credentials: Award, Writing: NotebookText, Reading: BookOpen };
const collections = { projects: workContent };
// Small pictures for the row of projects, one per slug, taken from each project's sand scene.
const picks = import.meta.glob("./assets/picks/*.webp", { eager: true, import: "default" });
const logos = { xlm: xlmLogo, wpi: wpiLogo, nmims: nmimsLogo };
const [github, linkedin] = heroContent.socialLinks;
const email = heroContent.emailHref.replace("mailto:", "");
// Pages serves the site from a subpath, so links go through BASE_URL, never a leading "/".
const rootAsset = (path) => `${import.meta.env.BASE_URL}${path.replace(/^\.?\//, "")}`;
const postHref = (slug) => `${import.meta.env.BASE_URL}blog/post.html?slug=${encodeURIComponent(slug)}`;
const sectionFromHash = () => {
  const raw = location.hash.slice(1).toLowerCase();
  const value = ({ summary: "about", research: "projects", certifications: "credentials", blog: "writing", bookshelf: "reading" })[raw] || raw;
  return sections.some((item) => item.toLowerCase() === value) ? value : "about";
};
const pickFromSearch = (kind) => Math.max(0, collections[kind].findIndex((item) => item.slug === new URLSearchParams(location.search).get("project")));
const picksFromSearch = () => ({ projects: pickFromSearch("projects") });

// ---------- small pieces ----------

function Image({ src, alt, className = "", ...props }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return failed ? <span className={`image-fallback ${className}`}>{alt}</span> : <img src={src} alt={alt} className={className} onError={() => setFailed(true)} {...props} />;
}

function OutLink({ href, children, className = "", ...rest }) {
  return <a {...rest} className={`out-link ${className}`} href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={14} aria-hidden="true" /></a>;
}

// A row of tool chips. With `onTool`, a tool that is also on the Skills page becomes a way
// there (the other end of the trails on the Skills page).
function Tools({ items, onTool }) {
  if (!items?.length) return null;
  return <ul className="tools" aria-label="Tools">{items.map((item) => <li key={item}>{onTool && isSkill(item)
    ? <button type="button" className="tool-link" onClick={() => onTool(item)} aria-label={`${item}, on the Skills page`}><SkillLogo label={item} />{item}</button>
    : <><SkillLogo label={item} />{item}</>}</li>)}</ul>;
}

function Title({ children, description, mark = true }) {
  return <header className="section-title"><div><WordReveal as="h1" text={children} tabIndex={-1} />{description && <p>{description}</p>}</div>{mark && <SliceMark page={children.toLowerCase()} />}</header>;
}

function readTheme() {
  try { return localStorage.getItem("sp-theme") === "dark" ? "dark" : "light"; } catch { return "light"; }
}

// Day/Night: the new theme spreads out in a circle from the button (View Transitions API).
// Browsers without it, and readers who prefer reduced motion, get an instant switch.
function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("sp-theme", theme); } catch { /* private mode: the choice just isn't remembered */ }
  }, [theme]);
  const night = theme === "dark";
  function toggle(event) {
    const next = night ? "light" : "dark";
    const root = document.documentElement;
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) { setTheme(next); return; }
    const box = event.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    // Colour transitions would make the revealed page fade in under the circle; pause them.
    root.dataset.switching = "";
    const transition = document.startViewTransition(() => {
      root.dataset.theme = next;
      flushSync(() => setTheme(next));
    });
    transition.ready.then(() => root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 600, easing: "cubic-bezier(.2, 0, 0, 1)", pseudoElement: "::view-transition-new(root)" },
    )).catch(() => {});
    transition.finished.finally(() => { delete root.dataset.switching; });
  }
  return <button className="theme-toggle" type="button" aria-pressed={night} onClick={toggle}>
    <AnimatePresence mode="wait" initial={false}>
      <motion.span key={theme} className="theme-icon" initial={{ rotate: -90, scale: .5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: .5, opacity: 0 }} transition={{ duration: DUR.fast, ease: EASE }}>
        {night ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      </motion.span>
    </AnimatePresence>
    <span>{night ? "Day" : "Night"}</span>
  </button>;
}

// ---------- About (the landing) ----------

// My name in the three languages I speak : it rolls through them
// once after the intro lands, and again on hover. Decoration only; the heading's label stays
// "Hi, I'm Shyam."
const NAMES = [{ text: "Shyam" }, { text: "श्याम", lang: "hi" }, { text: "શ્યામ", lang: "gu" }];
function NameRoll() {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState({ index: 0, prev: null });
  const timers = useRef([]);
  const play = () => {
    if (timers.current.length) return; // already rolling
    const order = [1, 2, 0];
    timers.current = order.map((index, step) => setTimeout(() => {
      setShown((value) => ({ index, prev: value.index }));
      if (step === order.length - 1) timers.current = [];
    }, step * 1150));
  };
  useEffect(() => {
    const start = reduce ? null : setTimeout(play, 2400);
    return () => { clearTimeout(start); timers.current.forEach(clearTimeout); timers.current = []; };
  }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each spelling carries its own full stop, so the stop always sits right after the name.
  return <span className="name-roll" onPointerEnter={play} title="Shyam, in English, Hindi, and Gujarati">
    {NAMES.map((name, i) => <span key={name.text} className="name-roll-item" data-shown={i === shown.index || undefined} data-left={i === shown.prev || undefined}><span lang={name.lang}>{name.text}</span>.</span>)}
  </span>;
}

// How many people have been here. The line keeps its height while the number loads, and stays empty
// if it can't be had: no guess is ever shown.
let visitorCount = null; // asked for once per visit
function Visitors() {
  const [count, setCount] = useState(null);
  useEffect(() => {
    let alive = true;
    visitorCount ||= getVisitorCount().catch(() => { visitorCount = null; });
    visitorCount.then((value) => { if (alive && value?.visitors > 1 && value.since) setCount(value); });
    return () => { alive = false; };
  }, []);
  return <p className="landing-count">{count && <><SlidingNumber value={count.visitors.toLocaleString("en-US")} /> people have visited since {new Date(count.since).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}.</>}</p>;
}

// One screen: who I am and what I like thinking about, in a few sentences whose words act out what
// they mean (living-words.jsx).
function About({ navigate }) {
  const logo = (key, name, to) => <a className="landing-logo lw-solid" href={`#${to}`} aria-label={name} onClick={(event) => { event.preventDefault(); navigate(to); }}><Image src={logos[key]} alt={name} /></a>;
  const parts = useMemo(() => ({
    name: <NameRoll />,
    xlm: logo("xlm", "xLM", "experience"), wpi: logo("wpi", "WPI", "education"),
    book: <a className="landing-book lw-solid" href="#reading" onClick={(event) => { event.preventDefault(); navigate("reading"); }}><Image src={bookCover} alt="Infinity: A Very Short Introduction, cover" width="318" height="500" /></a>,
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  return <section className="landing" aria-label="About me">
    <LivingWords text={aboutContent.hello} parts={parts} ground={<ContourField className="landing-lines" cell={14} maxDpr={1.5} />}><p className="landing-more">{aboutContent.more.split(/(\[[^\]]+\]\(\w+\))/).map((bit, i) => {
      const [, words, to] = bit.match(/^\[([^\]]+)\]\((\w+)\)$/) ?? [], Icon = to && navIcons[to[0].toUpperCase() + to.slice(1)];
      return to ? <a key={i} href={`#${to}`} onClick={(event) => { event.preventDefault(); navigate(to); }}><Icon size={16} aria-hidden="true" />{words}</a> : bit;
    })}</p><div className="landing-side"><Image className="landing-photo lw-solid" src={rootAsset(heroContent.portrait)} alt="" width="399" height="399" /><div className="landing-links">
      <a className="text-link" href={rootAsset(heroContent.resumeHref)}>Resume<ArrowUpRight size={14} aria-hidden="true" /></a>
      <OutLink className="text-link" href={github.href}>GitHub</OutLink>
      <OutLink className="text-link" href={linkedin.href}>LinkedIn</OutLink>
      <a className="text-link" href={heroContent.emailHref}>Email<ArrowUpRight size={14} aria-hidden="true" /></a>
    </div><Visitors /></div></LivingWords>
  </section>;
}

// ---------- Projects ----------

const reportFigures = {
  spgd: [{ src: spgdSurface, label: "Loss landscapes and optimizer paths (Two Moons)" }, { src: spgdResults, label: "Paired CIFAR-10 differences" }],
  "driver-verif": [{ src: driverTask, label: "Paired GPS trajectories and the model pipeline" }],
};

// When a home card opens this page, its figure flies from the card to its spot
// here (a FLIP measured in viewport coordinates, so the jump to the top of the
// page doesn't matter) and the rest of the page arrives around it. Timings are
// the "Card → Project" animation in the Figma file, counted from the click.
function useCardMorph(morph, slug, stageRef) {
  const [arrivedSlug] = useState(() => morph?.current?.slug === slug ? slug : null);
  useLayoutEffect(() => {
    const pending = morph?.current;
    if (morph) morph.current = null;
    const art = stageRef.current?.querySelector(".work-stage");
    if (!pending || pending.slug !== slug || !art) return;
    const caption = art.querySelector(".work-story");
    const to = art.getBoundingClientRect();
    const from = pending.from;
    Object.assign(art.style, { transformOrigin: "0 0", position: "relative", zIndex: "2" });
    // No cleanup on purpose: StrictMode re-runs this effect, and stopping the
    // first run would freeze the figure at the card's position.
    animate(art, { x: [from.left - to.left, 0], y: [from.top - to.top, 0], scaleX: [from.width / to.width, 1], scaleY: [from.height / to.height, 1] }, { duration: DUR.slow, ease: EASE_MOVE })
      .then(() => Object.assign(art.style, { transformOrigin: "", position: "", zIndex: "" }));
    if (caption) animate(caption, { opacity: [0, 1] }, { duration: DUR.fast, delay: .6, ease: EASE });
  }, []);
  const enter = (delay, dy = 12) => arrivedSlug ? { initial: { opacity: 0, y: dy }, animate: { opacity: 1, y: 0 }, transition: { duration: DUR.base, delay, ease: EASE } } : {};
  return { arrivedSlug, enter };
}

// Transition panel: picking another project slides the old one out and the new one in, in the
// direction you moved through the list.
const panel = {
  enter: (dir) => ({ opacity: 0, x: dir * 48 }),
  center: { opacity: 1, x: 0, transition: { duration: DUR.base, ease: EASE } },
  exit: (dir) => ({ opacity: 0, x: dir * -32, transition: { duration: .16, ease: EASE_IN } }),
};

function Collection({ kind, selected, onSelect, morph, onTool }) {
  const items = collections[kind];
  const item = items[selected];
  const stageRef = useRef(null);
  const strip = useRef(null);
  // on a phone the names are one swipeable row; keep the open one in view
  useEffect(() => { const row = strip.current, on = row?.children[selected]; if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" }); }, [selected]);
  const { arrivedSlug, enter } = useCardMorph(morph, item.slug, stageRef);
  // The morph belongs to the first item shown; once the reader picks another, it's spent.
  const morphSlug = useRef(arrivedSlug);
  if (item.slug !== arrivedSlug) morphSlug.current = null;
  const morphing = morphSlug.current === item.slug;
  const previous = useRef(selected);
  const direction = selected === previous.current ? 1 : Math.sign(selected - previous.current);
  useEffect(() => { previous.current = selected; }, [selected]);
  const [figureOpen, setFigureOpen] = useState(null);
  const openFigure = reportFigures[item.slug]?.find((fig) => fig.label === figureOpen);
  return <>
    <motion.div className="work-head" {...enter(.2)}><Title description="Things I’ve built and questions I’ve tried to answer, at work, in class and on my own.">Projects</Title></motion.div>
    <motion.nav ref={strip} className="item-index" aria-label="Choose a project" {...enter(.26)}>{items.map((entry, i) => <button key={entry.slug} type="button" aria-pressed={selected === i} onClick={() => onSelect(i)}><span className="pick">{picks[`./assets/picks/${entry.slug}.webp`] && <img src={picks[`./assets/picks/${entry.slug}.webp`]} alt="" width="224" height="126" />}</span>{entry.story.tab || entry.shortName}</button>)}</motion.nav>
    <div ref={stageRef}><WorkSand items={items} position={selected} onStep={onSelect} fallback={<Figure slug={item.slug} compact />} /></div>
    <div className="item-stage"><AnimatePresence mode="wait" initial={false} custom={direction}>
    <motion.article className="item-detail" key={item.slug} custom={direction} variants={panel} initial={morphing ? false : "enter"} animate="center" exit="exit">
      <motion.div className="item-copy" {...(morphing ? enter(.4, 16) : {})}>
        <h2>The technical version</h2>
        <p>{item.summary}</p>
      </motion.div>
      <motion.div className="item-copy" {...(morphing ? enter(.46, 16) : {})}>
        <Disclosure title="Methods, results and tools"><ul className="plain-list">{item.achievements?.map((line) => <li key={line}>{line}</li>)}</ul><Tools items={item.technologies} onTool={onTool} /></Disclosure>
        {hasRealData(item.slug) && <Disclosure title="The numbers, as a chart"><Figure slug={item.slug} /></Disclosure>}
        {reportFigures[item.slug] && <Disclosure title="Figures from the report"><div className="report-figures">{reportFigures[item.slug].map((fig) => <button key={fig.label} type="button" onClick={() => setFigureOpen(fig.label)}>
          <motion.span className="report-thumb" layoutId={`figure-${fig.label}`} style={{ borderRadius: 6 }}><motion.img layoutId={`figure-img-${fig.label}`} src={fig.src} alt="" loading="lazy" /></motion.span>
          <span>{fig.label}</span>
        </button>)}</div></Disclosure>}
      </motion.div>
      <MorphDialog layoutId={openFigure && `figure-${openFigure.label}`} open={Boolean(openFigure)} onClose={() => setFigureOpen(null)} label={openFigure?.label} className="figure-dialog">
        {openFigure && <>
          <motion.img layoutId={`figure-img-${openFigure.label}`} src={openFigure.src} alt={openFigure.label} />
          <motion.p className="figure-dialog-caption" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: .15 } }} exit={{ opacity: 0, transition: { duration: .08 } }}>{openFigure.label}<a className="text-link" href={openFigure.src} target="_blank" rel="noreferrer">Full size<ArrowUpRight size={14} aria-hidden="true" /></a></motion.p>
        </>}
      </MorphDialog>
    </motion.article>
    </AnimatePresence></div>
  </>;
}

// ---------- Experience ----------

// The page itself is in experience-story.jsx. Short names for the two long titles, used on the
// skill trails.
const shortRole = { "Lead Software Engineer, AI/ML (Tech Lead)": "Tech lead, AI/ML", "Graduate Research Assistant": "Research assistant" };
const isSkill = (label) => knownSkills.has(skillKey(label));

// ---------- Education ----------

// "GPA 4.00 / 4.00": the grade rolls up; the rest stays put.
function Education({ openWork, navigate }) {
  return <>
    <Title mark={false} description="Statistics in Mumbai, then data science in Worcester. Leaf through my notebook.">Education</Title>
    <EducationNotebook openWork={openWork} navigate={navigate} />
  </>;
}

// ---------- Skills ----------

// Trails between the map and the work. Every project, study, and role lists its technologies;
// a skill on the map that appears in those lists gets a trail to each place that used it, and
// those places' tool chips lead back to the map (Tools with `onTool`). Labels are matched
// loosely ("C#/.NET" and "C# / .NET" are one tool).
const skillKey = (label) => label.toLowerCase().replace(/[^a-z0-9+#]/g, "");
const knownSkills = new Set(skillAreas.flatMap((area) => area.skills.map(skillKey)));
const skillTrails = {};
[
  ...workContent.map((item, index) => ({ kind: "Project", label: item.shortName || item.title, tech: item.technologies, to: { section: "projects", index } })),
  ...experienceContent.flatMap((org) => org.roles.map((role) => ({ kind: "Role", label: shortRole[role.title] || role.title, tech: role.technologies, to: { role: role.start } }))),
].forEach((place) => {
  for (const key of new Set((place.tech || []).map(skillKey))) if (knownSkills.has(key)) (skillTrails[key] ??= []).push(place);
});

function Skills({ focus, onGo }) {
  return <>
    <SkillSand trails={skillTrails} keyOf={skillKey} focus={focus} onGo={onGo} />
    <motion.section className="stack-card is-dark beyond-card" aria-labelledby="beyond-title" initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -10% 0px" }} transition={{ duration: DUR.base, ease: EASE }}>
      <header className="stack-head">
        <span className="stack-index">Beyond the tools</span>
        <h2 id="beyond-title">How I work</h2>
      </header>
      <Reveal as="dl" className="stack-beyond">{aboutContent.beyondTools.map((area) => <motion.div key={area.label} {...revealItem}><dt>{area.label}</dt><dd>{area.detail}</dd></motion.div>)}</Reveal>
    </motion.section>
  </>;
}

// ---------- Credentials ----------

function Credentials() {
  return <>
    <Title description={credentialsContent.intro}>Credentials</Title>
    <PaperLine items={credentialsContent.certifications}
      logo={(item) => <Image src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=256`} alt="" className={item.solid ? "is-solid" : undefined} />}
      link={(item) => <OutLink href={item.verifyHref} aria-label={`See the original: ${item.title}`}>See the original</OutLink>} />
  </>;
}

// ---------- Writing and Reading (both read from the API) ----------

function useApi(load) {
  const [state, setState] = useState({ status: "loading", items: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState({ status: "loading", items: [] });
    load().then((result) => { if (alive) setState({ status: "ready", items: Array.isArray(result) ? result : result?.posts || [] }); })
      .catch(() => { if (alive) setState({ status: "error", items: [] }); });
    return () => { alive = false; };
  }, [attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, () => setAttempt((value) => value + 1)];
}

function LoadError({ what, retry }) {
  return <div className="status-block" role="status"><h2>Couldn’t load {what}</h2><p>The server may be waking up. It usually answers on the second try.</p><button type="button" className="text-link" onClick={retry}>Try again<ArrowRight size={14} aria-hidden="true" /></button></div>;
}

const dateOf = (value) => value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

function Writing() {
  const [state, retry] = useApi(() => getBlogPosts({ published_only: true, page: 1, page_size: 100 }));
  const glide = useGlide("posts");
  const posts = [...state.items].sort((a, b) => (b.published_at || b.created_at || "").localeCompare(a.published_at || a.created_at || ""));
  return <>
    <Title description="Notes on engineering, AI, and the systems around the work.">Writing</Title>
    {state.status === "loading" && <ul className="posts is-loading" aria-label="Loading posts">{[0, 1, 2].map((i) => <li key={i}><span /><span /><span /></li>)}</ul>}
    {state.status === "error" && <LoadError what="the posts" retry={retry} />}
    {state.status === "ready" && !posts.length && <div className="status-block"><h2>No posts yet</h2><p>The first one is on its way.</p></div>}
    {state.status === "ready" && !!posts.length && <Reveal as="ul" className="posts" {...glide.listProps}>{posts.map((post) => <motion.li key={post.id || post.slug} {...revealItem} {...glide.itemProps(post.id || post.slug)}>{glide.highlight(post.id || post.slug)}<a href={postHref(post.slug)}>
      <span className="meta">{dateOf(post.published_at || post.created_at)}{post.category && ` · ${post.category}`}</span>
      <span className="post-title">{post.title}<ArrowUpRight size={16} aria-hidden="true" /></span>
      {post.excerpt && <span className="post-excerpt">{post.excerpt}</span>}
    </a></motion.li>)}</Reveal>}
  </>;
}

// The books, straight from the admin (book-row.jsx draws them): what's being read, then what's been
// read with the latest finish date first (or the latest added, without dates), then what's next.
const shelfOrder = ["reading", "read", "to-read"];
function arrange(items) {
  const done = (book) => book.date_finished || "";
  const sorted = [...items].sort((a, b) => shelfOrder.indexOf(a.status) - shelfOrder.indexOf(b.status) || done(b).localeCompare(done(a)) || (b.created_at || "").localeCompare(a.created_at || ""));
  const latest = sorted.find((book) => book.status === "read" && book.date_finished);
  return sorted.map((book) => ({ ...book, latest: book === latest }));
}

// The backend sleeps when nobody visits, and the first call after that can fail, so ask twice.
const loadBooks = () => getBooks().catch(() => new Promise((done) => { setTimeout(done, 1500); }).then(() => getBooks()));

function Reading() {
  const [state, retry] = useApi(loadBooks);
  const [fresh, setFresh] = useState(null);
  // Coming back to this tab, say from the admin, picks up whatever changed there.
  useEffect(() => {
    let alive = true;
    const look = () => { if (!document.hidden) getBooks().then((items) => { if (alive && Array.isArray(items)) setFresh((was) => JSON.stringify(was) === JSON.stringify(items) ? was : items); }).catch(() => {}); };
    document.addEventListener("visibilitychange", look);
    return () => { alive = false; document.removeEventListener("visibilitychange", look); };
  }, []);
  const status = fresh ? "ready" : state.status;
  const books = useMemo(() => arrange(fresh || state.items), [fresh, state.items]);
  return <>
    <Title description="Swipe or drag to look through my books.">Reading</Title>
    {status === "loading" && <div className="book-row is-loading" aria-label="Loading the books"><div className="bk-stage"><ul>{[-1, 0, 1].map((i) => <li key={i} style={{ "--i": i }}><span /></li>)}</ul></div></div>}
    {status === "error" && <LoadError what="the books" retry={retry} />}
    {status === "ready" && !books.length && <div className="status-block"><h2>No books here yet</h2><p>They show up as I add them.</p></div>}
    {status === "ready" && !!books.length && <BookRow books={books} />}
  </>;
}

// ---------- the shell ----------

function Site() {
  const [active, setActive] = useState(sectionFromHash);
  const [picks, setPicks] = useState(picksFromSearch);
  const reducedMotion = useReducedMotion();
  const lenis = useLenis();
  const main = useRef(null);
  // A home card's figure rect, handed to the project page so it can fly from there.
  const morph = useRef(null);
  // How the page that is leaving should go. After a morph it's held where the reader saw it.
  const [leaving, setLeaving] = useState({ morph: false, shift: 0 });
  useLayoutEffect(() => {
    if (!leaving.morph) return;
    // The window already jumped to the top; pin the old page before the first paint.
    const old = main.current?.querySelector('.page-transition[aria-hidden="true"]');
    if (old) old.style.transform = `translateY(${-leaving.shift}px)`;
  }, [active]);
  useEffect(() => { trackPageView(); }, []);
  useEffect(() => { trackTabView(active); }, [active]);
  useEffect(() => {
    const update = () => {
      if (location.hash === "#main") return;
      setLeaving({ morph: false, shift: 0 });
      setActive(sectionFromHash());
      setPicks(picksFromSearch());
    };
    addEventListener("popstate", update);
    addEventListener("hashchange", update);
    return () => { removeEventListener("popstate", update); removeEventListener("hashchange", update); };
  }, []);
  // Where a trail is headed: the tool to open on the Skills page, or the role to open on
  // Experience. Any other move clears it, so coming back later starts at the top.
  const [skillFocus, setSkillFocus] = useState(null);
  const [roleFocus, setRoleFocus] = useState(null);
  function navigate(value, nextPicks = picks, { cardMorph = false } = {}) {
    if (value === active) return;
    setSkillFocus(null);
    setRoleFocus(null);
    const url = new URL(location.href);
    url.hash = value;
    if (collections[value]) url.searchParams.set("project", collections[value][nextPicks[value]].slug);
    else url.searchParams.delete("project");
    history.pushState(null, "", url);
    setLeaving({ morph: cardMorph, shift: window.scrollY });
    setActive(value);
    // Through Lenis when it's running, so its idea of the scroll position stays in sync.
    const instant = reducedMotion || cardMorph;
    if (lenis) lenis.scrollTo(0, { immediate: instant, force: true });
    else window.scrollTo({ top: 0, behavior: instant ? "instant" : "smooth" });
  }
  function changeItem(kind, index) {
    if (index < 0 || index >= collections[kind].length) return;
    setPicks((value) => ({ ...value, [kind]: index }));
    const url = new URL(location.href);
    url.searchParams.set("project", collections[kind][index].slug);
    history.replaceState(null, "", url);
  }
  function openWork(kind, index, fromFigure) {
    if (index < 0) return;
    const next = { ...picks, [kind]: index };
    setPicks(next);
    if (active === kind) { changeItem(kind, index); return; }
    const cardMorph = Boolean(fromFigure) && !reducedMotion;
    if (cardMorph) {
      morph.current = { slug: collections[kind][index].slug, from: fromFigure.getBoundingClientRect() };
      // The figure is "picked up" from the card, so the fading home page shouldn't keep a copy of it.
      fromFigure.style.visibility = "hidden";
    }
    navigate(kind, next, { cardMorph });
  }
  const showSkill = (tool) => { navigate("skills"); setSkillFocus({ tool }); };
  const followTrail = (place) => {
    if (place.to.section) { openWork(place.to.section, place.to.index); return; }
    navigate("experience");
    setRoleFocus(place.to.role);
  };
  const content = {
    about: <About navigate={navigate} />,
    projects: <Collection kind="projects" selected={picks.projects} onSelect={(i) => changeItem("projects", i)} morph={morph} onTool={showSkill} />,
    experience: <ExperienceStory openLink={({ section, slug }) => openWork(section, collections[section].findIndex((item) => item.slug === slug))} onTool={showSkill} isSkill={isSkill} arrive={roleFocus} />,
    education: <Education openWork={openWork} navigate={navigate} />,
    skills: <Skills focus={skillFocus} onGo={followTrail} />,
    credentials: <Credentials />,
    writing: <Writing />,
    reading: <Reading />,
  };
  return <div className="site">
    <a className="skip-link" href="#main">Skip to content</a>
    <Tabs.Root className="shell" value={active} onValueChange={navigate} orientation="horizontal" activationMode="manual">
      <header className="site-header"><div className="wrap header-inner">
        <a className="identity" href="#about" onClick={(event) => { event.preventDefault(); navigate("about"); }} aria-label="Shyam Patadia, home"><span className="mark" aria-hidden="true">sp</span><span className="identity-name">Shyam Patadia</span></a>
        <FloatingNavigation groups={navGroups} icons={navIcons} active={active} />
        <div className="header-tools"><ThemeToggle /><a className="resume-link" href={rootAsset(heroContent.resumeHref)}>Resume<ArrowUpRight size={14} aria-hidden="true" /></a></div>
      </div></header>
      <main id="main" className="wrap" ref={main} tabIndex={-1}>
        <Tabs.Content value={active} forceMount tabIndex={-1}>
          <AnimatePresence mode="popLayout" initial={false} custom={leaving}>
            <PageTransition key={active} arrival={leaving.morph ? "morph" : undefined} onReady={() => { if (document.activeElement === document.body) main.current?.querySelector("h1")?.focus({ preventScroll: true }); }}>{content[active]}</PageTransition>
          </AnimatePresence>
        </Tabs.Content>
      </main>
      <Footer />
    </Tabs.Root>
  </div>;
}

// The edge of the map, at the end of every page: the same live contour lines as the home
// intro, with one hill rising under a pin for where I am, labelled with my local time, so
// anyone about to write can see when it lands.
function localTime() {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: heroContent.timeZone }).replace("AM", "am").replace("PM", "pm");
}
function Footer() {
  const pinRef = useRef(null);
  const [time, setTime] = useState(localTime);
  useEffect(() => {
    const tick = setInterval(() => setTime(localTime()), 15000);
    return () => clearInterval(tick);
  }, []);
  const peaks = useMemo(() => [{ anchor: pinRef, height: 1.1, spread: 70 }], []);
  return <footer className="site-footer">
    <ContourField className="footer-field" peaks={peaks} cell={14} />
    <div className="wrap footer-inner">
      <div>
        <p className="signoff">Thanks for stopping by. If something here made you curious, write to me.</p>
        <nav className="footer-links" aria-label="Contact and profiles">
          <a href={heroContent.emailHref}><Mail size={16} aria-hidden="true" />{email}</a>
          <OutLink href={github.href}><Code2 size={16} aria-hidden="true" />GitHub</OutLink>
          <OutLink href={linkedin.href}><Link2 size={16} aria-hidden="true" />LinkedIn</OutLink>
        </nav>
      </div>
      <p className="here-now"><span className="here-pin" ref={pinRef} aria-hidden="true" /><span><strong>{heroContent.place}</strong><span>It’s {time} here</span></span></p>
    </div>
  </footer>;
}

export function App() {
  return <MotionConfig reducedMotion="user"><SmoothScroll><Site /></SmoothScroll></MotionConfig>;
}
