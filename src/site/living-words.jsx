// About: a few sentences in large type, where some words act out what they mean. One acts by itself
// every few seconds; pointing at one, tapping it or focusing it makes it act at once.
//   computer-use agents  a cursor comes by itself, selects the word and lifts it
//   validate  the word is put through a test: pressed, pulled, leaned on, and it springs back
//   infinity  the letters walk round a figure of eight and come home
// Pressing empty space drops marbles, which bounce off the words. The text itself never becomes unreadable, and with reduced
// motion nothing moves. `text` uses [word] for a word that acts and {key} for a piece from `parts`.
import { Fragment, useEffect, useRef } from "react";
import { toRgb } from "./contour-field";

const ORDER = ["validate", "computer-use agents", "infinity"], LASTS = { validate: 2600, "computer-use agents": 3600, infinity: 4200 };
const rand = (a, b) => a + Math.random() * (b - a);

const letters = (word) => [...word].map((ch, i) => <span key={i} className="lw-ch">{ch === " " ? "\u00a0" : ch}</span>);
// Words stay whole when a line breaks, and are what marbles bounce off.
const plain = (text) => text.split(/(\s+)/).map((bit, i) => (/^\s*$/.test(bit) ? (bit ? " " : null) : <span key={i} className="lw-word"><span className="lw-say">{bit}</span><span aria-hidden="true">{letters(bit)}</span></span>));

export function LivingWords({ text, parts, ground, children }) {
  const host = useRef(null);
  useEffect(() => {
    const root = host.current, still = matchMedia("(prefers-reduced-motion: reduce)").matches; if (still) return undefined;
    const canvas = document.createElement("canvas"), hand = document.createElement("span"); root.prepend(canvas);
    hand.className = "lw-hand"; hand.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 3l14 8.2-6.3 1.5L9.4 19z"/></svg><i>agent</i>'; root.append(hand);
    const c = canvas.getContext("2d"), acts = [...root.querySelectorAll("[data-act]")];
    let W = 1, H = 1, r = 5, tint = {}, blocks = [], marbles = [], raf = 0, last = 0, spare = 0, next = 0, turn = 0, seen = true, pour = null, gone = false;
    const busy = new Set(), later = new Set(), wait = (fn, ms) => { const id = setTimeout(() => { later.delete(id); if (!gone) fn(); }, ms); later.add(id); };
    const box = (el) => { const a = root.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height }; };

    const measure = () => {
      if (gone || !root.isConnected || !root.clientWidth) return; W = root.clientWidth; H = root.clientHeight; const dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const size = parseFloat(getComputedStyle(root.querySelector(".lw-text")).fontSize); r = Math.max(3, size * .105);
      blocks = [...root.querySelectorAll(".lw-word, .lw-solid")].map((el) => { const b = box(el); return { el, x: b.x + b.w / 2, y: b.y + b.h * .52, a: b.w / 2 + r, b: (el.matches(".landing-photo, .landing-book") ? b.h / 2 : size * .33) + r, hit: 0 }; });
      const css = getComputedStyle(root), get = (t) => css.getPropertyValue(t).trim(), mix = (a, b, k) => `rgb(${["r", "g", "b"].map((q) => Math.round(a[q] + (b[q] - a[q]) * k)).join()})`, white = { r: 255, g: 255, b: 250 }, dark = { r: 8, g: 26, b: 20 };
      tint = { ink: get("--ink"), ember: get("--ember") };
      tint.balls = ["--shelf", "--ember", "--data-base", "--line-strong"].map((t) => { const n = Math.ceil((r + 1) * 2 * dpr), s = document.createElement("canvas"); s.width = s.height = n; const g = s.getContext("2d"), m = r + 1, base = toRgb(get(t)); g.scale(n / m / 2, n / m / 2); const l = g.createRadialGradient(m - r * .35, m - r * .4, r * .05, m, m, r); l.addColorStop(0, mix(base, white, .62)); l.addColorStop(.32, mix(base, white, .12)); l.addColorStop(.78, mix(base, dark, .06)); l.addColorStop(1, mix(base, dark, .3)); g.fillStyle = l; g.beginPath(); g.arc(m, m, r - .3, 0, 7); g.fill(); return s; });
    };
    const drop = (x, y) => { if (marbles.length < 160) marbles.push({ x: x + rand(-r, r), y, vx: rand(-40, 40), vy: 0, kind: Math.floor(rand(0, 4)), age: 0 }); wake(); };
    const step = (dt) => {
      const g = Math.max(900, H * 1.5), most = r * 34;
      for (const m of marbles) {
        m.age += dt; m.vy = Math.min(r * 130, m.vy + g * dt); m.vx = Math.max(-most, Math.min(most, m.vx * .995)); m.x += m.vx * dt; m.y += m.vy * dt;
        for (const w of blocks) { // a rounded box, bulging a little so nothing rests on top
          const x = m.x - w.x, y = m.y - w.y; if (Math.abs(x) > w.a || Math.abs(y) > w.b) continue; const u = Math.abs(x) / w.a, v = Math.abs(y) / w.b, f = u ** 4 + v ** 4 - 1; if (f >= 0) continue;
          let nx = 4 * u ** 3 / w.a * Math.sign(x), ny = 4 * v ** 3 / w.b * Math.sign(y); const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len; const deep = Math.min(4, -f / len); m.x += nx * deep; m.y += ny * deep;
          const s = m.vx * nx + m.vy * ny; if (s < 0) { m.vx -= 1.42 * s * nx; m.vy -= 1.42 * s * ny; if (s < -90) { m.vx += rand(-r * 22, r * 22); if (performance.now() - w.hit > 160) { w.hit = performance.now(); w.el.animate([{ translate: "0 0" }, { translate: `0 ${Math.min(5, -s / 110)}px`, color: tint.ember, offset: .25 }, { translate: "0 0" }], { duration: 420, easing: "ease-out" }); } } }
          m.vx += (m.vx < 0 ? -1 : 1) * r * 14 * dt;
        }
      }
      marbles = marbles.filter((m) => m.y < H + r * 2 && m.x > -r * 2 && m.x < W + r * 2 && m.age < 12);
    };
    const loop = (now) => {
      raf = 0; if (!seen || document.hidden) { last = 0; return; }
      const dt = Math.min(last ? (now - last) / 1000 : 1 / 60, .04); last = now; spare += dt;
      if (pour) { pour.wait -= dt; if (pour.wait <= 0) { drop(pour.x, pour.y); pour.wait = .05; } }
      while (spare > 1 / 120) { step(1 / 120); spare -= 1 / 120; }
      const dpr = canvas.width / W, s = (r + 1) * 2; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      for (const m of marbles) { c.globalAlpha = Math.min(1, (12 - m.age) * 2); c.drawImage(tint.balls[m.kind], m.x - r - 1, m.y - r - 1, s, s); }
      c.globalAlpha = 1; if (marbles.length || pour) raf = requestAnimationFrame(loop); else { last = 0; spare = 0; }
    };
    const wake = () => { if (!raf && !gone) raf = requestAnimationFrame(loop); };

    const act = {
      "computer-use agents"(el) {
        const b = box(el), from = { x: Math.min(W - 40, b.x + b.w + W * .2), y: Math.min(H - 40, b.y + H * .32) }, at = (x, y, more) => ({ transform: `translate(${x}px, ${y}px)`, ...more }), end = b.x + b.w - 2, mid = b.y + b.h * .62, up = b.h * .16;
        hand.animate([at(from.x, from.y, { opacity: 0 }), at(from.x - 30, from.y - 14, { opacity: 1, offset: .08 }), at(b.x + 1, mid, { opacity: 1, offset: .3, easing: "ease-in-out" }), at(b.x + 1, mid, { opacity: 1, offset: .34, easing: "ease-in-out" }), at(end, mid, { opacity: 1, offset: .5 }), at(end, mid, { opacity: 1, offset: .56, easing: "ease-in-out" }), at(end + 4, mid - up, { opacity: 1, offset: .68 }), at(end + 4, mid - up, { opacity: 1, offset: .76, easing: "ease-in-out" }), at(end, mid, { opacity: 1, offset: .86 }), at(end + 70, mid + 60, { opacity: 0 })], { duration: LASTS["computer-use agents"], easing: "ease-in-out" });
        el.querySelector(".lw-pick").animate([{ clipPath: "inset(0 100% 0 0)", opacity: 1 }, { clipPath: "inset(0 100% 0 0)", opacity: 1, offset: .34, easing: "ease-in-out" }, { clipPath: "inset(0 0 0 0)", opacity: 1, offset: .5 }, { clipPath: "inset(0 0 0 0)", opacity: 1, offset: .9 }, { clipPath: "inset(0 0 0 0)", opacity: 0 }], { duration: LASTS["computer-use agents"] });
        el.animate([{ transform: "none" }, { transform: "none", offset: .56, easing: "ease-in-out" }, { transform: `translate(4px, ${-up}px) rotate(-2.5deg)`, offset: .68 }, { transform: `translate(4px, ${-up}px) rotate(-2.5deg)`, offset: .76, easing: "ease-in-out" }, { transform: "none", offset: .86 }, { transform: "none" }], { duration: LASTS["computer-use agents"] });
      },
      validate(el) {
        [...el.querySelectorAll(".lw-ch")].forEach((ch, i, all) => { ch.style.transformOrigin = "50% 78%"; const side = (i - (all.length - 1) / 2) * .05;
          ch.animate([{ transform: "none", color: tint.ink }, { transform: "scale(1.06, .58)", color: tint.ember, offset: .14 }, { transform: "scale(1.06, .58)", offset: .24 }, { transform: `translateX(${side}em) scale(.94, 1.3)`, offset: .38 }, { transform: `translateX(${side}em) scale(.94, 1.3)`, offset: .46 }, { transform: "skewX(-20deg)", offset: .6 }, { transform: "skewX(16deg)", offset: .74 }, { transform: "skewX(-5deg)", color: tint.ember, offset: .86 }, { transform: "none", color: tint.ink }], { duration: LASTS.validate - 200, delay: i * 40, easing: "ease-in-out" }); });
      },
      infinity(el) {
        const all = [...el.querySelectorAll(".lw-ch")], b = box(el), mid = b.x + b.w / 2, wide = b.w * .44, tall = b.h * .27, line = (t) => { const d = 1 + Math.sin(t) ** 2; return [wide * Math.cos(t) / d, tall * 2.6 * Math.sin(t) * Math.cos(t) / d]; };
        all.forEach((ch) => {
          const q = box(ch), home = q.x + q.w / 2 - mid, share = Math.max(-1, Math.min(1, home / wide)); let t0 = Math.PI / 2; for (let t = 0; t <= Math.PI; t += .01) if (Math.abs(line(t)[0] - share * wide) < Math.abs(line(t0)[0] - share * wide)) t0 = t;
          const frames = []; for (let i = 0; i <= 60; i++) { const k = i / 60, e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, [px, py] = line(t0 + e * Math.PI * 4), near = Math.min(1, k * 9, (1 - k) * 9); frames.push({ transform: `translate(${((px - home) * near).toFixed(1)}px, ${(py * near).toFixed(1)}px)`, color: k > .04 && k < .96 ? tint.ember : tint.ink }); }
          ch.animate(frames, { duration: LASTS.infinity });
        });
      },
    };
    const go = (name) => { const el = acts.find((a) => a.dataset.act === name); if (!el || busy.has(name)) return; busy.add(name); el.dataset.on = ""; act[name](el); wait(() => { busy.delete(name); delete el.dataset.on; }, LASTS[name]); plan(LASTS[name] + 1500); };
    // left alone, the words take turns
    const plan = (ms) => { clearTimeout(next); next = setTimeout(() => { if (gone) return; if (seen && !document.hidden && !pour) go(ORDER[turn++ % ORDER.length]); else plan(1500); }, ms); };

    const over = (e) => { const el = e.target.closest?.("[data-act]"); if (el && (e.type !== "pointerover" || (e.pointerType === "mouse" && !el.contains(e.relatedTarget)))) go(el.dataset.act); };
    const spot = (e) => { const a = root.getBoundingClientRect(); return { x: e.clientX - a.left, y: e.clientY - a.top }; };
    const down = (e) => { if (e.button || e.target.closest("a, button, .lw-word, .name-roll")) return; pour = { ...spot(e), wait: 0 }; if (e.pointerType !== "mouse") { const p = pour; for (let i = 0; i < 8; i++) wait(() => drop(p.x, p.y), i * 45); pour = null; } wake(); };
    const move = (e) => { if (pour) Object.assign(pour, spot(e)); }, up = () => { pour = null; };
    measure(); document.fonts?.ready.then(measure); plan(2600); root.dataset.live = "";
    const sizes = new ResizeObserver(measure); sizes.observe(root); sizes.observe(root.querySelector(".lw-text"));
    const themes = new MutationObserver(measure); themes.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const views = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) wake(); }, { threshold: .15 }); views.observe(root);
    const on = { pointerover: over, focusin: over, click: over, pointerdown: down, pointermove: move }; for (const [name, fn] of Object.entries(on)) root.addEventListener(name, fn); for (const name of ["pointerup", "pointercancel", "blur"]) window.addEventListener(name, up);
    return () => { gone = true; cancelAnimationFrame(raf); clearTimeout(next); later.forEach(clearTimeout); sizes.disconnect(); themes.disconnect(); views.disconnect(); for (const [name, fn] of Object.entries(on)) root.removeEventListener(name, fn); for (const name of ["pointerup", "pointercancel", "blur"]) window.removeEventListener(name, up); canvas.remove(); hand.remove(); };
  }, [text]);
  return <div className="living-words" ref={host}>
    <div className="lw-ground" aria-hidden="true">{ground}</div>
    <div className="lw-text">{text.map((para, n) => { const El = n ? "p" : "h1"; return <Fragment key={n}><El {...(n ? {} : { tabIndex: -1, "aria-label": "Hi, I’m Shyam." })}>{para.split(/(\[[^\]]+\][.,?]?|\{\w+\}[.,]?)/).map((bit, i) => {
      const word = bit.match(/^\[([^\]]+)\](.?)$/), part = bit.match(/^\{(\w+)\}(.?)$/);
      if (word) return <span key={i} className="lw-hold"><button type="button" className="lw-act lw-word" data-act={word[1].toLowerCase()} aria-label={word[1]}><span className="lw-pick" aria-hidden="true" />{letters(word[1])}</button>{word[2] && <span className="lw-ch">{word[2]}</span>}</span>;
      if (part) return <span key={i} className="lw-hold">{parts[part[1]]}{part[2] && <span className="lw-ch">{part[2]}</span>}</span>;
      return <Fragment key={i}>{plain(bit)}</Fragment>;
    })}</El>{" "}</Fragment>; })}{children}</div>
  </div>;
}
