// Experience: my work as one sentence. Each job is a clause with a small drawing in it. On wide
// screens each line also carries the company's logo and the job title; opening it lifts the
// drawing out of the words and sets it, playing, beside the details (one shared layout element). On
// phones every job is simply there. The words come from `experienceContent` in content.js;
// the drawings and icons are matched to a job by its start month.
import { useEffect, useRef, useState } from "react";
import { AppWindow, ArrowRight, ArrowUpRight, Blocks as BlocksIcon, Bot, Building2, ChartColumn, ChevronDown, CloudSun, Database, Factory, Flame, Layers, ListChecks, Map as MapIcon, Package, Route, Trees, Users, Wind } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { ContourField } from "./contour-field";
import { experienceContent, workContent } from "./content";
import { EASE, SlidingNumber, useLenis } from "./interactions";
import { SkillLogo } from "./logos";
import { Scene, agent, blocks, checks, fire } from "./story-scenes";
import xlm from "./assets/xlm.svg";
import wpi from "./assets/wpi-tight.png";

const logos = { xlm, wpi };

// The drawings, all on a 96 x 48 tile.
const Checks = () => <svg viewBox="0 0 96 48">{[0, 1, 2].map((i) => <g key={i} style={{ "--i": i }}><rect className="g-box" x={9 + i * 28} y="13" width="22" height="22" rx="5" /><path className="g-tick" pathLength="1" d={`M${14.5 + i * 28} 24.5l4 4.2 7.5-8.7`} /></g>)}</svg>;
const Blocks = () => <svg viewBox="0 0 96 48"><rect className="g-hot" x="14" y="31" width="68" height="9" rx="2.5" />{[[18, 19], [38, 19], [58, 19], [28, 7], [48, 7]].map(([x, y], i) => <rect key={x + "-" + y} className="g-block" style={{ "--i": i }} x={x} y={y} width="18" height="10" rx="2.5" />)}</svg>;
const Agent = () => <svg viewBox="0 0 96 48"><rect className="g-page" x="13" y="6" width="32" height="36" rx="3.5" />{[13, 19.5, 26, 32.5].map((y, i) => <path key={y} className="g-line" style={{ "--i": i }} pathLength="1" d={`M19 ${y + 1}h${i === 3 ? 12 : 20}`} />)}<rect className="g-page" x="53" y="13" width="31" height="22" rx="3.5" /><rect className="g-button" x="62" y="20" width="13" height="8" rx="2.5" /><path className="g-cursor" d="M0 0l0 13 3.6-3.2 5.2-.3z" /></svg>;
const Fire = () => <svg viewBox="0 0 96 48">{["M9 27C10 12 27 5 47 7c22 1 41 7 40 19-1 13-22 17-42 16C24 42 8 39 9 27z", "M20 27c1-10 14-14 28-13 15 0 28 4 28 12 0 9-15 11-29 11-14 0-28-1-27-10z", "M31 27c0-6 9-8 17-7 9 0 17 2 17 7 0 5-9 6-17 6-9 0-17-1-17-6z", "M42 26.500c0-2 3-3 6-3s7 1 7 3-3 3-7 3-6-1-6-3z"].map((d, i) => <path key={d} className="g-ring" style={{ "--i": 3 - i, "--o": .22 + i * .24 }} d={d} />)}</svg>;

const looks = {
  "2021-07": { Art: Checks, scene: checks, hint: "Click to run them again.", icons: [AppWindow, ChartColumn] },
  "2022-09": { Art: Blocks, scene: blocks, hint: "Click to send out a release.", icons: [Package, ListChecks, BlocksIcon] },
  "2023-11": { Art: Agent, scene: agent, hint: "A computer-use agent running a test. The screens are made up.", icons: [Bot, Factory, Route, Layers, Users] },
  "2026-03": { Art: Fire, scene: fire, hint: "Move over the map to turn the wind. The land is made up.", icons: [Database, MapIcon] },
};
// `reads`: the linked project's own links (a writeup), so each address lives in one place
const useIcons = { LANDFIRE: Trees, GridMet: CloudSun, HRRR: Wind, "Overture Maps": Building2, FARSITE: Flame };
const jobs = experienceContent.flatMap((org) => org.roles.map((role) => ({ ...role, org: org.org, logo: logos[org.logo], reads: workContent.find((item) => item.slug === role.link?.slug)?.links || [], ...looks[role.start] }))).sort((a, b) => a.start.localeCompare(b.start));
const last = jobs.length - 1;

const GROW = { type: "spring", stiffness: 210, damping: 27, mass: .9 };
const touch = matchMedia("(hover: none)").matches;
const hintOf = (job) => touch ? job.hint.replace("Click", "Tap").replace("Move over the map", "Drag on the map") : job.hint;

function useWide() {
  const query = "(min-width: 901px)", [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query), on = () => setWide(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return wide;
}

// Each point rises in turn; its icon draws itself and its rule runs across (contour.css).
function Marked({ text, phrase }) {
  const at = text.indexOf(phrase);
  return at < 0 ? text : <>{text.slice(0, at)}<b>{phrase}</b>{text.slice(at + phrase.length)}</>;
}
function Did({ job }) {
  return <section className="tale-did"><h4>What I did</h4><ul data-count={job.did.length}>{job.did.map((item, i) => {
    const Icon = job.icons[i];
    return <motion.li key={item.title} style={{ "--i": i }} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: .5, delay: .12 + i * .07, ease: EASE }}>
      <span className="did-icon" aria-hidden="true"><Icon size={20} strokeWidth={1.9} /></span><div><strong>{item.title}</strong><p><Marked text={item.text} phrase={item.key} /></p></div>
    </motion.li>;
  })}</ul></section>;
}

// A tool that is also on the Skills page is a way there.
function Stack({ job, onTool, isSkill }) {
  const chip = (name) => {
    const Icon = useIcons[name], face = <>{Icon ? <Icon className="use-icon" size={20} aria-hidden="true" /> : <SkillLogo label={name} />}{name}</>;
    return isSkill(name) ? <button type="button" className="tool-link" onClick={() => onTool(name)} aria-label={`${name}, on the Skills page`}>{face}</button> : face;
  };
  return <section className="tale-stack"><h4>{job.uses ? "Data and tools" : "Skills used"}</h4><ul className="tools">{(job.uses || job.technologies).map((name, i) => <motion.li key={name} style={{ "--i": i }} initial={{ opacity: 0, scale: .8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: .35, delay: .2 + i * .035, ease: EASE }}>{chip(name)}</motion.li>)}</ul></section>;
}

// how long the job lasted, counted up when it opens
const monthsIn = ({ start, end }) => { const at = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + m; }, now = new Date(); return (end ? at(end) : now.getFullYear() * 12 + now.getMonth() + 1) - at(start) + 1; };
function Months({ job: role }) {
  const total = monthsIn(role), [value, setValue] = useState(0);
  useEffect(() => { const id = setTimeout(() => setValue(total), 160); return () => clearTimeout(id); }, [total]);
  return <em className="tale-months"><SlidingNumber value={String(value).padStart(2, "0")} /> months{role.end ? "" : " so far"}</em>;
}

// words rise into place one after another when the page opens
function Words({ text, from, gap }) {
  return text.split(" ").map((word, i, all) => <span key={i} className="tale-word"><motion.span initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: .7, delay: from + i * .035, ease: EASE }}>{word}</motion.span>{i < all.length - 1 || gap ? " " : ""}</span>);
}

// On wide screens the title is already on the line above the panel.
function Role({ job, openLink, titled }) {
  return <><header className="tale-role">{titled && <h3>{job.title}</h3>}<p><b>{job.org}</b><span>{job.range}</span><Months job={job} /></p></header>
    <p className="tale-text">{job.summary}</p>
    {job.link && <p className="tale-links"><button type="button" className="text-link" onClick={() => openLink(job.link)}>{job.link.label}<ArrowRight size={15} aria-hidden="true" /></button>{job.reads.map((item) => <a key={item.href} className="text-link" href={item.href} target="_blank" rel="noreferrer">{item.label}<ArrowUpRight size={15} aria-hidden="true" /></a>)}</p>}</>;
}

function Clause({ job, index, open, passed, telling, onOpen, wide, openLink, onTool, isSkill }) {
  const ref = useRef(null), [seen, setSeen] = useState(false), { Art, story } = job, from = .1 + index * .14;
  useEffect(() => { const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "-12% 0px -40% 0px" }); io.observe(ref.current); return () => io.disconnect(); }, []);
  if (!wide) return <li className="tale-part" ref={ref} data-live={seen || undefined}>
    <div className="tale-mark"><span className="tale-when">{story.when}</span><img src={job.logo} alt="" /></div>
    <h2><span className="tale-words"><span className="tale-ink">{story.before} {story.after}</span></span></h2>
    <Role job={job} openLink={openLink} titled /><Did job={job} /><Stack job={job} onTool={onTool} isSkill={isSkill} />
    <div className="tale-scene"><Scene make={job.scene} /></div><p className="scene-hint">{hintOf(job)}</p>
  </li>;
  return <motion.li layout="position" transition={GROW} className="tale-part" ref={ref} data-live={open || telling || undefined} data-passed={passed || undefined} data-open={open || undefined}>
    <span className="tale-path" aria-hidden="true"><i /><em /></span>
    <h2><button type="button" aria-expanded={open} onClick={onOpen}>
      <span className="tale-mark"><span className="tale-when">{story.when}</span><motion.img layout transition={GROW} src={job.logo} alt={job.org} /></span>
      <span className="tale-line"><span className="tale-words"><span className="tale-ink"><Words text={story.before} from={from} gap /></span>
        {!open && <motion.span layoutId={`art-${index}`} transition={GROW} className="tale-art" style={{ borderRadius: 9 }} aria-hidden="true"><Art /></motion.span>}
        <motion.span layout="position" transition={GROW} className="tale-tail"><span className="tale-ink"><Words text={story.after} from={from + .12} /></span></motion.span></span><motion.span layout="position" transition={GROW} className="tale-title">{job.title}</motion.span></span>
      <ChevronDown className="tale-more" size={22} aria-hidden="true" />
    </button></h2>
    {open && <div className="tale-panel">
      <motion.div className="tale-main" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, delay: .08, ease: EASE }}><Role job={job} openLink={openLink} /><Stack job={job} onTool={onTool} isSkill={isSkill} /></motion.div>
      <aside><motion.div layoutId={`art-${index}`} transition={GROW} className="tale-scene" style={{ borderRadius: 14 }}><Scene make={job.scene} /></motion.div>
        <motion.p className="scene-hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .3 }}>{hintOf(job)}</motion.p></aside>
      <Did job={job} />
    </div>}
  </motion.li>;
}

// The contour map behind the page. It sticks to the window inside the page's own box, so it
// ends where the footer (which has its own map) begins and moves with the page transition.
// Its hill follows the job being read: an unseen point eases towards that job's picture, and
// the map raises its peak under the point.
function Ground({ wide }) {
  const view = useRef(null), point = useRef(null);
  useEffect(() => {
    let raf, x = innerWidth * .7, y = innerHeight * .5;
    const step = () => {
      if (!view.current) return; // the page has just been left
      const page = view.current.closest(".tale-page"), el = page.querySelector(".tale-part[data-open] .tale-scene") || page.querySelector(".tale-part[data-live] h2");
      if (el) {
        const r = el.getBoundingClientRect(), box = view.current.getBoundingClientRect();
        x += (r.left + r.width / 2 - box.left - x) * .06;
        y += (Math.max(-200, Math.min(box.height + 200, r.top + r.height / 2 - box.top)) - y) * .06;
      }
      point.current.style.transform = `translate(${x}px, ${y}px)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="tale-ground" aria-hidden="true"><div ref={view}><i ref={point} /><ContourField className="tale-map" cell={wide ? 10 : 12} maxDpr={1.5} peaks={[{ anchor: point, height: 2, spread: wide ? 360 : 170 }]} /></div></div>;
}

// `arrive` is the start month of a job to open, when a trail on the Skills page led here.
export function ExperienceStory({ arrive, openLink, onTool, isSkill }) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, sent = jobs.findIndex((job) => job.start === arrive);
  // On arrival the sentence tells itself: each part lights up in turn, then "Now" opens.
  const tell = !calm && sent < 0;
  const wide = useWide(), lenis = useLenis(), list = useRef(null), timer = useRef(0);
  const [open, setOpen] = useState(tell ? -1 : sent < 0 ? last : sent), [telling, setTelling] = useState(tell ? 0 : -1);
  useEffect(() => {
    if (telling < 0) return undefined;
    const id = setTimeout(() => { if (telling < last) setTelling(telling + 1); else { setTelling(-1); setOpen(last); } }, telling ? 130 : 260);
    return () => clearTimeout(id);
  }, [telling]);
  // Bring a job into view once it has opened, but only if part of it is off the screen.
  const reveal = (i, delay) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = list.current?.children[i];
      if (!el) return;
      const { top, bottom } = el.getBoundingClientRect(), roof = 76;
      const by = top < roof || !wide ? top - roof : Math.min(top - roof, Math.max(0, bottom - innerHeight));
      if (Math.abs(by) < 2) return;
      if (lenis) lenis.scrollTo(scrollY + by, { duration: .9 }); else scrollBy({ top: by, behavior: calm ? "instant" : "smooth" });
    }, delay);
  };
  useEffect(() => { if (sent >= 0) reveal(sent, 600); return () => clearTimeout(timer.current); }, [lenis]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (i) => { setTelling(-1); setOpen(i); reveal(i, 520); };
  // Clicking the open line closes it; its drawing goes back into the sentence, and
  // the page glides up if the start of the sentence is off the screen.
  const toggle = (i) => { if (open !== i) { pick(i); return; } setTelling(-1); setOpen(-1); reveal(0, 260); };
  const keys = (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!d || !wide || !e.target.closest("h2")) return;
    e.preventDefault();
    const at = [...list.current.children].findIndex((li) => li.contains(e.target)), i = Math.min(last, Math.max(0, at + d));
    pick(i);
    list.current.children[i].querySelector("button").focus({ preventScroll: true });
  };
  // how far the line is filled: to the open job, or all the way when every job is closed
  const reach = telling >= 0 ? telling : open < 0 ? jobs.length : open;
  return <div className="tale-page"><Ground key={wide} wide={wide} />
    <header className="tale-head"><h1 tabIndex={-1}>Experience</h1><p>My work so far, in one sentence: four roles at xLM and WPI since 2021.{wide && " Click any line to open or close it."}</p></header>
    <LayoutGroup><ol className="tale" ref={list} onKeyDown={keys}>{jobs.map((job, i) => <Clause key={job.start} job={job} index={i} wide={wide} open={open === i} passed={i < reach} telling={telling === i} onOpen={() => toggle(i)} openLink={openLink} onTool={onTool} isSkill={isSkill} />)}</ol></LayoutGroup>
  </div>;
}
