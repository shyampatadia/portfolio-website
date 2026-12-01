import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, MotionConfig, animate, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ContourField } from "./contour-field";
import { DISTANCE_KM, JourneyGlobe } from "./journey-globe";
import { SkillGlobe } from "./skill-globe";
import { ArrowRight, ArrowUpRight, Award, BookOpen, BriefcaseBusiness, ChevronLeft, ChevronRight, Code2, FlaskConical, GraduationCap, Layers3, Link2, Mail, MapPin, Moon, NotebookText, Sun, UserRound } from "lucide-react";
import { aboutContent, credentialsContent, educationContent, experienceContent, featuredWork, heroContent, projectsContent, researchContent, skillColumns } from "./content";
import { SkillLogo } from "./logos";
import { getBlogPosts, getBooks } from "@/utils/api";
import { trackPageView, trackTabView } from "@/utils/analytics";
import xlmLogo from "./assets/xlm.svg";
import wpiLogo from "./assets/wpi-tight.png";
import nmimsLogo from "./assets/nmims-tight.png";
import spgdSurface from "./assets/spgd-surface.png";
import spgdResults from "./assets/spgd-results.png";
import driverTask from "./assets/driver-task.png";
import { Figure } from "./figures";
import { DUR, Disclosure, EASE, EASE_IN, EASE_MOVE, FloatingNavigation, MorphDialog, PageTransition, Reveal, SlidingNumber, SmoothScroll, TiltCard, WordReveal, revealItem, useGlide, useLenis, useScrollMap } from "./interactions";
import "./contour.css";

// The navigation, in four groups so nine sections read as a structure, not a row.
const navGroups = [
  { label: "Home", items: ["About"] },
  { label: "Work", items: ["Projects", "Research", "Experience"] },
  { label: "Background", items: ["Education", "Skills", "Credentials"] },
  { label: "Notes", items: ["Writing", "Reading"] },
];
const sections = navGroups.flatMap((group) => group.items);
const navIcons = { About: UserRound, Projects: Layers3, Research: FlaskConical, Experience: BriefcaseBusiness, Education: GraduationCap, Skills: Code2, Credentials: Award, Writing: NotebookText, Reading: BookOpen };
const collections = { projects: projectsContent, research: researchContent };
const logos = { xlm: xlmLogo, wpi: wpiLogo, nmims: nmimsLogo };
const [github, linkedin] = heroContent.socialLinks;
const email = heroContent.emailHref.replace("mailto:", "");
// Pages serves the site from a subpath, so links go through BASE_URL, never a leading "/".
const rootAsset = (path) => `${import.meta.env.BASE_URL}${path.replace(/^\.?\//, "")}`;
const postHref = (slug) => `${import.meta.env.BASE_URL}blog/post.html?slug=${encodeURIComponent(slug)}`;
const sectionFromHash = () => {
  const raw = location.hash.slice(1).toLowerCase();
  const value = ({ summary: "about", certifications: "credentials", blog: "writing", bookshelf: "reading" })[raw] || raw;
  return sections.some((item) => item.toLowerCase() === value) ? value : "about";
};
const pickFromSearch = (kind) => Math.max(0, collections[kind].findIndex((item) => item.slug === new URLSearchParams(location.search).get("project")));
const picksFromSearch = () => ({ projects: pickFromSearch("projects"), research: pickFromSearch("research") });

// ---------- small pieces ----------

function Image({ src, alt, className = "", ...props }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return failed ? <span className={`image-fallback ${className}`}>{alt}</span> : <img src={src} alt={alt} className={className} onError={() => setFailed(true)} {...props} />;
}

function OutLink({ href, children, className = "" }) {
  return <a className={`out-link ${className}`} href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={14} aria-hidden="true" /></a>;
}

// A row of tool chips. With `onTool`, a tool that is also on the skills map becomes a way
// there (the other end of the trails on the Skills page).
function Tools({ items, onTool }) {
  if (!items?.length) return null;
  return <ul className="tools" aria-label="Tools">{items.map((item) => <li key={item}>{onTool && knownSkills.has(skillKey(item))
    ? <button type="button" className="tool-link" onClick={() => onTool(item)} aria-label={`${item}, on the skills map`}><SkillLogo label={item} />{item}</button>
    : <><SkillLogo label={item} />{item}</>}</li>)}</ul>;
}

function Title({ children, description }) {
  return <header className="section-title"><WordReveal as="h1" text={children} tabIndex={-1} />{description && <p>{description}</p>}</header>;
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

// The intro names three places; give each a way in.
const introPlaces = [
  { match: "xLM Continuous Validation", logo: xlmLogo, to: "experience", hint: "My experience at xLM" },
  { match: "WPI", logo: wpiLogo, logoOnly: true, to: "education", hint: "My studies at WPI" },
  { match: "wildfire research center", to: "experience", hint: "My work at the wildfire research center" },
];
const introPattern = new RegExp(`(${introPlaces.map((place) => place.match).join("|")})`);
function IntroText({ text, navigate }) {
  return text.split(introPattern).map((chunk, i) => {
    const place = introPlaces.find((item) => item.match === chunk);
    return place
      ? <a key={i} className="inline-place" href={`#${place.to}`} title={place.hint} onClick={(event) => { event.preventDefault(); navigate(place.to); }}>{place.logo && <Image src={place.logo} alt={place.logoOnly ? chunk : ""} />}{!place.logoOnly && chunk}</a>
      : chunk;
  });
}

const featured = featuredWork.map(({ section, slug }) => ({ section, index: collections[section].findIndex((item) => item.slug === slug) }))
  .filter((entry) => entry.index >= 0)
  .map((entry) => ({ ...entry, item: collections[entry.section][entry.index] }));

// ---------- About (home) ----------

// A home card. Cards rise into place as the strip scrolls in, each by a different amount, so
// they arrive at different speeds (tied to the scroll, not a timer).
function WorkCard({ entry, index, openWork, reduce }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 58%"] });
  const y = useScrollMap(scrollYProgress, [0, 1], [90 + index * 60, 0]);
  const opacity = useScrollMap(scrollYProgress, [0, .55], [0, 1]);
  return <motion.li ref={ref} style={reduce ? undefined : { y, opacity }}>
    <button type="button" className="work-item" onClick={(event) => openWork(entry.section, entry.index, event.currentTarget.querySelector(".fig-art"))}>
      <Figure slug={entry.item.slug} compact />
      <span className="work-meta">{entry.section === "research" ? "Research" : "Project"} · {entry.item.category}</span>
      <span className="work-title">{entry.item.title}<ArrowRight size={16} aria-hidden="true" /></span>
    </button>
  </motion.li>;
}

// My name in the three languages I speak (the "Languages" fact below): it rolls through them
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

// The bookshelf (the Reading tab's data) as the last row of "A little more about me", so the
// home page ends on something from outside work: the covers fanned like a hand of cards,
// opening wider on hover. It stays out of the way until the books arrive, and if they don't.
const numberWord = (n) => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] || String(n);
function ShelfFan({ navigate }) {
  const [books, setBooks] = useState([]);
  useEffect(() => {
    let alive = true;
    getBooks().then((items) => { if (alive && Array.isArray(items)) setBooks(items.filter((book) => book.status !== "to-read")); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!books.length) return null;
  const now = books.find((book) => book.status === "reading");
  const covers = (now ? [now, ...books.filter((book) => book !== now)] : books).slice(0, 7);
  const line = now ? `${now.title}, by ${now.author}.` : books.length > 1 ? `${numberWord(books.length)} books, from ${books[0].title} to ${books[books.length - 1].title}.` : `${books[0].title}.`;
  return <motion.div className="shelf-band" initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -10% 0px" }} transition={{ duration: DUR.base, ease: EASE }}>
    <button type="button" className="shelf-fan" onClick={() => navigate("reading")} aria-label="Open the bookshelf">
      {covers.map((book, i) => <span key={book.id} style={{ "--i": i - (covers.length - 1) / 2 }}><Cover book={book} /></span>)}
    </button>
    <div className="shelf-band-text">
      <p className="eyebrow">{now ? "Reading now" : "On my shelf"}</p>
      <p className="shelf-band-line">{line}</p>
      <button type="button" className="text-link" onClick={() => navigate("reading")}>Open the bookshelf<ArrowRight size={14} aria-hidden="true" /></button>
    </div>
  </motion.div>;
}

// "English, Hindi, Gujarati", each written in its own script.
const LANGUAGE_NAMES = { English: { text: "English" }, Hindi: { text: "हिन्दी", lang: "hi" }, Gujarati: { text: "ગુજરાતી", lang: "gu" } };
function FactValue({ fact }) {
  if (fact.label !== "Languages") return fact.value;
  const names = fact.value.split(", ");
  if (!names.every((name) => LANGUAGE_NAMES[name])) return fact.value;
  return <span className="languages" title={fact.value}>{names.map((name) => <span key={name} lang={LANGUAGE_NAMES[name].lang}>{LANGUAGE_NAMES[name].text}</span>)}</span>;
}

function About({ navigate, openWork }) {
  const reduce = useReducedMotion();
  const rise = (delay = 0) => reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, delay, ease: EASE } };
  // The intro eases back as you scroll: it sinks at a slower speed than the page, shrinks a
  // little and fades, while the sheet below slides up over it.
  const heroRef = useRef(null);
  const { scrollYProgress: heroOut } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useScrollMap(heroOut, [0, 1], ["0%", "42%"]);
  const heroScale = useScrollMap(heroOut, [0, 1], [1, .93]);
  const heroOpacity = useScrollMap(heroOut, [0, .8], [1, 0]);
  return <>
    <motion.section ref={heroRef} className="hero" style={reduce ? undefined : { y: heroY, scale: heroScale, opacity: heroOpacity }}>
      <ContourField />
      <div className="hero-copy">
        <WordReveal as="h1" text="Hi, I’m Shyam." tabIndex={-1} delay={.1} renderWord={(word) => word === "Shyam." ? <NameRoll /> : word} />
        <motion.p className="hero-role" {...rise(0.05)}><span>{heroContent.role}</span><span aria-hidden="true">·</span><span className="nowrap"><MapPin size={14} aria-hidden="true" />{heroContent.place}</span></motion.p>
        <motion.p className="hero-intro" {...rise(0.1)}><IntroText text={heroContent.intro} navigate={navigate} /></motion.p>
        <motion.div className="hero-links" {...rise(0.15)}>
          <a className="text-link" href={rootAsset(heroContent.resumeHref)}>Resume<ArrowUpRight size={14} aria-hidden="true" /></a>
          <OutLink className="text-link" href={github.href}>GitHub</OutLink>
          <OutLink className="text-link" href={linkedin.href}>LinkedIn</OutLink>
          <a className="text-link" href={heroContent.emailHref}>Email<ArrowUpRight size={14} aria-hidden="true" /></a>
        </motion.div>
      </div>
      <motion.figure className="portrait" {...rise(0.12)}><Image src={rootAsset(heroContent.portrait)} alt="Shyam Patadia" width="400" height="400" fetchpriority="high" /></motion.figure>
    </motion.section>

    <div className="home-sheet">
    <section className="home-work" aria-labelledby="work-title">
      <div className="row-head"><WordReveal as="h2" id="work-title" text="Things I’ve worked on" inView /><span className="row-links"><button type="button" className="text-link" onClick={() => navigate("research")}>Research<ArrowRight size={14} aria-hidden="true" /></button><button type="button" className="text-link" onClick={() => navigate("projects")}>Projects<ArrowRight size={14} aria-hidden="true" /></button></span></div>
      <ol className="work-strip">{featured.map((entry, i) => <WorkCard key={entry.item.slug} entry={entry} index={i} openWork={openWork} reduce={reduce} />)}</ol>
    </section>

    <motion.section className="about-me" aria-labelledby="about-title" initial={reduce ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -10% 0px" }} transition={{ duration: DUR.base, ease: EASE }}>
      <WordReveal as="h2" id="about-title" text="A little more about me" inView />
      <div className="about-grid">
        <div className="about-story">
          {aboutContent.story.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <dl className="facts">{aboutContent.quickFacts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd><FactValue fact={fact} /></dd></div>)}</dl>
        <ShelfFan navigate={navigate} />
      </div>
    </motion.section>
    </div>
  </>;
}

// ---------- Projects and Research ----------

const collectionCopy = {
  projects: { title: "Projects", noun: "project", plural: "projects", description: "Things I’ve built, with the code and write-ups where I have them." },
  research: { title: "Research", noun: "study", plural: "studies", description: "Studies and experiments, with the reports and data where I have them." },
};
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
    const article = stageRef.current?.querySelector(".item-detail");
    if (!pending || pending.slug !== slug || !article) return;
    const art = article.querySelector(".fig-art");
    const caption = article.querySelector("figcaption");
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
  const copy = collectionCopy[kind];
  const item = items[selected];
  const stageRef = useRef(null);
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
    <motion.div {...enter(.2)}><Title description={copy.description}>{copy.title}</Title></motion.div>
    <motion.nav className="item-index" aria-label={`Choose a ${copy.noun}`} {...enter(.26)}>{items.map((entry, i) => <button key={entry.slug} type="button" aria-pressed={selected === i} onClick={() => onSelect(i)}><span>{String(i + 1).padStart(2, "0")}</span>{entry.shortName || entry.title}</button>)}</motion.nav>
    <div className="item-stage" ref={stageRef}><AnimatePresence mode="wait" initial={false} custom={direction}>
    <motion.article className="item-detail" key={item.slug} custom={direction} variants={panel} initial={morphing ? false : "enter"} animate="center" exit="exit">
      <Figure slug={item.slug} instant={morphing} />
      <motion.div className="item-copy" {...(morphing ? enter(.4, 16) : {})}>
        <p className="eyebrow">{item.category}</p>
        <h2>{item.title}</h2>
        <p>{item.summary}</p>
        {!!item.metrics?.length && <dl className="results">{item.metrics.map((metric) => <div key={metric.label}><dt>{metric.label}</dt><dd><SlidingNumber value={metric.value} /></dd></div>)}</dl>}
        <Disclosure title="How it works and what I found"><ul className="plain-list">{item.achievements?.map((line) => <li key={line}>{line}</li>)}</ul><Tools items={item.technologies} onTool={onTool} /></Disclosure>
        {reportFigures[item.slug] && <Disclosure title="Figures from the report"><div className="report-figures">{reportFigures[item.slug].map((fig) => <button key={fig.label} type="button" onClick={() => setFigureOpen(fig.label)}>
          <motion.span className="report-thumb" layoutId={`figure-${fig.label}`} style={{ borderRadius: 6 }}><motion.img layoutId={`figure-img-${fig.label}`} src={fig.src} alt="" loading="lazy" /></motion.span>
          <span>{fig.label}</span>
        </button>)}</div></Disclosure>}
        {!!item.links?.length && <div className="item-links">{item.links.map((link) => <OutLink key={link.href} href={link.href}>{link.label}</OutLink>)}</div>}
      </motion.div>
      <MorphDialog layoutId={openFigure && `figure-${openFigure.label}`} open={Boolean(openFigure)} onClose={() => setFigureOpen(null)} label={openFigure?.label} className="figure-dialog">
        {openFigure && <>
          <motion.img layoutId={`figure-img-${openFigure.label}`} src={openFigure.src} alt={openFigure.label} />
          <motion.p className="figure-dialog-caption" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: .15 } }} exit={{ opacity: 0, transition: { duration: .08 } }}>{openFigure.label}<a className="text-link" href={openFigure.src} target="_blank" rel="noreferrer">Full size<ArrowUpRight size={14} aria-hidden="true" /></a></motion.p>
        </>}
      </MorphDialog>
    </motion.article>
    </AnimatePresence></div>
    <motion.div className="pager" {...enter(.5)}><span>{selected + 1} of {items.length} {copy.plural}</span><div><button type="button" aria-label={`Previous ${copy.noun}`} disabled={selected === 0} onClick={() => onSelect(selected - 1)}><ChevronLeft size={16} /></button><button type="button" aria-label={`Next ${copy.noun}`} disabled={selected === items.length - 1} onClick={() => onSelect(selected + 1)}><ChevronRight size={16} /></button></div></motion.div>
  </>;
}

// ---------- Experience ----------

// The journey: one vertical line, newest at the top. Each place, role, and degree is a stop on
// it. As you scroll, the line fills in ember and each stop lights up when the fill reaches it.
// Dates come from `start`/`end` (year-month) in content.js.
const monthOf = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + m - 1; };
// Short names for the two long titles, used in the indexes and on the skill trails.
const shortRole = { "Lead Software Engineer, AI/ML (Tech Lead)": "Tech lead, AI/ML", "Graduate Research Assistant": "Research assistant" };
const monthLabel = (ym) => new Date(`${ym}-01T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const roleId = (title) => `role-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
function lengthLabel(start, end) {
  const today = new Date();
  const months = (end ? monthOf(end) : today.getFullYear() * 12 + today.getMonth()) - monthOf(start) + 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years && `${years} yr${years > 1 ? "s" : ""}`, rest && `${rest} mo${rest > 1 ? "s" : ""}`].filter(Boolean).join(" ");
}

// The line meets the stops at 55% of the screen height, so the fill and the lit stops agree.
const LIT_LINE = "0px 0px -45% 0px";
function Stop({ kind, index, active, children }) {
  const [lit, setLit] = useState(false);
  return <motion.li className={`stop stop-${kind}`} data-stop={index} data-lit={lit || undefined} data-active={active || undefined} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -8% 0px" }} transition={{ duration: DUR.base, ease: EASE }}>
    <motion.span className="stop-dot" aria-hidden="true" viewport={{ margin: LIT_LINE }} onViewportEnter={() => setLit(true)} onViewportLeave={(entry) => { if (entry && entry.boundingClientRect.top > 0) setLit(false); }} />
    <div className="stop-body">{children}</div>
  </motion.li>;
}

function Journey({ children }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 55%", "end 55%"] });
  const fill = useSpring(scrollYProgress, { stiffness: 160, damping: 32, mass: .4 });
  return <ol className="journey" ref={ref}>
    <li className="journey-rail" aria-hidden="true"><motion.span style={{ scaleY: fill }} /></li>
    {children}
  </ol>;
}

// The panel beside the journey: the year of the stop you're reading (rolling, odometer style),
// where it happened (the company, whose header has scrolled away by the second role), and an
// index of every role and degree that glides you to it. `marked` is the index row to light.
function ExperienceHud({ entries, active, marked, onJump }) {
  const entry = entries[active] || entries[0];
  return <aside className="exp-hud" aria-label="Where you are in the timeline">
    <p className="exp-year"><SlidingNumber value={String(entry.year)} /></p>
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={entry.title} className="exp-now" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: DUR.fast, ease: EASE }}>
        {entry.logo && <Image src={entry.logo} alt="" />}
        <div><strong>{entry.title}</strong><span>{entry.sub}</span></div>
      </motion.div>
    </AnimatePresence>
    <ol className="exp-index">{entries.map((item, i) => item.inIndex && <li key={item.key}>
      <button type="button" aria-current={i === marked || undefined} onClick={() => onJump(i)}>
        {i === marked && <motion.span className="exp-index-pill" layoutId="exp-index-pill" transition={{ type: "spring", stiffness: 480, damping: 40 }} />}
        <span className="exp-index-year">{item.year}</span><span>{item.short}</span>
      </button>
    </li>)}</ol>
  </aside>;
}

// Below 1024px the panel doesn't fit, so its index becomes a strip pinned under the header:
// it marks the stop you're reading, keeps that chip in view, and jumps on tap.
function ExperienceStrip({ entries, marked, onJump }) {
  const listRef = useRef(null);
  useEffect(() => {
    const list = listRef.current, chip = list?.querySelector("[aria-current]");
    if (!chip || !list.offsetParent) return; // hidden on wide screens
    list.scrollTo({ left: chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [marked]);
  return <nav className="exp-strip" aria-label="Jump to a role or degree">
    <ol ref={listRef}>{entries.map((item, i) => item.inIndex && <li key={item.key}>
      <button type="button" aria-current={i === marked || undefined} onClick={() => onJump(i)}><span className="exp-index-year">{item.year}</span>{item.short}</button>
    </li>)}</ol>
  </nav>;
}

function Experience({ openWork, navigate, onTool, arrive }) {
  const wpi = educationContent.find((school) => school.key === "wpi");
  const nmims = educationContent.find((school) => school.key === "nmims");
  const stops = [
    ...experienceContent.map((org) => ({ type: "org", org, at: Math.max(...org.roles.map((role) => role.end ? monthOf(role.end) : Infinity)) })),
    { type: "degree", at: monthOf(wpi.start), date: wpi.start, text: "Started my master's in data science at WPI", short: "Master's at WPI" },
    { type: "degree", at: monthOf(nmims.end), date: nmims.end, text: "Finished my bachelor's in applied statistics at NMIMS, Mumbai", short: "Bachelor's at NMIMS" },
  ].sort((a, b) => b.at - a.at);
  // One entry per stop on the line, in order, for the panel.
  const yearOf = (ym) => Number(ym.slice(0, 4));
  // A no-break space before each "·", so a wrapped line never starts with the dot.
  const metaOf = (org) => org.meta.replaceAll(" · ", " · ");
  const entries = stops.flatMap((stop) => stop.type === "degree"
    ? [{ key: stop.date, year: yearOf(stop.date), title: stop.text, sub: monthLabel(stop.date), short: stop.short, inIndex: true }]
    : [
      { key: stop.org.org, year: Math.max(...stop.org.roles.map((role) => yearOf(role.start))), title: stop.org.org, sub: metaOf(stop.org), logo: logos[stop.org.logo] },
      ...stop.org.roles.map((role) => ({ key: role.title, year: yearOf(role.start), title: stop.org.org, sub: metaOf(stop.org), logo: logos[stop.org.logo], short: shortRole[role.title] || role.title, inIndex: true })),
    ]);
  const [active, setActive] = useState(0);
  // A company header has no index row of its own; light its first role instead.
  const marked = entries[active]?.inIndex ? active : entries.findIndex((entry, i) => i > active && entry.inIndex);
  const layoutRef = useRef(null);
  const lenis = useLenis();
  const { scrollY } = useScroll();
  // The stop you're reading is the last one whose top has passed the reading line (55% down).
  useMotionValueEvent(scrollY, "change", () => {
    const line = window.innerHeight * .55;
    let current = 0;
    layoutRef.current?.querySelectorAll("[data-stop]").forEach((el) => { if (el.getBoundingClientRect().top < line) current = Number(el.dataset.stop); });
    setActive((value) => value === current ? value : current);
  });
  const jump = (i) => {
    const el = layoutRef.current?.querySelector(`[data-stop="${i}"]`);
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -window.innerHeight * .3, duration: 1.2 }); else el.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  // Arriving from a skill trail: glide to that role once the page is in.
  useEffect(() => {
    const el = arrive && document.getElementById(arrive);
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      if (lenis) lenis.scrollTo(el, { offset: -window.innerHeight * .2, duration: 1.4 }); else el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [arrive]); // eslint-disable-line react-hooks/exhaustive-deps
  let n = -1;
  const next = () => (n += 1);
  return <>
    <Title description="A research assistantship at WPI now, and four years at xLM before that, from test automation to leading the team that built its AI platform.">Experience</Title>
    <div className="exp-layout" ref={layoutRef}>
    <ExperienceHud entries={entries} active={active} marked={marked} onJump={jump} />
    <ExperienceStrip entries={entries} marked={marked} onJump={jump} />
    <Journey>{stops.flatMap((stop) => stop.type === "degree"
      ? [(() => { const i = next(); return <Stop kind="degree" key={stop.date} index={i} active={i === active}><p className="degree-stop"><time>{monthLabel(stop.date)}</time>{stop.text}<button type="button" className="text-link" onClick={() => navigate("education")}>Education<ArrowRight size={14} aria-hidden="true" /></button></p></Stop>; })()]
      : [
        (() => { const i = next(); return <Stop kind="org" key={stop.org.org} index={i} active={i === active}><header className="org-head"><Image src={logos[stop.org.logo]} alt="" /><div><h2>{stop.org.org}</h2><p>{stop.org.meta}</p></div></header></Stop>; })(),
        ...stop.org.roles.map((role) => { const i = next(); return <Stop kind="role" key={role.title} index={i} active={i === active}><article className="role role-card" id={roleId(role.title)}>
          <header className="role-head"><h3>{role.title}</h3><span>{role.range}<span className="role-length"> · {lengthLabel(role.start, role.end)}</span></span></header>
          <div className="role-body">
            <p className="role-summary">{role.summary}</p>
            <ul className="plain-list">{role.achievements.map((line) => <li key={line}>{line}</li>)}</ul>
            {role.link && <button type="button" className="text-link" onClick={() => openWork(role.link.section, collections[role.link.section].findIndex((item) => item.slug === role.link.slug))}>{role.link.label}<ArrowRight size={14} aria-hidden="true" /></button>}
          </div>
          {role.technologies?.length
            ? <aside className="role-stack" aria-label={`Stack for ${role.title}`}><p className="meta">Stack</p><Tools items={role.technologies} onTool={onTool} /></aside>
            : role.figure && <aside className="role-stack"><p className="role-figure-label">{role.figure.label}</p><Figure slug={role.figure.slug} compact /></aside>}
        </article></Stop>; }),
      ])}</Journey>
    </div>
  </>;
}

// ---------- Education ----------

// "GPA 4.00 / 4.00": the grade rolls up; the rest stays put.
function Score({ value }) {
  const match = /^(\D*)(\d+(?:\.\d+)?)(.*)$/.exec(value);
  return match ? <>{match[1]}<SlidingNumber value={match[2]} />{match[3]}</> : value;
}

// The journey: Mumbai to Worcester. The globe stays pinned while you scroll through the
// section; it turns along the route as the route draws, the distance counts up, and the
// two chapters (bachelor's, the four years at xLM in between, master's) take turns beside it.
function EducationJourney() {
  const stageRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ["start start", "end end"] });
  const km = useScrollMap(scrollYProgress, [.14, .8], [0, DISTANCE_KM]);
  const kmText = useTransform(km, (v) => Math.round(v).toLocaleString("en-US"));
  // Chapters hand over with a short gap, so two never show at once.
  const first = useScrollMap(scrollYProgress, [0, .3, .35], [1, 1, 0]);
  const between = useScrollMap(scrollYProgress, [.36, .41, .55, .6], [0, 1, 1, 0]);
  const second = useScrollMap(scrollYProgress, [.61, .66, 1], [0, 1, 1]);
  const firstY = useTransform(first, [0, 1], [18, 0]);
  const betweenY = useTransform(between, [0, 1], [18, 0]);
  const secondY = useTransform(second, [0, 1], [18, 0]);
  const [nmims, wpi] = [educationContent.find((s) => s.key === "nmims"), educationContent.find((s) => s.key === "wpi")];
  return <section className="journey-stage" ref={stageRef} aria-label="From Mumbai to Worcester">
    <div className="journey-sticky">
      <div className="journey-copy">
        <div className="journey-chapters">
          <motion.div className="chapter" style={{ opacity: first, y: firstY }}>
            <p className="chapter-when">{nmims.range.replace(" to ", " – ")} · Mumbai</p>
            <h2>{nmims.degree}</h2>
            <p>{nmims.school}. {nmims.notes[0]}</p>
          </motion.div>
          <motion.div className="chapter" style={{ opacity: between, y: betweenY }} aria-hidden="true">
            <p className="chapter-when">2021 – 2025</p>
            <h2>Four years at xLM in between</h2>
            <p>From test automation to tech lead on Manava.</p>
          </motion.div>
          <motion.div className="chapter" style={{ opacity: second, y: secondY }}>
            <p className="chapter-when">{wpi.range.replace(" to ", " – ")} · Worcester</p>
            <h2>{wpi.degree}</h2>
            <p>{wpi.school}, {wpi.score}.</p>
          </motion.div>
        </div>
        <p className="journey-distance"><motion.span>{kmText}</motion.span><span> of {DISTANCE_KM.toLocaleString("en-US")} km, Mumbai to Worcester</span></p>
      </div>
      <JourneyGlobe progress={scrollYProgress} />
    </div>
  </section>;
}

function Education({ openWork }) {
  return <>
    <Title description="Data science at WPI now. Applied statistics in Mumbai before that.">Education</Title>
    <EducationJourney />
    <Reveal className="schools">{educationContent.map((school) => <motion.article className="school" key={school.key} {...revealItem}>
      <header className="school-head">
        <Image className="school-logo" src={logos[school.key]} alt="" />
        <div><h2>{school.degree}</h2><p>{school.school} · {school.place}</p></div>
      </header>
      <dl className="school-facts"><div><dt>When</dt><dd>{school.range}</dd></div><div><dt>Grade</dt><dd><Score value={school.score} /></dd></div></dl>
      <ul className="plain-list">{school.notes.map((note) => <li key={note}>{note}</li>)}</ul>
      {school.fromClass && <div className="school-block"><h3>Work that started in class</h3><ul className="link-list">{school.fromClass.map((entry) => <li key={entry.slug}><button type="button" onClick={() => openWork(entry.section, collections[entry.section].findIndex((item) => item.slug === entry.slug))}>{entry.text}<ArrowRight size={14} aria-hidden="true" /></button></li>)}</ul></div>}
      {school.courses && <div className="school-block"><h3>Courses</h3><Reveal as="ul" className="chips">{school.courses.map((course) => <motion.li key={course} {...revealItem}>{course}</motion.li>)}</Reveal></div>}
    </motion.article>)}</Reveal>
  </>;
}

// ---------- Skills ----------

// Skills as a small world (skill-globe.jsx): one island per kind of work, explored by
// dragging and clicking, not by scrolling. The work that isn't a tool follows on a dark card.
const skillOrder = ["Languages", "AI tools and agents", "Web, APIs, and data", "Machine learning", "Cloud and infrastructure", "Testing"];
const skillAreas = skillColumns.flat().sort((a, b) => skillOrder.indexOf(a.title) - skillOrder.indexOf(b.title));

// Trails between the map and the work. Every project, study, and role lists its technologies;
// a skill on the map that appears in those lists gets a trail to each place that used it, and
// those places' tool chips lead back to the map (Tools with `onTool`). Labels are matched
// loosely ("C#/.NET" and "C# / .NET" are one tool).
const skillKey = (label) => label.toLowerCase().replace(/[^a-z0-9+#]/g, "");
const knownSkills = new Set(skillAreas.flatMap((area) => area.skills.map(skillKey)));
const skillTrails = {};
[
  ...projectsContent.map((item, index) => ({ kind: "Project", label: item.shortName || item.title, tech: item.technologies, to: { section: "projects", index } })),
  ...researchContent.map((item, index) => ({ kind: "Research", label: item.shortName || item.title, tech: item.technologies, to: { section: "research", index } })),
  ...experienceContent.flatMap((org) => org.roles.map((role) => ({ kind: "Role", label: shortRole[role.title] || role.title, tech: role.technologies, to: { role: roleId(role.title) } }))),
].forEach((place) => {
  for (const key of new Set((place.tech || []).map(skillKey))) if (knownSkills.has(key)) (skillTrails[key] ??= []).push(place);
});

function Skills({ focus, onGo }) {
  return <>
    <Title description="The languages, frameworks, and tools I work with, one island for each kind of work.">Skills</Title>
    <SkillGlobe areas={skillAreas} trails={skillTrails} keyOf={skillKey} focus={focus} onGo={onGo} />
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
    <Reveal as="ul" className="credentials">{credentialsContent.certifications.map((item) => <TiltCard key={item.title} {...revealItem}>
      <header><Image src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=64`} alt="" /><div><h2>{item.title}</h2><p className="meta">{item.issuer} · {item.issued}</p></div></header>
      <p>{item.summary}</p>
      <footer><span className="meta">{item.validity}</span><OutLink href={item.verifyHref}>Verify</OutLink></footer>
    </TiltCard>)}</Reveal>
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

// A cover on the shelf. Picking it grows the cover into a card with my notes (MorphDialog):
// the button and the dialog share `book-<id>`, the cover image shares `book-cover-<id>`.
function Cover({ book }) {
  return book.cover_image_url
    ? <img src={book.cover_image_url} alt={`${book.title} by ${book.author}`} loading="lazy" />
    : <span className="book-plain"><strong>{book.title}</strong><small>{book.author}</small></span>;
}

// A real book on the shelf: cover, spine and page edge in CSS 3D. At rest it stands turned a
// little so the spine shows; hovering turns it toward you and lifts it off the shelf; picking
// it grows it into the notes card (the button shares `book-<id>` with the dialog).
const SPINES = ["var(--ink)", "var(--ember-ink)", "var(--shelf)", "oklch(46% .06 155)", "var(--muted)", "oklch(36% .05 30)"];
function Book({ book, index, onOpen }) {
  return <motion.li {...revealItem}>
    <motion.button layoutId={`book-${book.id}`} type="button" className="book3d" onClick={onOpen} title={`${book.title} by ${book.author}`} style={{ borderRadius: 4, "--spine": SPINES[index % SPINES.length] }}>
      <span className="book3d-body">
        <span className="book3d-cover"><Cover book={book} /></span>
        <span className="book3d-spine" aria-hidden="true"><span>{book.title}</span></span>
        <span className="book3d-pages" aria-hidden="true" />
      </span>
    </motion.button>
  </motion.li>;
}

function Reading() {
  const [state, retry] = useApi(() => getBooks());
  const [openId, setOpenId] = useState(null);
  const books = state.items;
  const current = books.filter((book) => book.status === "reading");
  const read = books.filter((book) => book.status === "read").sort((a, b) => (b.date_finished || "").localeCompare(a.date_finished || ""));
  const next = books.filter((book) => book.status === "to-read");
  const open = read.find((book) => book.id === openId);
  return <>
    <Title description="What I’m reading, what I’ve read, and a few notes on the ones that stuck.">Reading</Title>
    {state.status === "loading" && <div className="shelf is-loading" aria-label="Loading the bookshelf"><ul>{Array.from({ length: 6 }, (_, i) => <li key={i}><span className="book" /></li>)}</ul></div>}
    {state.status === "error" && <LoadError what="the bookshelf" retry={retry} />}
    {state.status === "ready" && !books.length && <div className="status-block"><h2>The shelf is empty for now</h2><p>Books show up here as I add them.</p></div>}
    {state.status === "ready" && !!books.length && <>
      {!!current.length && <section className="reading-now" aria-labelledby="now-reading">
        <h2 id="now-reading">Reading now</h2>
        {current.map((book) => <article key={book.id}>
          {book.cover_image_url ? <Image className="cover" src={book.cover_image_url} alt={`${book.title} cover`} /> : <span className="cover book-plain"><strong>{book.title}</strong></span>}
          <div><h3>{book.title}</h3><p className="meta">{book.author}</p>{book.review && <p>{book.review}</p>}</div>
        </article>)}
      </section>}
      {!!read.length && <section className="shelf" aria-labelledby="read-title">
        <div className="row-head"><h2 id="read-title">Read</h2><span className="meta">{read.length} books · open a cover for my notes</span></div>
        <Reveal as="ul">{read.map((book, i) => <Book key={book.id} book={book} index={i} onOpen={() => setOpenId(book.id)} />)}</Reveal>
        <MorphDialog layoutId={open && `book-${open.id}`} open={Boolean(open)} onClose={() => setOpenId(null)} label={open && `${open.title}: my notes`} className="book-dialog">
          {open && <>
            <div className="book-dialog-cover"><Cover book={open} /></div>
            <motion.div className="book-dialog-text" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: .14, duration: DUR.base, ease: EASE } }} exit={{ opacity: 0, transition: { duration: .08 } }}>
              <h3>{open.title}</h3>
              <p className="meta">{open.author}{open.rating ? ` · ${open.rating} / 5` : ""}{open.date_finished ? ` · finished ${dateOf(open.date_finished)}` : ""}</p>
              {open.review && <p>{open.review}</p>}
            </motion.div>
          </>}
        </MorphDialog>
      </section>}
      {!!next.length && <section className="up-next" aria-labelledby="next-title"><h2 id="next-title">Up next</h2><ul className="chips">{next.map((book) => <li key={book.id}>{book.title} <span className="meta">{book.author}</span></li>)}</ul></section>}
    </>}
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
  // Where a trail is headed: the tool to open on the skills map, or the role to glide to on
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
    about: <About navigate={navigate} openWork={openWork} />,
    projects: <Collection kind="projects" selected={picks.projects} onSelect={(i) => changeItem("projects", i)} morph={morph} onTool={showSkill} />,
    research: <Collection kind="research" selected={picks.research} onSelect={(i) => changeItem("research", i)} morph={morph} onTool={showSkill} />,
    experience: <Experience openWork={openWork} navigate={navigate} onTool={showSkill} arrive={roleFocus} />,
    education: <Education openWork={openWork} />,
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
