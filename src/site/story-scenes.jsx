// The four large drawings, each on a 760 x 400 canvas in the site's own colours. A scene is
// { draw(g, t, C, pointer), tap(x, y) }; it runs only while on screen.
import { useEffect, useRef } from "react";
import { toRgb } from "./contour-field";

const W = 760, H = 400, TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return 1 - (1 - t) ** 3; };
const swing = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const NAMES = { paper: "--paper-2", sunk: "--sunk", ink: "--ink", muted: "--muted", line: "--line-strong", ember: "--ember", soft: "--ember-soft", sage: "--data-base", back: "--paper" };

export function Scene({ make }) {
  const host = useRef(null);
  useEffect(() => {
    const cv = host.current, g = cv.getContext("2d"), scene = make(), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, pointer = { x: 0, y: 0, on: false };
    let C, k = 1, raf = 0, t = 0, last = 0, seen = false;
    const colours = () => { const css = getComputedStyle(document.documentElement); C = Object.fromEntries(Object.entries(NAMES).map(([n, v]) => [n, css.getPropertyValue(v).trim()])); C.rgb = (n) => { const { r, g: gr, b } = toRgb(C[n]); return [r, gr, b]; }; C.key = document.documentElement.dataset.theme || "light"; };
    const paint = () => { g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); scene.draw(g, t, C, pointer, k); };
    const size = () => { k = cv.clientWidth * Math.min(devicePixelRatio, 2) / W; if (!k) return; cv.width = Math.round(W * k); cv.height = Math.round(H * k); paint(); };
    const frame = (now) => { t += Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; paint(); raf = requestAnimationFrame(frame); };
    const run = () => { cancelAnimationFrame(raf); if (seen && !calm && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const at = (e) => { const b = cv.getBoundingClientRect(); pointer.x = (e.clientX - b.left) / b.width * W; pointer.y = (e.clientY - b.top) / b.height * H; pointer.on = true; };
    const off = () => { pointer.on = false; }, tap = (e) => { at(e); scene.tap?.(t, pointer); if (calm) paint(); };
    cv.addEventListener("pointermove", at); cv.addEventListener("pointerdown", at); cv.addEventListener("pointerleave", off); cv.addEventListener("pointercancel", off); cv.addEventListener("click", tap);
    if (calm) t = scene.still;
    colours(); size(); document.fonts?.ready.then(() => k && paint());
    const ro = new ResizeObserver(size); ro.observe(cv); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(cv);
    const mo = new MutationObserver(() => { colours(); paint(); }); mo.observe(document.documentElement, { attributeFilter: ["data-theme"] }); document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener("visibilitychange", run); for (const [n, f] of [["pointermove", at], ["pointerdown", at], ["pointerleave", off], ["pointercancel", off], ["click", tap]]) cv.removeEventListener(n, f); };
  }, [make]);
  return <canvas ref={host} aria-hidden="true" />;
}

const round = (g, x, y, w, h, r, fill, stroke, lw = 1.5) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const bar = (g, x, y, w, fill, h = 5) => { if (w > .5) round(g, x, y, w, h, Math.min(h, w) / 2, fill); };
const tick = (g, x, y, s, grow, colour, lw = 2.4) => { if (grow <= 0) return; const a = Math.min(1, grow / .4), b = clamp((grow - .4) / .6); g.strokeStyle = colour; g.lineWidth = lw; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(x - s * .5, y); g.lineTo(x - s * .5 + s * .36 * a, y + s * .36 * a); if (b) g.lineTo(x - s * .14 + s * .68 * b, y + s * .36 - s * .78 * b); g.stroke(); };

// ---------- testing: a wall of screens, checked one after another ----------
export function checks() {
  const COLS = 8, ROWS = 4, N = COLS * ROWS, w = 76, h = 74, gap = 13, x0 = (W - COLS * w - (COLS - 1) * gap) / 2, y0 = (H - ROWS * h - (ROWS - 1) * gap) / 2, EACH = .15, BAD = 18, LOOP = N * EACH + 5.4, lift = new Float32Array(N); let began = 0;
  const kinds = [
    (g, C, x, y) => { bar(g, x, y, 34, C.line); bar(g, x, y + 11, 56, C.sunk, 9); bar(g, x, y + 25, 56, C.sunk, 9); round(g, x, y + 39, 24, 9, 3, C.sage); },
    (g, C, x, y) => { [16, 28, 21, 36, 30].forEach((v, i) => round(g, x + i * 11.5, y + 46 - v, 8, v, 2, i === 3 ? C.sage : C.line)); },
    (g, C, x, y) => { for (let i = 0; i < 4; i++) { round(g, x, y + i * 12.5, 7, 7, 2, C.sage); bar(g, x + 12, y + 1 + i * 12.5, [42, 30, 38, 24][i], C.line); } },
    (g, C, x, y) => { g.fillStyle = C.sage; g.beginPath(); g.arc(x + 12, y + 14, 12, 0, TAU); g.fill(); bar(g, x + 30, y + 6, 26, C.line); bar(g, x + 30, y + 17, 18, C.line); bar(g, x, y + 36, 56, C.sunk, 9); },
  ];
  return { still: N * EACH + 3, tap(t) { began = t; }, draw(g, t, C, p) {
    const e = (t - began) % LOOP, out = swing(LOOP - .7, LOOP - .1, e);
    for (let i = 0; i < N; i++) {
      const c = i % COLS, r = (i / COLS) | 0, x = x0 + c * (w + gap), y = y0 + r * (h + gap), near = p.on ? Math.exp(-((p.x - x - w / 2) ** 2 + (p.y - y - h / 2) ** 2) / 9000) : 0; lift[i] += (near - lift[i]) * .16;
      const start = i * EACH + .3, now = e > start - .06 && e < start + EACH * 1.4, redo = i === BAD, fix = N * EACH + 1.1, good = redo ? ease(fix, fix + .35, e) : ease(start + .12, start + .42, e), bad = redo ? ease(start + .12, start + .4, e) * (e < fix ? 1 : 0) : 0, hot = now || (redo && e > start && e < fix + .2), up = lift[i] * 7 + (now ? 3 : 0);
      g.save(); g.translate(x, y - up);
      if (up > .3) { g.globalAlpha = .12; round(g, 3, up + 3, w - 6, h, 9, C.ink); g.globalAlpha = 1; }
      round(g, 0, 0, w, h, 9, C.paper, hot ? C.ember : C.line, hot ? 2.4 : 1.2); g.fillStyle = C.line; for (let d = 0; d < 3; d++) { g.beginPath(); g.arc(10 + d * 7, 9, 1.9, 0, TAU); g.fill(); }
      g.globalAlpha = .9; kinds[(c * 3 + r * 5) % 4](g, C, 10, 20); g.globalAlpha = 1;
      const s = (good ? good : bad) * (1 - out); if (s > 0) { g.translate(w - 12, h - 10); g.scale(s, s); g.fillStyle = bad ? C.ember : C.ink; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill(); if (bad) { g.strokeStyle = C.paper; g.lineWidth = 2.6; g.lineCap = "round"; g.beginPath(); g.moveTo(-4, -4); g.lineTo(4, 4); g.moveTo(4, -4); g.lineTo(-4, 4); g.stroke(); } else tick(g, 0, 0, 12, 1, C.paper, 2.6); }
      g.restore();
    }
  } };
}

// ---------- the toolkit: everything stands on one base ----------
export function blocks() {
  const U = 60, P = (x, y, z) => [W / 2 + (x - z) * .9 * U - 54, 128 + (x + z) * .345 * U - y * .8 * U], NX = 6, NZ = 4;
  const tall = [[2, 1, 3, 1, 2, 1], [1, 2, 1, 0, 1, 2], [0, 1, 1, 2, 0, 1], [1, 0, 1, 0, 1, 0]], cubes = []; let began = 0, sent = -9;
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) for (let y = 0; y < tall[z][x]; y++) cubes.push({ x, y, z, tone: (x * 7 + z * 3 + y * 5) % 3 });
  cubes.sort((a, b) => a.x + a.z - b.x - b.z || a.y - b.y); [...cubes].sort((a, b) => a.y - b.y || (a.x * 5 + a.z * 3) % 7 - (b.x * 5 + b.z * 3) % 7).forEach((c, i) => { c.when = .5 + i * .085; });
  const shape = (g, pts, fill) => { g.beginPath(); pts.forEach((q, i) => g[i ? "lineTo" : "moveTo"](...P(...q))); g.closePath(); g.fillStyle = fill; g.fill(); };
  const cuboid = (g, x, y, z, w, h, d, top, left, right) => { shape(g, [[x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]], left); shape(g, [[x + w, y, z], [x + w, y, z + d], [x + w, y + h, z + d], [x + w, y + h, z]], right); shape(g, [[x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d]], top); };
  const mix = (a, b, k) => `color-mix(in oklab, ${b} ${Math.round(k * 100)}%, ${a})`;
  return { still: 4, tap(t) { sent = t; }, draw(g, t, C) {
    if (t - sent > 4.2 && t - began > 3.6) sent = t; const s = t - sent, beat = s < .5 ? Math.sin(s / .5 * Math.PI) : 0, night = C.key === "dark", tones = night ? [C.ink, mix(C.ink, C.sage, .45), C.sage] : [C.ink, mix(C.ink, C.sage, .5), C.sage];
    g.globalAlpha = night ? .35 : .1; shape(g, [[-.1, -.95, -.1], [NX + .5, -.95, -.1], [NX + .5, -.95, NZ + .6], [-.1, -.95, NZ + .6]], night ? "#000" : C.ink); g.globalAlpha = 1;
    cuboid(g, -.15, -.72, -.15, NX + .3, .72 + beat * .05, NZ + .3, mix(C.ember, "white", .12), C.ember, mix(C.ember, "black", .22));
    // the name, written on the base's front face
    const a = P(-.15, 0, NZ + .15), b = P(NX + .15, 0, NZ + .15), d = P(-.15, -.72, NZ + .15), L = 324; g.save(); g.transform((b[0] - a[0]) / L, (b[1] - a[1]) / L, (d[0] - a[0]) / 36, (d[1] - a[1]) / 36, a[0], a[1]); g.fillStyle = night ? "oklch(21% .025 165)" : "white"; g.font = '650 23px Geologica, sans-serif'; g.textBaseline = "middle"; g.fillText("xLMCore", 15, 19); g.restore();
    for (const c of cubes) {
      const fall = clamp((t - began - c.when) / .42), y = (1 - fall * fall) * 0 + (1 - fall) ** 1 * (1 + (1 - fall)) * 3.2, far = .12 + c.y * .16 + Math.hypot(c.x - 2.5, c.z - 1.5) * .07, w = s - far, hop = w > 0 && w < .45 ? Math.sin(w / .45 * Math.PI) * .26 : 0, hot = w > 0 ? Math.max(0, 1 - w / 1.1) : 0; if (!fall) continue;
      g.globalAlpha = Math.min(1, fall * 2.5); const base = mix(tones[c.tone], C.ember, hot * .85); cuboid(g, c.x + .07, c.y + y + hop, c.z + .07, .86, .86, .86, mix(base, "white", night ? .1 : .2), base, mix(base, "black", .28)); g.globalAlpha = 1;
    }
  } };
}

// ---------- the AI: it works through the app and writes the report itself ----------
export function agent() {
  const steps = [["Sign in", 512, 131], ["Open the record", 470, 191], ["Change a value", 604, 236], ["Save it", 667, 311], ["Check the history", 330, 236], ["Sign out", 686, 71]], EACH = 1.55, LOOP = steps.length * EACH + 3.2; let began = 0;
  return { still: LOOP - 1.6, tap(t) { began = t; }, draw(g, t, C) {
    const e = (t - began) % LOOP, i = Math.min(steps.length - 1, Math.floor(e / EACH)), u = Math.min(EACH, e - i * EACH), done = (n) => e - n * EACH - .82, gone = 1 - swing(LOOP - .5, LOOP, e);
    // the report
    g.save(); g.translate(152, 200); g.rotate(-.022); g.translate(-152, -200); g.globalAlpha = .1; round(g, 36, 32, 236, 348, 10, C.ink); g.globalAlpha = 1; round(g, 32, 24, 236, 348, 10, C.paper, C.line, 1.2);
    g.fillStyle = C.ink; g.font = '650 18px Geologica, sans-serif'; g.textBaseline = "alphabetic"; g.fillText("Test report", 54, 62); bar(g, 54, 74, 92, C.line, 4);
    g.globalAlpha = gone;
    steps.forEach(([name], n) => { const d = done(n); if (d < .28) return; const y = 114 + n * 42, shown = name.slice(0, Math.ceil((d - .28) / .4 * name.length)); g.fillStyle = C.ink; g.font = '500 14.5px Geologica, sans-serif'; g.fillText(shown, 82, y); bar(g, 82, y + 8, 118 * ease(.4, .9, d), C.sunk, 4); g.fillStyle = C.ember; g.font = '650 13px Geologica, sans-serif'; g.fillText(n + 1, 56, y); tick(g, 240, y - 5, 14, clamp((d - .7) / .25), C.ember, 2.8); });
    g.globalAlpha = 1; g.restore();
    // the app
    const hit = (n) => done(n) > 0 && gone > .5; g.globalAlpha = .1; round(g, 304, 40, 428, 326, 14, C.ink); g.globalAlpha = 1; round(g, 300, 32, 428, 326, 14, C.paper, C.line, 1.2);
    g.fillStyle = C.line; for (let d = 0; d < 3; d++) { g.beginPath(); g.arc(320 + d * 14, 51, 4, 0, TAU); g.fill(); } round(g, 300, 68, 108, 290, [0, 0, 0, 14], C.sunk);
    for (let r = 0; r < 5; r++) { const on = r === 3 && hit(4); if (on) round(g, 310, 224, 88, 26, 7, C.soft); bar(g, 322, 98 + r * 34 + (r > 2 ? 32 : 0), [58, 44, 52, 48, 36][r], on ? C.ember : C.line); }
    round(g, 666, 62, 42, 18, 9, hit(5) ? C.ember : C.sunk); round(g, 430, 96, 164, 70, 10, hit(0) ? C.soft : C.sunk); bar(g, 446, 112, 70, C.line); round(g, 446, 132, 82, 20, 6, hit(0) ? C.ember : C.sage);
    for (let r = 0; r < 3; r++) { const y = 180 + r * 34, on = r === 0 && hit(1); round(g, 430, y, 278, 26, 7, on ? C.soft : null, C.sunk, 1.5); bar(g, 442, y + 10, [84, 66, 96][r], on ? C.ember : C.line); bar(g, 560, y + 10, r === 1 && hit(2) ? 104 : [70, 48, 60][r], r === 1 && hit(2) ? C.ember : C.line); }
    round(g, 626, 298, 82, 28, 8, hit(3) ? C.ember : C.sage); if (hit(3)) tick(g, 667, 312, 13, clamp(done(3) / .3), C.paper, 2.6);
    // the mouse
    const A = steps[(i + steps.length - 1) % steps.length], B = steps[i], m = swing(.08, .74, u), bend = Math.sin(Math.PI * m) * 26, x = A[1] + (B[1] - A[1]) * m + bend, y = A[2] + (B[2] - A[2]) * m - bend * .7, click = u - .8;
    if (click > 0 && click < .5 && e < steps.length * EACH) { g.strokeStyle = C.ember; g.globalAlpha = 1 - click / .5; g.lineWidth = 3; g.beginPath(); g.arc(B[1], B[2], 6 + click * 60, 0, TAU); g.stroke(); g.globalAlpha = 1; const f = swing(0, .45, click), qx = B[1] + (240 - B[1]) * f, qy = B[2] + (110 + i * 42 - B[2]) * f - Math.sin(Math.PI * f) * 46; g.fillStyle = C.ember; g.beginPath(); g.arc(qx, qy, 6 * (1 - f * .4), 0, TAU); g.fill(); }
    const z = click > -.06 && click < .1 ? .86 : 1; g.save(); g.translate(x, y); g.scale(1.75 * z, 1.75 * z); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 17); g.lineTo(4.4, 13); g.lineTo(7.4, 19.4); g.lineTo(10.4, 18); g.lineTo(7.5, 11.8); g.lineTo(13, 11.4); g.closePath(); g.fillStyle = C.ink; g.strokeStyle = C.paper; g.lineWidth = 1.6; g.lineJoin = "round"; g.stroke(); g.fill(); g.restore();
  } };
}

// ---------- wildfire: many simulated fires, drawn as one risk map ----------
// Each run spreads for real from the spark over made-up hills: faster downwind and uphill,
// slower where there is less to burn. The bands are how often each spot burned lately, so
// turning the wind bends the map.
const GX = 120, GZ = 64, RX = 1.9, SPARK = [-.12, .08];
const hill = (x, z) => .3 * Math.exp(-((x + .95) ** 2 * 3 + (z + .3) ** 2 * 5)) + .27 * Math.exp(-((x - .8) ** 2 * 3.4 + (z - .25) ** 2 * 4)) + .13 * Math.exp(-((x + .3) ** 2 * 7 + (z - .75) ** 2 * 8)) + .045 * Math.sin(x * 3.6 + 1) * Math.cos(z * 4.2);
const river = (x) => -.62 + .12 * Math.sin(x * 2.4 + .7) + .05 * Math.sin(x * 5);
const ground = Float32Array.from({ length: GX * GZ }, (_, c) => hill(((c % GX) / (GX - 1) * 2 - 1) * RX, ((c / GX) | 0) / (GZ - 1) * 2 - 1));
function spread(angle, force, out) {
  const N = GX * GZ, when = new Float32Array(N).fill(9), costs = [], ids = [], wx = Math.cos(angle) * force, wz = Math.sin(angle) * force, q = Array.from({ length: 4 }, () => Math.random() * TAU), dry = .72 + Math.random() * .6;
  const push = (t, c) => { let i = costs.length; costs.push(t); ids.push(c); while (i) { const p = (i - 1) >> 1; if (costs[p] <= t) break; costs[i] = costs[p]; ids[i] = ids[p]; i = p; } costs[i] = t; ids[i] = c; };
  const start = Math.round((SPARK[1] + 1) / 2 * (GZ - 1)) * GX + Math.round((SPARK[0] / RX + 1) / 2 * (GX - 1)); when[start] = 0; push(0, start);
  while (costs.length) {
    const t = costs[0], c = ids[0], et = costs.pop(), ec = ids.pop(), n = costs.length; if (n) { let i = 0; for (;;) { let m = 2 * i + 1; if (m >= n) break; if (m + 1 < n && costs[m + 1] < costs[m]) m++; if (costs[m] >= et) break; costs[i] = costs[m]; ids[i] = ids[m]; i = m; } costs[i] = et; ids[i] = ec; }
    if (t > when[c]) continue; const i = c % GX, j = (c / GX) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= GX || b >= GZ) continue; const v = b * GX + a, x = (a / (GX - 1) * 2 - 1) * RX, z = b / (GZ - 1) * 2 - 1, len = Math.hypot(di, dj), fuel = .85 + .35 * Math.sin(x * 4.4 + q[0]) * Math.sin(z * 5 + q[1]) + .2 * Math.sin(x * 11 + q[2]) * Math.sin(z * 9 + q[3]), to = t + len * .027 / (dry * Math.max(.15, fuel) * Math.max(.16, 1 + 1.7 * (wx * di + wz * dj) / len + (ground[v] - ground[c]) * 11) * (Math.abs(z - river(x)) < .04 ? .03 : 1)); if (to < when[v] && to < 1) { when[v] = to; push(to, v); } }
  }
  for (let c = 0; c < N; c++) out[c] = when[c] <= 1 ? 1 : 0;
}
export function fire() {
  const N = GX * GZ, one = new Float32Array(N), share = new Float32Array(N), soft = new Float32Array(N), tmp = new Float32Array(N), FW = 570, FH = 300, sheet = document.createElement("canvas"), s = sheet.getContext("2d"), land = document.createElement("canvas"); sheet.width = FW; sheet.height = FH; const image = s.createImageData(FW, FH);
  const X = (x) => (x / RX + 1) / 2 * W, Z = (z) => (z + 1) / 2 * H, streaks = Array.from({ length: 46 }, () => [Math.random() * W, Math.random() * H, Math.random()]); let landKey = "", angle = -.3, force = .5, tick = 0, bands, bandKey, runs = 0;
  const terrain = (C, k) => {
    land.width = W * k; land.height = H * k; const g = land.getContext("2d"); g.scale(k, k); const nx = 190, nz = 100, h = (i, j) => hill((i / nx * 2 - 1) * RX, j / nz * 2 - 1); g.strokeStyle = C.ink; g.lineCap = "round";
    for (let l = 0; l < 13; l++) { const v = -.03 + l * .028; g.beginPath(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = [h(i, j), h(i + 1, j), h(i + 1, j + 1), h(i, j + 1)], e = [[i, j, i + 1, j], [i + 1, j, i + 1, j + 1], [i + 1, j + 1, i, j + 1], [i, j + 1, i, j]], hits = []; for (let n = 0; n < 4; n++) { const a = q[n], b = q[(n + 1) % 4]; if ((a < v) !== (b < v)) { const f = (v - a) / (b - a); hits.push([(e[n][0] + (e[n][2] - e[n][0]) * f) / nx * W, (e[n][1] + (e[n][3] - e[n][1]) * f) / nz * H]); } } for (let n = 0; n + 1 < hits.length; n += 2) { g.moveTo(...hits[n]); g.lineTo(...hits[n + 1]); } } g.lineWidth = l % 4 ? .9 : 1.7; g.globalAlpha = l % 4 ? .26 : .42; g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = C.sage; g.lineWidth = 9; g.beginPath(); for (let i = 0; i <= 80; i++) { const x = (i / 80 * 2 - 1) * RX; g[i ? "lineTo" : "moveTo"](X(x), Z(river(x))); } g.stroke();
    for (const [x, z] of [[1.28, -.28], [1.42, -.2], [1.55, -.32], [1.35, -.42], [1.5, -.46], [1.66, -.18], [1.22, -.12]]) { round(g, X(x) - 7, Z(z) - 6, 14, 12, 2, C.ink, C.paper, 1.4); }
  };
  const blur = (a, b) => { for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { let v = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const u = i + di, w = j + dj; if (u < 0 || w < 0 || u >= GX || w >= GZ) continue; const f = (di ? 1 : 2) * (dj ? 1 : 2); v += a[w * GX + u] * f; n += f; } b[j * GX + i] = v / n; } };
  const map = (C) => {
    if (bandKey !== C.key) { bandKey = C.key; const lo = C.rgb("soft"), hi = C.rgb("ember"), m = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f); bands = [m(lo, hi, 0), m(lo, hi, .3), m(lo, hi, .6), hi, hi.map((v) => v * .8)]; }
    blur(share, tmp); blur(tmp, soft); const d = image.data, cuts = [.06, .26, .48, .7, .88];
    for (let y = 0, o = 0; y < FH; y++) { const fy = y / (FH - 1) * (GZ - 1.001), j = fy | 0, v = fy - j; for (let x = 0; x < FW; x++, o += 4) { const fx = x / (FW - 1) * (GX - 1.001), i = fx | 0, u = fx - i, c = j * GX + i, p = (soft[c] * (1 - u) + soft[c + 1] * u) * (1 - v) + (soft[c + GX] * (1 - u) + soft[c + GX + 1] * u) * v; if (p < .045) { d[o + 3] = 0; continue; } let b = 0; while (b < 4 && p > cuts[b + 1]) b++; const f = b < 4 ? clamp((p - cuts[b + 1]) / .014 + 1) : 0, A = bands[b], B = bands[Math.min(4, b + 1)]; d[o] = A[0] + (B[0] - A[0]) * f; d[o + 1] = A[1] + (B[1] - A[1]) * f; d[o + 2] = A[2] + (B[2] - A[2]) * f; d[o + 3] = 235 * clamp((p - .045) / .015); } }
    s.putImageData(image, 0, 0);
  };
  return { still: 1, draw(g, t, C, p, k) {
    let aim = -.35 + Math.sin(t * .33) * 1.15, push = .55; if (p.on) { const dx = p.x - X(SPARK[0]), dy = p.y - Z(SPARK[1]); aim = Math.atan2(dy, dx); push = clamp(Math.hypot(dx, dy) / 260, .12, .85); }
    angle += Math.atan2(Math.sin(aim - angle), Math.cos(aim - angle)) * .07; force += (push - force) * .07;
    const turns = runs ? (tick % 2 ? 0 : 1) : 24; for (let n = 0; n < turns; n++) { runs++; spread(angle + (Math.random() + Math.random() - 1) * .8, force * (.7 + Math.random() * .6), one); const f = Math.max(.05, 1 / runs); for (let c = 0; c < N; c++) share[c] += (one[c] - share[c]) * f; } if (turns) map(C); tick++;
    if (landKey !== C.key + k) { landKey = C.key + k; terrain(C, k); }
    g.imageSmoothingQuality = "high"; g.drawImage(sheet, 0, 0, W, H); g.drawImage(land, 0, 0, W, H);
    g.strokeStyle = C.ink; g.lineWidth = 1.6; g.lineCap = "round"; const wx = Math.cos(angle), wy = Math.sin(angle), v = 1.2 + force * 4; for (const q of streaks) { q[0] += wx * v; q[1] += wy * v; q[2] += .012; if (q[2] > 1 || q[0] < -30 || q[0] > W + 30 || q[1] < -30 || q[1] > H + 30) { q[0] = Math.random() * W; q[1] = Math.random() * H; q[2] = 0; } g.globalAlpha = Math.sin(q[2] * Math.PI) * .42; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] - wx * (10 + force * 30), q[1] - wy * (10 + force * 30)); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = C.paper; g.strokeStyle = C.ink; g.lineWidth = 3; g.beginPath(); g.arc(X(SPARK[0]), Z(SPARK[1]), 6, 0, TAU); g.fill(); g.stroke();
    round(g, 18, 18, 104, 38, 19, C.paper, C.line, 1.2); g.fillStyle = C.ink; g.font = '600 15px Geologica, sans-serif'; g.textBaseline = "middle"; g.fillText("Wind", 34, 38); g.save(); g.translate(98, 37); g.rotate(angle); g.strokeStyle = C.ember; g.lineWidth = 3; g.lineJoin = "round"; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.moveTo(4, -6); g.lineTo(10, 0); g.lineTo(4, 6); g.stroke(); g.restore();
  } };
}
