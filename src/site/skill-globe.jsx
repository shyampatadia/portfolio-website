import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SkillLogo } from "./logos";
import { toRgb } from "./contour-field";
import { DUR, EASE, useLenis } from "./interactions";

// The skills world. A small ocean globe where each kind of work is a topographic island (a
// coastline, contour rings rising inland, faint depth rings offshore). Nothing here is tied
// to scrolling: drag the globe to spin it (it keeps a little momentum), click an island or
// its row in the list to fly there, and its tools appear on it as logo pins. Hovering a tool
// in the list lights up its pin. "Whole world" or Escape zooms back out, and the globe turns
// slowly by itself when left alone. Canvas for the globe, DOM for names and pins (crisp text,
// real logos), moved together every frame.
//
// Trails: `trails` maps a tool (by `keyOf`) to the projects, studies, and roles that used it.
// Those tools carry an ember dot, on their chip and their pin; picking one lists where it was
// used, and `onGo(place)` follows the trail. `focus` ({ tool }) arrives from the other end: it
// opens that tool's island and picks it.

const RAD = Math.PI / 180;
const toVec = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const toLatLon = ([x, y, z]) => [Math.asin(Math.max(-1, Math.min(1, z))) / RAD, Math.atan2(y, x) / RAD];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function slerp(a, b, t) {
  const w = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  if (w < 1e-4) return a;
  const s = Math.sin(w);
  return a.map((v, i) => (Math.sin((1 - t) * w) * v + Math.sin(t * w) * b[i]) / s);
}
// The point `dist` degrees from (lat, lon) along compass `bearing` (radians).
function destination(lat, lon, bearing, dist) {
  const p1 = lat * RAD, l1 = lon * RAD, d = dist * RAD;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(bearing));
  const l2 = l1 + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [p2 / RAD, l2 / RAD];
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const clampLat = (v) => Math.max(-70, Math.min(70, v));
const easeInOut = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// Where the six islands sit (in skill-area order), far enough apart that none overlap.
const SPOTS = [[22, -25], [30, 38], [-12, 92], [-28, 12], [18, 150], [-20, -95]];

function buildIslands(areas) {
  return areas.map((area, a) => {
    const [lat, lon] = SPOTS[a];
    const n = area.skills.length;
    const r = 10.5 + n * .78;
    const ph = [a * 1.7, a * 2.9 + 1, a * .7 + 2];
    const shape = (t) => 1 + .15 * Math.sin(3 * t + ph[0]) + .08 * Math.sin(5 * t + ph[1]) + .045 * Math.sin(8 * t + ph[2]);
    const ring = (k) => Array.from({ length: 97 }, (_, i) => { const t = (i / 96) * Math.PI * 2; return destination(lat, lon, t, r * k * shape(t)); });
    // Pins spread over the island on a sunflower spiral, so they never bunch up.
    const tools = area.skills.map((skill, i) => ({ skill, at: destination(lat, lon, i * 2.39996 + a * .9, r * .6 * Math.sqrt((i + .5) / n)) }));
    return { ...area, lat, lon, r, shore: ring(1), rings: [ring(.74), ring(.5), ring(.27)], offshore: [ring(1.2), ring(1.42)], label: destination(lat, lon, 0, r * shape(0) + 2.5), tools };
  });
}

export function SkillGlobe({ areas, trails = {}, keyOf = (label) => label, focus, onGo }) {
  const islands = useMemo(() => buildIslands(areas), [areas]);
  const [selected, setSelected] = useState(null);
  const [hot, setHot] = useState(null);
  const [picked, setPicked] = useState(null);
  const trailOf = (skill) => trails[keyOf(skill)];
  const trailOfRef = useRef(trailOf);
  trailOfRef.current = trailOf;
  const pickTool = (skill) => setPicked((current) => current === skill ? null : skill);
  const [touched, setTouched] = useState(false);
  const stageRef = useRef(null);
  const panelRef = useRef(null);
  const canvasRef = useRef(null);
  const labelEls = useRef([]);
  const toolEls = useRef([]);
  const engine = useRef(null);
  const selectedRef = useRef(null);
  const lenis = useLenis();

  useEffect(() => {
    const stage = stageRef.current, canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = 0, visible = true, dirty = true, hover = -1, tween = null, colors = {};
    let idleSince = performance.now();
    const cam = { lat: 12, lon: 15, R: 300 };
    const vel = { lon: 0, lat: 0 };
    const drag = { on: false, id: null, x: 0, y: 0, moved: 0, t: 0 };

    const worldR = () => Math.min(w, h) * .42;
    // Narrow stages zoom in closer so the pins have room.
    const islandR = (isl) => (Math.min(w, h) * (w < 600 ? .42 : .33)) / Math.sin(isl.r * 1.2 * RAD);
    const readColors = () => {
      const css = getComputedStyle(document.documentElement);
      const c = (name, alpha) => { const { r, g, b, a } = toRgb(css.getPropertyValue(name).trim()); return `rgba(${r},${g},${b},${alpha ?? a})`; };
      colors = { ocean: c("--paper-2"), deep: c("--sunk"), grid: c("--contour"), rim: c("--line-strong"), land: c("--data-base", .3), landLit: c("--data-base", .42), peak: c("--data-base", .5), shore: c("--ink", .45), ring: c("--ink", .16), off: c("--ink", .08) };
    };
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = stage.clientWidth; h = stage.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!tween) cam.R = selectedRef.current == null ? worldR() : islandR(islands[selectedRef.current]);
    };

    // Orthographic projection for the current camera; the far side folds onto the rim.
    const projector = () => {
      const s0 = Math.sin(cam.lat * RAD), c0 = Math.cos(cam.lat * RAD), cx = w / 2, cy = h / 2, R = cam.R;
      return ([lat, lon]) => {
        const p = lat * RAD, dl = (lon - cam.lon) * RAD, cp = Math.cos(p);
        let x = cp * Math.sin(dl), y = c0 * Math.sin(p) - s0 * cp * Math.cos(dl);
        const depth = s0 * Math.sin(p) + c0 * cp * Math.cos(dl);
        if (depth < 0) { const len = Math.hypot(x, y) || 1; x /= len; y /= len; }
        return [cx + R * x, cy - R * y, depth];
      };
    };
    // The island under a point on the stage, or -1.
    const pick = (px, py) => {
      const project = projector();
      let best = -1, bestD = Infinity;
      islands.forEach((isl, a) => {
        const [x, y, d] = project([isl.lat, isl.lon]);
        if (d < .15) return;
        const dist = Math.hypot(px - x, py - y);
        if (dist < cam.R * Math.sin(isl.r * RAD) * 1.1 && dist < bestD) { best = a; bestD = dist; }
      });
      return best;
    };

    const flyTo = (i) => {
      const isl = i == null ? null : islands[i];
      const to = isl ? { lat: isl.lat + isl.r * .14, lon: isl.lon, R: islandR(isl) } : { lat: 12, lon: cam.lon, R: worldR() };
      const from = { lat: cam.lat, lon: cam.lon, R: cam.R };
      const arc = Math.acos(Math.max(-1, Math.min(1, dot(toVec(from.lat, from.lon), toVec(to.lat, to.lon))))) / RAD;
      vel.lon = vel.lat = 0;
      idleSince = performance.now();
      // Island to island: lift off a little mid-flight, like a camera changing shots.
      tween = { from, to, t0: performance.now(), dur: still ? 0 : 800 + arc * 6, hop: !!isl && from.R > worldR() * 1.3 && arc > 10 };
      kick();
    };

    function step(now) {
      const dt = Math.min(64, now - (last || now)) / 1000;
      last = now;
      if (tween) {
        const t = tween.dur ? clamp01((now - tween.t0) / tween.dur) : 1;
        const e = easeInOut(t);
        [cam.lat, cam.lon] = toLatLon(slerp(toVec(tween.from.lat, tween.from.lon), toVec(tween.to.lat, tween.to.lon), e));
        cam.R = tween.from.R * Math.pow(tween.to.R / tween.from.R, e) * (tween.hop ? 1 - .35 * Math.sin(Math.PI * e) : 1);
        if (t >= 1) tween = null;
        return true;
      }
      if (drag.on) return true;
      if (Math.abs(vel.lon) > .05 || Math.abs(vel.lat) > .05) {
        cam.lon += vel.lon * dt; cam.lat = clampLat(cam.lat + vel.lat * dt);
        const decay = Math.pow(.03, dt);
        vel.lon *= decay; vel.lat *= decay;
        return true;
      }
      if (selectedRef.current == null && !still && now - idleSince > 1800) { cam.lon += 4 * dt; return true; }
      return false;
    }

    function draw() {
      const project = projector();
      const R = cam.R, cx = w / 2, cy = h / 2;
      const path = (pts) => { pts.forEach((pt, i) => { const [x, y] = project(pt); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
      const sel = selectedRef.current == null ? null : islands[selectedRef.current];
      const centre = toVec(cam.lat, cam.lon);

      ctx.clearRect(0, 0, w, h);
      const sea = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .05, cx, cy, R);
      sea.addColorStop(0, colors.ocean); sea.addColorStop(1, colors.deep);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = sea; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.beginPath();
      const line = (pts) => { let pen = false; for (const pt of pts) { const [x, y, d] = project(pt); if (d <= 0) { pen = false; continue; } if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } } };
      for (let lon = -180; lon < 180; lon += 20) line(Array.from({ length: 46 }, (_, i) => [-90 + i * 4, lon]));
      for (let lat = -60; lat <= 60; lat += 20) line(Array.from({ length: 91 }, (_, i) => [lat, -180 + i * 4]));
      ctx.strokeStyle = colors.grid; ctx.lineWidth = 1; ctx.stroke();
      islands.forEach((isl, a) => {
        if (dot(toVec(isl.lat, isl.lon), centre) < Math.cos((90 + isl.r * 1.5) * RAD)) return;
        const lit = a === hover;
        ctx.globalAlpha = sel && sel !== isl && !lit ? .45 : 1;
        ctx.lineWidth = 1;
        for (const off of isl.offshore) { ctx.beginPath(); path(off); ctx.strokeStyle = colors.off; ctx.stroke(); }
        ctx.beginPath(); path(isl.shore); ctx.fillStyle = lit ? colors.landLit : colors.land; ctx.fill();
        ctx.lineWidth = lit ? 2.2 : 1.4; ctx.strokeStyle = colors.shore; ctx.stroke();
        ctx.lineWidth = 1;
        isl.rings.forEach((rg, k) => { ctx.beginPath(); path(rg); if (k === 2) { ctx.fillStyle = colors.peak; ctx.fill(); } ctx.strokeStyle = colors.ring; ctx.stroke(); });
        ctx.globalAlpha = 1;
      });
      ctx.restore();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = colors.rim; ctx.lineWidth = 1.2; ctx.stroke();

      // Names and pins. Pins only show on the chosen island, once the camera is close.
      const near = clamp01((R / worldR() - 1.3) / .4);
      let k = 0;
      islands.forEach((isl, a) => {
        const [lx, ly, ld] = project(isl.label);
        const label = labelEls.current[a];
        if (label) {
          const big = sel === isl ? 1 + .3 * near : 1;
          label.style.transform = `translate3d(${lx}px, ${ly}px, 0) scale(${big}) translate(-50%, -100%)`;
          label.style.opacity = String(clamp01((ld - .05) / .25) * (sel && sel !== isl && a !== hover ? .35 : 1));
        }
        for (const t of isl.tools) {
          const el = toolEls.current[k++];
          if (!el) continue;
          const [x, y, d] = project(t.at);
          const v = sel === isl ? clamp01((d - .08) / .25) * near : 0;
          el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
          el.style.opacity = String(v);
          el.style.pointerEvents = v > .5 ? "auto" : "none";
        }
      });
    }

    const loop = (now) => {
      raf = 0;
      if (!visible || document.hidden) { last = 0; return; }
      const moving = step(now);
      if (moving || dirty) { draw(); dirty = false; }
      if (moving || (selectedRef.current == null && !still)) raf = requestAnimationFrame(loop);
      else last = 0;
    };
    const kick = () => { dirty = true; if (!raf && visible) raf = requestAnimationFrame(loop); };

    const local = (event) => { const box = stage.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
    const onDown = (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      Object.assign(drag, { on: true, id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0, t: performance.now() });
      vel.lon = vel.lat = 0; tween = null;
      stage.setPointerCapture(event.pointerId);
      stage.dataset.dragging = "";
      setTouched(true);
      kick();
    };
    const onMove = (event) => {
      if (drag.on && event.pointerId === drag.id) {
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        drag.x = event.clientX; drag.y = event.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
        const k = 57.3 / cam.R; // degrees per pixel, so the ground under the cursor follows it
        cam.lon -= dx * k; cam.lat = clampLat(cam.lat + dy * k);
        const now = performance.now(), secs = Math.max(8, now - drag.t) / 1000;
        drag.t = now;
        if (!still) { vel.lon = vel.lon * .3 + (-dx * k / secs) * .7; vel.lat = vel.lat * .3 + (dy * k / secs) * .7; }
        kick();
        return;
      }
      if (event.pointerType !== "mouse") return;
      const [x, y] = local(event);
      const a = pick(x, y);
      if (a !== hover) { hover = a; stage.style.cursor = a >= 0 ? "pointer" : ""; kick(); }
    };
    const onUp = (event) => {
      if (!drag.on || event.pointerId !== drag.id) return;
      drag.on = false;
      delete stage.dataset.dragging;
      idleSince = performance.now();
      if (performance.now() - drag.t > 80) vel.lon = vel.lat = 0; // held still before letting go
      if (event.type === "pointerup" && drag.moved < 6) {
        // A click on a pin with a trail picks that tool (the stage holds the pointer, so the
        // pin is found by position); anywhere else picks the island under it.
        const pin = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-tool]");
        if (pin && trailOfRef.current(pin.dataset.tool)) setPicked((current) => current === pin.dataset.tool ? null : pin.dataset.tool);
        else {
          const [x, y] = local(event);
          const a = pick(x, y);
          if (a >= 0) setSelected(a);
        }
      }
      kick();
    };
    const onLeave = () => { if (hover !== -1) { hover = -1; stage.style.cursor = ""; kick(); } };
    const onKey = (event) => { if (event.key === "Escape" && selectedRef.current != null && visible) setSelected(null); };

    readColors(); resize(); cam.R = worldR(); kick();
    engine.current = { flyTo };
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);
    stage.addEventListener("pointerleave", onLeave);
    addEventListener("keydown", onKey);
    const sizeObserver = new ResizeObserver(() => { resize(); kick(); });
    sizeObserver.observe(stage);
    const themeObserver = new MutationObserver(() => { readColors(); kick(); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const viewObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) kick(); });
    viewObserver.observe(stage);
    const onVisibility = () => { if (!document.hidden) kick(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      engine.current = null;
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("pointerleave", onLeave);
      removeEventListener("keydown", onKey);
      sizeObserver.disconnect(); themeObserver.disconnect(); viewObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [islands]);

  useEffect(() => {
    selectedRef.current = selected;
    engine.current?.flyTo(selected);
    // A picked tool belongs to its island; leaving the island drops it.
    setPicked((current) => current && selected != null && islands[selected].skills.includes(current) ? current : null);
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  // A trail card that opens below the fold is nudged into view (past the floating tab bar on
  // narrow screens), once the island's list has finished opening.
  useEffect(() => {
    if (!picked) return;
    const timer = setTimeout(() => {
      const card = panelRef.current?.querySelector(".isle-trail");
      if (!card) return;
      const over = card.getBoundingClientRect().bottom - (window.innerHeight - (window.innerWidth < 1024 ? 104 : 24));
      if (over <= 0) return;
      if (lenis) lenis.scrollTo(window.scrollY + over, { duration: .8 }); else window.scrollBy({ top: over, behavior: "smooth" });
    }, 420);
    return () => clearTimeout(timer);
  }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arriving from a project or role: open the tool's island and pick it.
  useEffect(() => {
    if (!focus?.tool) return;
    const a = islands.findIndex((isl) => isl.skills.some((skill) => keyOf(skill) === keyOf(focus.tool)));
    if (a < 0) return;
    const skill = islands[a].skills.find((s) => keyOf(s) === keyOf(focus.tool));
    setSelected(a);
    setPicked(skill);
    setTouched(true);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  // From the list: pick an island, and on narrow screens bring the globe back into view.
  const choose = (a) => {
    setSelected((current) => current === a ? null : a);
    setTouched(true);
    const stage = stageRef.current;
    if (stage && window.innerWidth <= 900 && stage.getBoundingClientRect().top < 0) {
      if (lenis) lenis.scrollTo(stage, { offset: -80, duration: 1 }); else stage.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const total = areas.reduce((sum, area) => sum + area.skills.length, 0);
  let k = 0;
  return <section className="isle" aria-label="Skills, as islands on a small world">
    <div className="isle-panel" ref={panelRef}>
      <header>
        <p className="isle-count">{islands.length} islands · {total} tools</p>
        <p className="isle-hint">Drag the globe to spin it, or pick an island to sail there.</p>
      </header>
      <ol className="isle-list">
        {islands.map((isl, a) => {
          const open = selected === a;
          return <li key={isl.title} data-open={open || undefined}>
            <button type="button" className="isle-row" aria-expanded={open} onClick={() => choose(a)}>
              <span className="isle-num">{String(a + 1).padStart(2, "0")}</span>
              <span className="isle-name">{isl.title}</span>
              <span className="isle-tally">{isl.skills.length}</span>
            </button>
            <AnimatePresence initial={false}>
              {open && <motion.div className="isle-tools" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DUR.base, ease: EASE }}>
                <ul>{isl.skills.map((skill) => <li key={skill} data-trail={trailOf(skill) ? "" : undefined} onPointerEnter={() => setHot(skill)} onPointerLeave={() => setHot(null)}>
                  {trailOf(skill)
                    ? <button type="button" aria-pressed={picked === skill} onClick={() => pickTool(skill)}><SkillLogo label={skill} />{skill}</button>
                    : <><SkillLogo label={skill} />{skill}</>}
                </li>)}</ul>
                {isl.skills.some(trailOf) && <p className="isle-legend"><span className="trail-dot" aria-hidden="true" />Used in work on this site. Pick one to see where.</p>}
                <AnimatePresence initial={false} mode="wait">
                  {picked && isl.skills.includes(picked) && <motion.div key={picked} className="isle-trail" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: DUR.fast, ease: EASE }}>
                    <p className="isle-trail-head">Where I used {picked}</p>
                    <ul>{trailOf(picked).map((place) => <li key={`${place.kind}-${place.label}`}>
                      <button type="button" onClick={() => onGo?.(place)}><span className="isle-trail-kind">{place.kind}</span><span className="isle-trail-name">{place.label}</span><ArrowRight size={14} aria-hidden="true" /></button>
                    </li>)}</ul>
                  </motion.div>}
                </AnimatePresence>
              </motion.div>}
            </AnimatePresence>
          </li>;
        })}
      </ol>
    </div>

    <div className="isle-stage" ref={stageRef}>
      <canvas ref={canvasRef} aria-hidden="true" />
      <div className="isle-layer" aria-hidden="true">
        {islands.map((isl, a) => <div key={isl.title} className="isle-label" ref={(el) => { labelEls.current[a] = el; }}><span>{String(a + 1).padStart(2, "0")}</span><strong>{isl.title}</strong></div>)}
        {islands.flatMap((isl) => isl.tools.map((t) => {
          const i = k++;
          return <div key={t.skill} className="isle-tool" data-tool={t.skill} data-trail={trailOf(t.skill) ? "" : undefined} data-hot={hot === t.skill || picked === t.skill || undefined} ref={(el) => { toolEls.current[i] = el; }}><SkillLogo label={t.skill} /><span className="isle-tool-name">{t.skill}</span></div>;
        }))}
      </div>
      <AnimatePresence>
        {selected != null && <motion.button key="back" type="button" className="isle-back" onClick={() => setSelected(null)} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: DUR.fast, ease: EASE }}>
          <ArrowLeft size={15} aria-hidden="true" />Whole world
        </motion.button>}
      </AnimatePresence>
      <AnimatePresence>
        {!touched && <motion.p key="cue" className="isle-cue" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: .6 } }} exit={{ opacity: 0 }}>Drag to spin, click an island</motion.p>}
      </AnimatePresence>
    </div>
  </section>;
}
