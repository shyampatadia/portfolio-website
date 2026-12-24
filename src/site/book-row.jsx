// Reading: the books standing in a row, covers forward, the middle one facing you and the rest turned
// towards it. Drag, swipe, scroll sideways or use the arrow keys. Everything here comes from what is
// saved in the admin: nothing is written per book, so a new or edited one needs no code.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const TONES = [["#1f5a4a", "#f3ead2"], ["#7d2f3a", "#f6e3cf"], ["#28486f", "#efe6d0"], ["#a4532a", "#fbeedb"], ["#4d4a78", "#f0e8da"], ["#3f3a34", "#f2d9a8"]];
const toneOf = (text) => TONES[[...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
const wrap = (value, n) => ((value % n) + n) % n;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const STATES = { reading: "Reading now", "to-read": "On my list" };

// The cover, or a drawn one when there's no image or it doesn't load. Books keep the proportions of
// their picture, unless it isn't shaped like a book, and then it's cropped to one.
function Cover({ book, onShape }) {
  const url = book.cover_image_url, [bad, setBad] = useState(false), img = useRef(null);
  const shape = () => { const el = img.current; if (el?.naturalWidth) { const r = el.naturalWidth / el.naturalHeight; onShape(r > .55 && r < .84 ? r : 2 / 3); } };
  useEffect(() => { if (img.current?.complete) shape(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (url && !bad) return <img ref={img} src={url} alt="" draggable="false" onLoad={shape} onError={() => { setBad(true); onShape(2 / 3); }} />;
  const [back, ink] = toneOf(book.title);
  return <span className="bk-drawn" style={{ background: back, color: ink, "--fs": clamp(1.5 - book.title.length / 80, .78, 1.35) }}><strong>{book.title}</strong><span>{book.author}</span></span>;
}

function StandingBook({ book, front, onPick }) {
  const [ratio, setRatio] = useState(2 / 3), url = book.cover_image_url;
  return <li style={{ "--ratio": ratio }}>
    <button type="button" className="bk-turn" onClick={onPick} aria-label={`${book.title} by ${book.author}`} aria-current={front || undefined}>
      <span className="bk-body">
        <span className="bk-spine" style={{ background: toneOf(book.title)[0] }}>{url && <i style={{ backgroundImage: `url(${JSON.stringify(url)})` }} />}</span>
        <span className="bk-pages" />
        <span className="bk-front"><Cover key={url || "none"} book={book} onShape={setRatio} /><i /></span>
      </span>
    </button>
    <span className="bk-foot" aria-hidden="true" />
  </li>;
}

const Stars = ({ value }) => <span className="bk-stars" role="img" aria-label={`${value} out of 5`}><span aria-hidden="true">★★★★★</span><span aria-hidden="true" style={{ width: `${clamp(value, 0, 5) * 20}%` }}>★★★★★</span></span>;

export function BookRow({ books }) {
  const n = books.length, ring = n >= 5; // enough books to go round without a gap
  const [index, setIndex] = useState(0), book = books[Math.min(index, n - 1)];
  const host = useRef(null), at = useRef(0), goal = useRef(0), speed = useRef(0), raf = useRef(0), held = useRef(false), kept = useRef(null), dragged = useRef(false);

  // Puts every book in its place for the current position, which can lie between two of them.
  const lay = useCallback(() => {
    const row = host.current, H = row?.querySelector("ul")?.clientHeight; if (!H) return;
    [...row.querySelectorAll("li")].forEach((li, i) => {
      let off = i - at.current; if (ring) off = wrap(off + n / 2, n) - n / 2;
      const far = Math.abs(off), side = Math.sign(off), near = Math.min(far, 1), reach = ring ? Math.min(n / 2, 4.5) : 4.5;
      li.style.transform = `translateX(${(side * H * (near * .67 + Math.max(0, far - 1) * .51)).toFixed(2)}px) scale(${(1 - near * .2).toFixed(4)})`;
      li.style.zIndex = 100 - Math.round(far * 10); li.style.opacity = clamp((reach - far) * 2.5, 0, 1).toFixed(3); li.style.visibility = far >= reach ? "hidden" : "";
      li.firstChild.style.setProperty("--turn", `${(-side * near * 33).toFixed(2)}deg`); li.toggleAttribute("data-front", far < .5);
    });
    setIndex(ring ? wrap(Math.round(at.current), n) : clamp(Math.round(at.current), 0, n - 1));
  }, [n, ring]);
  const run = useCallback(() => {
    if (raf.current) return; let last = 0;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { if (!held.current) at.current = goal.current; lay(); return; }
    const step = (now) => {
      raf.current = 0; const dt = Math.min(last ? (now - last) / 1000 : 1 / 60, .032); last = now;
      if (!held.current) { for (let k = 0; k < 2; k++) { speed.current += ((goal.current - at.current) * 130 - speed.current * 20) * dt / 2; at.current += speed.current * dt / 2; } }
      const done = !held.current && Math.abs(goal.current - at.current) < .0008 && Math.abs(speed.current) < .004; if (done) { at.current = goal.current; speed.current = 0; }
      lay(); if (!done && !held.current) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [lay]);
  const aim = useCallback((to) => { goal.current = ring ? to : clamp(to, 0, n - 1); run(); }, [n, ring, run]);
  const go = useCallback((by) => aim(Math.round(goal.current) + by), [aim]);
  const pick = (i) => { if (dragged.current) return; let off = i - goal.current; if (ring) off = wrap(off + n / 2, n) - n / 2; aim(Math.round(goal.current + off)); };

  // After an edit in the admin the list can change under the reader: stay on the same book.
  useEffect(() => {
    const same = books.findIndex((one) => one.id === kept.current), to = same < 0 ? 0 : same;
    cancelAnimationFrame(raf.current); raf.current = 0; at.current = goal.current = to; speed.current = 0; lay();
  }, [books, lay]);
  useEffect(() => { kept.current = book?.id; }, [book]);

  useEffect(() => {
    const row = host.current; let drag = null, wheel = 0;
    const gap = () => row.querySelector("ul").clientHeight * .56, sizes = new ResizeObserver(lay); sizes.observe(row);
    const settle = (flick) => { const from = at.current; aim(Math.round(clamp(from + flick, from - 3, from + 3))); };
    const down = (e) => { if (e.button) return; dragged.current = false; drag = { id: e.pointerId, x: e.clientX, from: at.current, v: 0, px: e.clientX, pt: e.timeStamp }; };
    const move = (e) => {
      if (drag?.id === e.pointerId) {
        const by = e.clientX - drag.x; if (!held.current && Math.abs(by) < 7) return;
        if (!held.current) { held.current = true; dragged.current = true; row.dataset.held = ""; drag.x = e.clientX; drag.from = at.current; row.setPointerCapture?.(e.pointerId); return; }
        const dt = e.timeStamp - drag.pt; if (dt > 0) { drag.v = drag.v * .5 + (e.clientX - drag.px) / dt * .5; drag.px = e.clientX; drag.pt = e.timeStamp; }
        let to = drag.from - by / gap(); if (!ring) { const inside = clamp(to, 0, n - 1); to = inside + (to - inside) * .3; } at.current = to; lay(); return;
      }
      if (e.pointerType === "mouse") { const b = row.getBoundingClientRect(); row.style.setProperty("--px", ((e.clientX - b.left) / b.width * 2 - 1).toFixed(3)); row.style.setProperty("--py", ((e.clientY - b.top) / b.height * 2 - 1).toFixed(3)); }
    };
    const up = (e) => {
      if (drag?.id !== e.pointerId) return; const { v, pt, from } = drag; drag = null; if (!held.current) return; held.current = false; delete row.dataset.held;
      const flick = e.timeStamp - pt > 90 ? 0 : -v * 190 / gap(), moved = at.current - from; speed.current = clamp(-v * 1000 / gap(), -14, 14);
      if (Math.abs(moved + flick) > .16 && Math.abs(moved + flick) < .5) aim(Math.round(from) + Math.sign(moved + flick)); else settle(flick);
      setTimeout(() => { dragged.current = false; }, 0);
    };
    const leave = () => { row.style.setProperty("--px", 0); row.style.setProperty("--py", 0); };
    const roll = (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); e.stopPropagation(); at.current += e.deltaX / gap() * .8; if (!ring) at.current = clamp(at.current, 0, n - 1); goal.current = at.current; lay(); clearTimeout(wheel); wheel = setTimeout(() => settle(0), 110); };
    row.addEventListener("pointerdown", down); row.addEventListener("pointermove", move); row.addEventListener("pointerup", up); row.addEventListener("pointercancel", up); row.addEventListener("pointerleave", leave); row.addEventListener("wheel", roll, { passive: false });
    return () => { held.current = false; clearTimeout(wheel); cancelAnimationFrame(raf.current); raf.current = 0; sizes.disconnect(); row.removeEventListener("pointerdown", down); row.removeEventListener("pointermove", move); row.removeEventListener("pointerup", up); row.removeEventListener("pointercancel", up); row.removeEventListener("pointerleave", leave); row.removeEventListener("wheel", roll); };
  }, [aim, lay, n, ring]);

  const onKey = (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); go(by); } };
  const tags = book.tags?.filter(Boolean).length ? book.tags.filter(Boolean) : [book.category].filter((one) => one && one !== "General");
  return <div className="book-row" onKeyDown={onKey}>
    <div className="bk-stage" ref={host}>
      <AnimatePresence initial={false}>{book.cover_image_url && <motion.span key={book.id + book.cover_image_url} className="bk-glow" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .7 }}><img src={book.cover_image_url} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} /></motion.span>}</AnimatePresence>
      <ul aria-label="Books">{books.map((one, i) => <StandingBook key={one.id} book={one} front={i === index} onPick={() => pick(i)} />)}</ul>
    </div>
    <div className="bk-words" aria-live="polite">
      {n > 1 && <button type="button" className="bk-step" onClick={() => go(-1)} disabled={!ring && index === 0} aria-label="Previous book"><ChevronLeft size={20} aria-hidden="true" /></button>}
      <motion.div className="bk-text" key={book.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25 }}>
        {(STATES[book.status] || book.latest) && <p className="bk-state">{STATES[book.status] || "The last one I read"}</p>}
        <h2 className={book.title.length > 60 ? "is-long" : undefined}>{book.title}</h2>
        <p className="bk-by">{book.author}{book.rating > 0 && <Stars value={book.rating} />}</p>
        {book.review && <p className="bk-note">{book.review}</p>}
        {!!tags.length && <p className="bk-tags">{tags.join(" · ")}</p>}
      </motion.div>
      {n > 1 && <button type="button" className="bk-step" onClick={() => go(1)} disabled={!ring && index === n - 1} aria-label="Next book"><ChevronRight size={20} aria-hidden="true" /></button>}
      {n > 1 && <p className="bk-count">{index + 1} of {n}</p>}
    </div>
  </div>;
}
