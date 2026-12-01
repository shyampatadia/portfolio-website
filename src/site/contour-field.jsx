import { useEffect, useRef } from "react";

// The living contour map behind the home intro. A slowly drifting height field (two layers of
// simplex noise) is cut into contour lines with marching squares and drawn on a canvas every
// frame. The cursor raises a soft hill, so the lines bend into rings around it and settle back
// when it leaves. Every fifth line is an "index" contour, drawn a little stronger, as on a real
// topographic map. It pauses off screen and in background tabs, and draws one still frame for
// readers who prefer reduced motion.

function simplex2(seed) {
  const p = new Uint8Array(256).map((_, i) => i);
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const perm = new Uint8Array(512).map((_, i) => p[i & 255]);
  const gx = [1, -1, 1, -1, 1, -1, 0, 0];
  const gy = [1, 1, -1, -1, 0, 0, 1, -1];
  const F2 = .5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;
  const corner = (g, x, y) => { let t = .5 - x * x - y * y; if (t < 0) return 0; t *= t; return t * t * (gx[g] * x + gy[g] * y); };
  return (x, y) => {
    const k = (x + y) * F2;
    const i = Math.floor(x + k);
    const j = Math.floor(y + k);
    const t = (i + j) * G2;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    const ii = i & 255;
    const jj = j & 255;
    return 70 * (
      corner(perm[ii + perm[jj]] & 7, x0, y0)
      + corner(perm[ii + i1 + perm[jj + j1]] & 7, x0 - i1 + G2, y0 - j1 + G2)
      + corner(perm[ii + 1 + perm[jj + 1]] & 7, x0 - 1 + 2 * G2, y0 - 1 + 2 * G2)
    );
  };
}

// Resolve a CSS colour (oklch, var(), anything) to rgb numbers via a 1px canvas.
export function toRgb(color) {
  const c = document.createElement("canvas").getContext("2d");
  c.fillStyle = "#000";
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: a / 255 };
}

const STEP = .1;          // height between contour lines
const HILL = .75;         // how high the cursor's hill rises
const SPREAD = 130;       // how wide the hill is, in px

// Options: `peaks` adds fixed hills [{ x, y, height, spread }] in the canvas's own pixels, or
// [{ anchor, height, spread }] to raise one under the centre of an element (a ref), wherever
// the layout puts it; `cell` is the grid spacing; `maxDpr` caps the backing resolution. Sizes
// come from the layout box (clientWidth), so a CSS-scaled canvas keeps its own coordinates,
// and pointer positions are mapped back.
export function ContourField({ className = "contour-field", peaks = [], cell = 12, maxDpr = 2 }) {
  const CELL = cell;
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const noiseA = simplex2(11);
    const noiseB = simplex2(29);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0, height = 0, cols = 0, rows = 0, field = new Float32Array(0);
    let colors = { line: "rgba(0,0,0,.1)", index: "rgba(0,0,0,.2)" };
    let visible = true;
    let raf = 0;
    const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, k: 0, tk: 0 };
    // Peaks in canvas pixels; anchored ones are re-measured whenever the layout may have moved.
    let hills = [];
    const placeHills = () => {
      const box = canvas.getBoundingClientRect();
      const sx = canvas.clientWidth / (box.width || 1), sy = canvas.clientHeight / (box.height || 1);
      hills = peaks.flatMap((peak) => {
        if (!peak.anchor) return [peak];
        const el = peak.anchor.current;
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [{ ...peak, x: (r.left + r.width / 2 - box.left) * sx, y: (r.top + r.height / 2 - box.top) * sy }];
      });
    };

    const readColors = () => {
      const { r, g, b, a } = toRgb(getComputedStyle(document.documentElement).getPropertyValue("--contour").trim() || "rgba(0,0,0,.1)");
      colors = { line: `rgba(${r},${g},${b},${a})`, index: `rgba(${r},${g},${b},${Math.min(1, a * 2.1)})` };
    };
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, maxDpr);
      width = canvas.clientWidth; height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / CELL) + 1; rows = Math.ceil(height / CELL) + 1;
      field = new Float32Array(cols * rows);
      placeHills();
    };

    const anchored = peaks.some((peak) => peak.anchor);
    function draw(time) {
      const t = time / 1000;
      if (anchored) placeHills(); // one rect read; keeps the hill under its element as fonts and layout settle
      // ease the hill toward the pointer
      pointer.x += (pointer.tx - pointer.x) * .12;
      pointer.y += (pointer.ty - pointer.y) * .12;
      pointer.k += (pointer.tk - pointer.k) * .06;
      const twoS2 = 2 * SPREAD * SPREAD;
      for (let j = 0; j < rows; j++) {
        const y = j * CELL;
        for (let i = 0; i < cols; i++) {
          const x = i * CELL;
          let v = .8 * noiseA(x * .0021 + t * .014, y * .0021 - t * .01) + .2 * noiseB(x * .0052 - t * .02, y * .0052 + t * .016);
          // A peak takes over the ground near it and blends back out, so its rings are centred
          // on it (added on top, the drifting slope would pull the summit sideways).
          for (const peak of hills) { const dx = x - peak.x, dy = y - peak.y, w = Math.exp(-(dx * dx + dy * dy) / (2 * peak.spread * peak.spread)); v = v * (1 - w) + peak.height * w; }
          if (pointer.k > .001) { const dx = x - pointer.x, dy = y - pointer.y; v += pointer.k * HILL * Math.exp(-(dx * dx + dy * dy) / twoS2); }
          field[j * cols + i] = v;
        }
      }
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      ctx.lineJoin = "round";
      // with peaks the field rises higher, so draw more levels up the mountains
      const top = peaks.length ? 24 : 10;
      for (let n = -8; n <= top; n++) {
        const level = n * STEP;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) {
          for (let i = 0; i < cols - 1; i++) {
            const a = field[j * cols + i], b = field[j * cols + i + 1];
            const c = field[(j + 1) * cols + i + 1], d = field[(j + 1) * cols + i];
            const code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
            if (code === 0 || code === 15) continue;
            const x0 = i * CELL, y0 = j * CELL;
            const top = () => [x0 + CELL * (level - a) / (b - a), y0];
            const right = () => [x0 + CELL, y0 + CELL * (level - b) / (c - b)];
            const bottom = () => [x0 + CELL * (level - d) / (c - d), y0 + CELL];
            const left = () => [x0, y0 + CELL * (level - a) / (d - a)];
            const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
            switch (code) {
              case 1: case 14: seg(left(), bottom()); break;
              case 2: case 13: seg(bottom(), right()); break;
              case 3: case 12: seg(left(), right()); break;
              case 4: case 11: seg(top(), right()); break;
              case 6: case 9: seg(top(), bottom()); break;
              case 7: case 8: seg(left(), top()); break;
              case 5: seg(left(), top()); seg(bottom(), right()); break;
              case 10: seg(top(), right()); seg(left(), bottom()); break;
              default: break;
            }
          }
        }
        ctx.strokeStyle = n % 5 === 0 ? colors.index : colors.line;
        ctx.lineWidth = n % 5 === 0 ? 1.4 : 1;
        ctx.stroke();
      }
    }

    const loop = (time) => {
      raf = 0;
      if (!visible || document.hidden) return;
      draw(time);
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!still && !raf) raf = requestAnimationFrame(loop); };

    const onPointer = (event) => {
      const box = canvas.getBoundingClientRect();
      const sx = canvas.clientWidth / (box.width || 1), sy = canvas.clientHeight / (box.height || 1);
      const x = (event.clientX - box.left) * sx, y = (event.clientY - box.top) * sy;
      const inside = x >= 0 && y >= 0 && x <= canvas.clientWidth && y <= canvas.clientHeight;
      if (inside && pointer.x < -999) { pointer.x = x; pointer.y = y; }
      pointer.tx = x; pointer.ty = y; pointer.tk = inside ? 1 : 0;
    };
    const onLeave = () => { pointer.tk = 0; };

    readColors();
    resize();
    draw(performance.now());
    const sizeObserver = new ResizeObserver(() => { resize(); draw(performance.now()); });
    sizeObserver.observe(canvas);
    const themeObserver = new MutationObserver(() => { readColors(); if (still) draw(0); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const viewObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) { placeHills(); if (still) draw(0); start(); } });
    viewObserver.observe(canvas);
    const onVisibility = () => { if (!document.hidden) start(); };
    document.addEventListener("visibilitychange", onVisibility);
    if (!still) {
      addEventListener("pointermove", onPointer, { passive: true });
      document.addEventListener("pointerleave", onLeave);
    }
    start();
    return () => {
      cancelAnimationFrame(raf);
      sizeObserver.disconnect(); themeObserver.disconnect(); viewObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);
  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
