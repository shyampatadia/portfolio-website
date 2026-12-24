// Credentials: the certificates hang from a line on clips. They sway when the pointer passes, can be
// pulled and let go, and on phones swing as the row is swiped. Each has a rosette of its own, the
// engraved pattern printed on diplomas and banknotes, with the issuer's logo in its middle. The
// sheets are drawn here, not copies of the originals; the link on each opens the real one.
import { useEffect, useRef } from "react";

const DROP = 58; // from the top of the row to where the clips hold the line

// A rosette is a few waves wrapped round a circle, each turned a little from the last.
const rosette = ([n, m, depth]) => {
  const ring = (mid, swing, waves, turn) => { let d = ""; for (let i = 0; i <= 720; i++) { const t = i / 720 * Math.PI * 2, r = mid + swing * Math.cos(waves * t + turn) + depth * Math.cos(m * waves * t - turn); d += `${i ? "L" : "M"}${(100 + r * Math.cos(t)).toFixed(1)} ${(100 + r * Math.sin(t)).toFixed(1)}`; } return d; };
  const paths = [...Array(8)].map((_, k) => ring(78, 13, n, k * Math.PI / 4));
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path d="${paths.join("")}" fill="none" stroke="#000" stroke-width=".85"/></svg>`)}")`;
};
const seals = [[8, 2, 4], [12, 3, 3], [10, 2, 5]].map(rosette);

// The braided edge: two waves on every side, meeting in the corners.
const edge = (() => {
  const W = 340, H = 480, pad = 13, a = 3.2, side = (len, count, at) => [0, Math.PI].map((turn) => { let d = ""; const steps = count * 12; for (let i = 0; i <= steps; i++) { const s = i / steps, [x, y] = at(pad + s * (len - pad * 2), a * Math.sin(s * count * Math.PI * 2 + turn)); d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; } return d; }).join("");
  return side(W, 22, (u, v) => [u, pad + v]) + side(W, 22, (u, v) => [u, H - pad + v]) + side(H, 32, (u, v) => [pad + v, u]) + side(H, 32, (u, v) => [W - pad + v, u]);
})();

export function PaperLine({ items, logo, link }) {
  const host = useRef(null);
  useEffect(() => {
    const row = host.current, track = row.querySelector(".pl-track"), cord = row.querySelector(".pl-cord path"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // turn: sideways swing, lean: towards the reader, x and y: how far the clip is pulled
    const sheets = [...row.querySelectorAll(".pl-sheet")].map((el) => ({ el, seal: el.querySelector(".pl-seal"), turn: 0, vt: 0, lean: 0, vl: 0, x: 0, y: 0, vx: 0, vy: 0, cx: 0, w: 1, h: 1 }));
    let raf = 0, last = 0, held = null, seen = false, W = 1, from = 0, to = 1, breeze = 0, swiped = row.scrollLeft, prev = null;
    const later = new Set(), wait = (fn, ms) => { const id = setTimeout(() => { later.delete(id); fn(); }, ms); later.add(id); };

    const draw = () => {
      let d = `M${from} ${DROP - 34}`, px = from, py = DROP - 34;
      for (const s of sheets) { const x = s.cx + s.x, y = DROP + s.y; d += `Q${((px + x) / 2).toFixed(1)} ${(Math.max(py, y) + 9).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; px = x; py = y; }
      cord.setAttribute("d", `${d}Q${(px + to) / 2} ${py + 9} ${to} ${DROP - 34}`);
    };
    const measure = () => {
      if (!row.isConnected || !row.clientWidth) return; W = track.offsetWidth;
      for (const s of sheets) { const li = s.el.parentElement; s.cx = li.offsetLeft + li.offsetWidth / 2; s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; }
      const swipes = row.scrollWidth > row.clientWidth + 2, spare = swipes ? 0 : (document.documentElement.clientWidth - W) / 2; from = -spare; to = W + spare; draw();
    };
    const loop = (now) => {
      raf = 0; const dt = Math.min(last ? (now - last) / 1000 : 1 / 60, .034); last = now; let busy = Boolean(held);
      for (let k = 0; k < 2; k++) for (const s of sheets) {
        const h = dt / 2, mine = held?.sheet === s, tx = mine ? held.x * .3 : 0, ty = mine ? Math.max(-10, held.y * .3) : 0, tt = mine ? Math.max(-24, Math.min(24, -held.x / s.h * 60)) : 0;
        s.vt += ((tt - s.turn) * (mine ? 120 : 20) - s.vt * (mine ? 16 : 1.9)) * h; s.turn += s.vt * h;
        s.vl += (-s.lean * 26 - s.vl * 2.4) * h; s.lean += s.vl * h;
        s.vx += ((tx - s.x) * 190 - s.vx * 13) * h; s.x += s.vx * h; s.vy += ((ty - s.y) * 230 - s.vy * 9) * h; s.y += s.vy * h;
      }
      for (const s of sheets) {
        const moving = Math.abs(s.turn) + Math.abs(s.vt) * .2 + Math.abs(s.lean) + Math.abs(s.vl) * .2 + Math.abs(s.x) + Math.abs(s.y) > .09; if (moving) busy = true; else if (!held) s.turn = s.vt = s.lean = s.vl = s.x = s.y = s.vx = s.vy = 0;
        s.el.style.transform = moving || held ? `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) rotateZ(${s.turn.toFixed(3)}deg) rotateX(${s.lean.toFixed(3)}deg)` : "";
        s.seal.style.setProperty("--shine", `${(s.turn * 14 + s.lean * 9).toFixed(1)}deg`);
      }
      draw(); if (busy && seen) raf = requestAnimationFrame(loop); else last = 0;
    };
    const wake = () => { if (!raf && !still) raf = requestAnimationFrame(loop); };
    const limit = (v, most) => Math.max(-most, Math.min(most, v));
    // a breath of air crosses the row now and then
    const air = () => { sheets.forEach((s, i) => wait(() => { if (!seen || held) return; s.vt += 5.5; s.vl -= 9; wake(); }, i * 260)); };

    const spot = (e) => { const b = track.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, t: e.timeStamp }; };
    const move = (e) => {
      if (held) { if (e.pointerId === held.id) { held.x = e.clientX - held.sx; held.y = e.clientY - held.sy; wake(); } return; }
      if (e.pointerType !== "mouse") return; const p = spot(e), was = prev; prev = p; if (!was || p.t - was.t > 120 || p.t === was.t) return;
      const speed = limit((p.x - was.x) / (p.t - was.t), 3), rise = limit((p.y - was.y) / (p.t - was.t), 3);
      for (const s of sheets) if (Math.abs(p.x - s.cx) < s.w / 2 + 12 && p.y > DROP - 20 && p.y < DROP + s.h + 40) { const reach = .25 + .75 * Math.min(1, (p.y - DROP + 20) / s.h); s.vt = limit(s.vt - speed * reach * 2.6, 34); s.vl = limit(s.vl + rise * reach * 2.2, 40); wake(); }
    };
    const down = (e) => { if (still || e.pointerType !== "mouse" || e.button || e.target.closest("a")) return; const s = sheets.find((one) => one.el.contains(e.target)); if (!s) return; e.preventDefault(); held = { sheet: s, id: e.pointerId, sx: e.clientX, sy: e.clientY, x: 0, y: 0 }; s.el.dataset.held = ""; wake(); };
    const up = () => { if (!held) return; delete held.sheet.el.dataset.held; held = null; prev = null; wake(); };
    const tap = (e) => { if (e.pointerType === "mouse" || e.target.closest("a")) return; const s = sheets.find((one) => one.el.contains(e.target)); if (s) { s.vt += (e.clientX < innerWidth / 2 ? -1 : 1) * 20; s.vl -= 26; wake(); } };
    const swipe = () => { const by = row.scrollLeft - swiped; swiped = row.scrollLeft; for (const s of sheets) s.vt = limit(s.vt + by * .32, 30); wake(); };

    measure(); document.fonts?.ready.then(measure); const sizes = new ResizeObserver(measure); sizes.observe(track);
    const views = new IntersectionObserver(([entry]) => { const first = !seen && entry.isIntersecting; seen = entry.isIntersecting; if (first) air(); }, { threshold: .1 });
    if (!still) { views.observe(row); breeze = setInterval(() => { if (!document.hidden) air(); }, 9000); }
    row.addEventListener("pointermove", move); row.addEventListener("pointerdown", down); row.addEventListener("click", tap); row.addEventListener("scroll", swipe, { passive: true });
    window.addEventListener("pointermove", move); for (const name of ["pointerup", "pointercancel", "blur"]) window.addEventListener(name, up);
    return () => { cancelAnimationFrame(raf); clearInterval(breeze); later.forEach(clearTimeout); sizes.disconnect(); views.disconnect(); row.removeEventListener("pointermove", move); row.removeEventListener("pointerdown", down); row.removeEventListener("click", tap); row.removeEventListener("scroll", swipe); window.removeEventListener("pointermove", move); for (const name of ["pointerup", "pointercancel", "blur"]) window.removeEventListener(name, up); };
  }, [items]);

  return <div className="paper-line" ref={host} role="group" aria-label="Certificates"><div className="pl-track">
    <svg className="pl-cord" aria-hidden="true"><path /></svg>
    <ul>{items.map((item, i) => <li key={item.title}><article className="pl-sheet">
      <span className="pl-clip" aria-hidden="true" />
      <svg className="pl-edge" viewBox="0 0 340 480" preserveAspectRatio="none" aria-hidden="true"><path d={edge} /></svg>
      <div className="pl-seal" style={{ "--rosette": seals[i % seals.length] }}><i aria-hidden="true" />{logo(item)}</div>
      <h2>{item.title}</h2>
      <p className="pl-issuer">{item.issuer}, {item.issued}</p>
      <p className="pl-about">{item.summary}</p>
      <footer><span>{item.validity}</span>{link(item)}</footer>
    </article></li>)}</ul>
  </div></div>;
}
