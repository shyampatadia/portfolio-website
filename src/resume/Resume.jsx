import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronDown, Download, Moon, Sun } from "lucide-react";
import { useReducedMotion } from "motion/react";

import { credentialsContent, heroContent } from "@/site/content";
import { SkillLogo } from "@/site/logos";
import { trackPageView, trackResume } from "@/utils/analytics";
import { Paper } from "./Paper";
import { items, sections, skills, threads, usedSkills } from "./facts";
import { startThreads } from "./threads";

const base = import.meta.env.BASE_URL;
const logoNames = { RAG: "RAG Architecture", "CI/CD": "CI/CD Pipelines" };

// "fun" or "classic": ?view=classic in the address wins, then the last choice made in this browser.
function firstView() {
  const asked = new URLSearchParams(window.location.search).get("view");
  if (asked === "fun" || asked === "classic") return asked;
  try { return localStorage.getItem("sp-resume-view") === "classic" ? "classic" : "fun"; } catch { return "fun"; }
}

export function Resume() {
  const [view, setView] = useState(firstView);
  useEffect(() => { trackPageView(); trackResume("view"); }, []);
  const choose = (next) => {
    setView(next);
    window.scrollTo(0, 0);
    try { localStorage.setItem("sp-resume-view", next); } catch { /* the choice just isn't kept */ }
    const url = new URL(window.location.href);
    if (next === "classic") url.searchParams.set("view", next); else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  };
  const [github, linkedin] = heroContent.socialLinks;

  return <main className="rs" data-view={view}>
    <header className="rs-top">
      <a href={`${base}index.html`} className="rs-home"><ArrowLeft size={16} aria-hidden="true" />Portfolio</a>
      <div className="rs-who"><h1>Shyam Patadia</h1><p>{heroContent.role}, Worcester, Massachusetts</p></div>
      <p className="rs-links">
        <a href={heroContent.emailHref}>Email</a>
        {[github, linkedin].map((link) => <a key={link.label} href={link.href} target="_blank" rel="noreferrer">{link.label}</a>)}
      </p>
      <div className="rs-acts">
        <span className="rs-views" role="group" aria-label="Resume version">
          {[["fun", "Fun"], ["classic", "Classic"]].map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => choose(key)}>{label}</button>)}
        </span>
        <ThemeButton /><PdfLink className="rs-pdf"><span className="sr-only">Download </span>PDF</PdfLink>
      </div>
    </header>
    {view === "fun" ? <Threaded /> : <Paper />}
  </main>;
}

// The resume on one sheet: the work on the left, skills and certificates always in view on the right,
// and threads that show which work used which skill. One entry is open at a time.
function Threaded() {
  const root = useRef(null), svg = useRef(null), strings = useRef(null);
  const still = useReducedMotion();
  // On a phone every entry starts closed, so the whole resume is a short scroll; elsewhere it opens on one
  // that leaves everything else in view.
  const [open, setOpen] = useState(() => (window.matchMedia("(max-width: 760px)").matches ? null : "masters"));
  const [pinned, setPinned] = useState(null);
  const [over, setOver] = useState(null); // { item } or { skill } under the mouse
  const now = over || (pinned ? { skill: pinned } : { item: open });

  const lit = useMemo(() => {
    const shown = threads.filter((thread) => (now.skill ? thread.skills.includes(now.skill) : thread.item === now.item));
    return {
      threads: new Set(shown.map((thread) => thread.id)),
      items: new Set(now.skill ? shown.map((thread) => thread.item) : [now.item]),
      skills: new Set(now.skill ? [now.skill] : shown.flatMap((thread) => thread.skills)),
      areas: new Set(shown.map((thread) => thread.area)),
    };
  }, [now.item, now.skill]);

  useEffect(() => { strings.current = startThreads(root.current, svg.current, still); return () => strings.current.stop(); }, [still]);
  useEffect(() => { strings.current.pluck(); }, [lit]);

  const hover = (what) => ({ onPointerEnter: (event) => event.pointerType === "mouse" && setOver(what), onPointerLeave: () => setOver(null) });
  const on = (yes) => (yes ? "" : undefined);
  const toggle = (key) => { setPinned(null); setOver(null); setOpen(open === key ? null : key); };

  return <div className="rs-sheet-grid" ref={root}>
    <div className="rs-work">
      {sections.map((section) => <section key={section.title} aria-labelledby={`rs-${section.title}`}>
        <h2 id={`rs-${section.title}`}>{section.title}</h2>
        <ul>{section.items.map((item) => <li key={item.key} data-open={on(open === item.key)} data-lit={on(lit.items.has(item.key))}>
          <h3><button type="button" aria-expanded={open === item.key} aria-controls={`rs-${item.key}`} onClick={() => toggle(item.key)} {...hover({ item: item.key })}>
            <b>{item.title}</b><span>{item.place || item.fact}</span><time>{item.dates}</time><ChevronDown size={16} aria-hidden="true" />
            <i data-knot={item.key} aria-hidden="true" />
          </button></h3>
          <div className="rs-body" id={`rs-${item.key}`} inert={open === item.key ? undefined : ""}><div><div className="rs-in">
            {item.points.length > 1 ? <ul>{item.points.map((point) => <li key={point}>{point}</li>)}</ul> : <p>{item.points[0]}</p>}
            {item.uses.length > 0 && <p className="rs-used"><b>Skills used:</b> {item.uses.join(", ")}</p>}
            {item.project && <a href={`${base}index.html?project=${item.project}#projects`}>{item.project === item.key ? "Read about this project" : "Read about Manava"}<ArrowUpRight size={14} aria-hidden="true" /></a>}
          </div></div></div>
        </li>)}</ul>
      </section>)}
    </div>

    <svg className="rs-threads" ref={svg} aria-hidden="true">{threads.map((thread) => <path key={thread.id} data-item={thread.item} data-area={thread.area} data-lit={on(lit.threads.has(thread.id))} style={{ "--w": 1 + thread.skills.length * .45 }} />)}</svg>

    <aside className="rs-side" aria-label="Skills and certifications">
      <section aria-labelledby="rs-skills"><h2 id="rs-skills">Skills</h2>
        <div className="rs-areas">{skills.map(({ area, list }) => <div key={area} data-lit={on(lit.areas.has(area))}>
          <h3><i data-knot={area} aria-hidden="true" />{area}</h3>
          <ul>{list.map((skill) => {
            const face = <><SkillLogo label={logoNames[skill] || skill} />{skill}</>;
            return <li key={skill} data-lit={on(lit.skills.has(skill))}>{usedSkills.has(skill)
              ? <button type="button" aria-pressed={pinned === skill} title={`Show where ${skill} was used`} onClick={() => setPinned(pinned === skill ? null : skill)} {...hover({ skill })}>{face}</button>
              : <span>{face}</span>}</li>;
          })}</ul>
        </div>)}</div>
      </section>
      <section aria-labelledby="rs-certs"><h2 id="rs-certs">Certifications</h2>
        <ul className="rs-certs">{credentialsContent.certifications.map((cert) => <li key={cert.title}><a href={cert.verifyHref} target="_blank" rel="noreferrer">
          <img src={`https://www.google.com/s2/favicons?domain=${cert.domain}&sz=128`} alt="" /><b>{cert.title}</b><span>{cert.issuer}, {cert.issued}</span>
        </a></li>)}</ul>
      </section>
    </aside>
  </div>;
}

function PdfLink({ className, children }) {
  return <a className={className} href={`${base}resume.pdf`} download="Shyam_Patadia_Resume.pdf" onClick={() => trackResume("download")}><Download size={15} aria-hidden="true" />{children}</a>;
}

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  const flip = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("sp-theme", next ? "dark" : "light"); } catch { /* the choice just isn't kept */ }
  };
  return <button type="button" onClick={flip}>{dark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}<span>{dark ? "Day" : "Night"}</span></button>;
}
