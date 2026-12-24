// What the sand on Projects and Research turns into: one scene per item, all made from the same
// 74,680 grains (one for each customer in the Olist study). Space is roughly x -1.5..1.5,
// z -.95..0.95 (towards the viewer), y up. Tone: 0 dim, 1 lit, 2 ember, 3 a big ember grain.
import { GOLF_RUNS, GH_STRATA, TAPE_WEEK } from "./figures";

export const GRAINS = 74680;
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Places grains one after another; `rest` spreads whatever is left as quiet ground.
function bed(seed) {
  const p = new Float32Array(GRAINS * 4), rnd = seeded(seed); let n = 0;
  const put = (x, y, z, tone) => { if (n < GRAINS) { p.set([x, y, z, tone], n * 4); n++; } };
  const many = (count, fn) => { for (let i = 0; i < count; i++) put(...fn(rnd, i / count)); };
  return { p, rnd, many, rest(fn) { while (n < GRAINS) put(...fn(rnd)); return p; } };
}
const ground = (rx, rz, y = 0, tone = .1) => (r) => { const a = r() * TAU, d = Math.sqrt(r()) * (1 + .12 * (r() - .5)); return [Math.cos(a) * d * rx, y, Math.sin(a) * d * rz, tone * (1.3 - d) * 1.6]; };
// a box standing on y0: lit top, darker sides
const box = (cx, cz, w, d, h, y0 = 0, lit = .85) => (r) => { const f = r() * (w * d + h * (w + d)); const u = r() - .5, v = r() - .5; if (f < w * d) return [cx + u * w, y0 + h, cz + v * d, lit]; if (f < w * d + h * w) return [cx + u * w, y0 + (v + .5) * h, cz + d / 2, lit * .5]; return [cx + (r() < .5 ? -1 : 1) * w / 2, y0 + (v + .5) * h, cz + u * d, lit * .28]; };
const ball = (x, y, z, rad, tone) => (r) => { const a = r() * TAU, c = r() * 2 - 1, s = Math.sqrt(1 - c * c); return [x + Math.cos(a) * s * rad, y + c * rad, z + Math.sin(a) * s * rad, tone > 1.5 ? tone : tone * (.55 + .45 * c)]; };
const along = (pts) => { const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k]))); return (u) => { const d = clamp(u) * len.at(-1); let i = 1; while (i < len.length - 1 && len[i] < d) i++; const f = (d - len[i - 1]) / (len[i] - len[i - 1] || 1); return pts[i].map((v, k) => pts[i - 1][k] + (v - pts[i - 1][k]) * f); }; };

function manava() {
  const M = 3600, b = bed(3), pages = [-1.2, -.7, -.2].map((x, i) => [x, .22 - i * .16]), sites = [[.85, -.22], [1.3, -.22], [.85, .3], [1.3, .3]];
  const travel = Array.from({ length: M }, () => [pages[(b.rnd() * 3) | 0], sites[(b.rnd() * 4) | 0], b.rnd(), b.rnd(), b.rnd(), b.rnd()]);
  b.many(M, () => [0, 0, 0, 2]);
  for (const [cx, cz] of pages) {
    const W = .4, H = .62, lines = Array.from({ length: 11 }, (_, i) => (i === 0 ? .5 : i % 4 === 3 ? .45 : .78 + b.rnd() * .2)), on = (u, v, t) => [cx + (u - .5) * W, .04 + v * H, cz - v * .12, t];
    b.many(9000, (r) => { const i = (r() * 11) | 0; return on(.12 + r() * .76 * lines[i], .88 - i * .075 + (r() - .5) * (i ? .018 : .035), 1); });
    b.many(3200, (r) => { const s = (r() * 4) | 0, u = r(); return on(s < 2 ? s : u, s < 2 ? u : s - 2, .9); });
    b.many(3600, (r) => on(r(), r(), .2));
  }
  for (const [x, z] of sites) b.many(4300, box(x, z, .26, .26, .3));
  b.rest(ground(1.65, .8));
  return { p: b.p, count: M, move(t, out) { for (let i = 0; i < M; i++) { const [a, s, ph, u, v, w] = travel[i], k = (t * (.16 + .05 * w) + ph) % 1, e = k * k * (3 - 2 * k), x0 = a[0] + (u - .5) * .3, y0 = .1 + v * .5; out.set([x0 + (s[0] + (v - .5) * .2 - x0) * e, y0 + (.3 - y0) * e + Math.sin(Math.PI * k) * (.34 + .12 * w), a[1] - .05 + (s[1] + (u - .5) * .2 - a[1]) * e, 2], i * 4); } } };
}

function driver() {
  const S = .29, X = (i) => -1.45 + i * S, Z = (j) => -.87 + j * S, M = 9000, b = bed(5);
  const route = (nodes, o, y) => along(nodes.map(([i, j]) => [X(i) + o, y, Z(j) + o]));
  const one = route([[0, 5], [3, 5], [3, 3], [6, 3], [6, 1], [10, 1]], -.012, .1), two = route([[0, 5], [2, 5], [2, 2], [7, 2], [7, 1], [10, 1]], .016, .1);
  const who = Array.from({ length: M }, () => [b.rnd(), (b.rnd() - .5) * .022, (b.rnd() - .5) * .022, b.rnd()]);
  b.many(M, () => [0, 0, 0, 1]);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) { const h = .015 + b.rnd() ** 3 * .085; b.many(950, box(X(i) + S / 2, Z(j) + S / 2, S * .74, S * .74, h, 0, .3 + h * 2)); }
  b.rest(ground(1.7, 1.05, 0, .05));
  return { p: b.p, count: M, move(t, out) { for (let i = 0; i < M; i++) { const [u, dx, dz, w] = who[i], first = i % 2 === 0, car = w < .3, k = car ? (t * .09 + (first ? 0 : .06) + w * .12) % 1.05 : u, q = (first ? one : two)(k); out.set([q[0] + dx, q[1] + (car ? .02 + Math.abs(dx) * 2 : 0), q[2] + dz, first ? 2 : 1], i * 4); } } };
}

function olist() {
  const b = bed(7), R = 1.32, back = Math.round(GRAINS * .15); let i = 0;
  b.rest(() => { const k = i++, d = Math.sqrt((k + .5) / GRAINS), a = k * 2.399963, inner = Math.sqrt(.15), hot = k < back, y = hot ? .04 + .36 * (1 - (d / inner) ** 2) : .035 * Math.sin(d * 34) * (1 - d); return [Math.cos(a) * d * R * 1.1, y, Math.sin(a) * d * R * .86, hot ? 2 : .5 + .5 * Math.sin(d * 34 + 1)]; });
  return { p: b.p };
}

function cats(broken) {
  const b = bed(9), rows = 26; let i = 0;
  b.rest((r) => { const row = i++ % rows, z = -.9 + (row / (rows - 1)) * 1.8, x = (r() * 2 - 1) * 1.55, near = broken && Math.abs(row - 13) < 2.5, bump = near ? Math.exp(-(((x - .42) / .1) ** 2)) * (1 - Math.abs(row - 13) * .22) : 0, spike = bump * (.42 + .08 * Math.sin(x * 90)); return [x, spike + (r() - .5) * .008, z, bump > .12 ? 2 : .45 + .55 * (row / rows)]; });
  return { p: b.p, wave: 1 };
}

function sentiment() {
  const b = bed(11), M = 9000, price = (x) => .3 + .13 * x + .1 * Math.sin(x * 3.1 + .4) + .05 * Math.sin(x * 7.3) + .022 * Math.sin(x * 17), mood = (x) => Math.sin(x * 4.4 + 1.1) * .7 + Math.sin(x * 9) * .3, tone = (x, t) => (mood(x) > .62 ? 2 : t);
  const drops = Array.from({ length: M }, () => [(b.rnd() * 2 - 1) * 1.45, (b.rnd() - .5) * .62, b.rnd(), .22 + b.rnd() * .2]);
  b.many(M, () => [0, 0, 0, 1]);
  b.many(26000, (r) => { const x = (r() * 2 - 1) * 1.45; return [x, price(x), (r() - .5) * .64, tone(x, .95)]; });
  b.many(26000, (r) => { const x = (r() * 2 - 1) * 1.45, v = Math.sqrt(r()); return [x, price(x) * v, .32, tone(x, .7) > 1.5 && v > .93 ? 2 : .08 + .5 * v ** 4]; });
  b.rest(ground(1.7, .75, 0, .07));
  return { p: b.p, count: M, move(t, out) { for (let i = 0; i < M; i++) { const [x, z, ph, sp] = drops[i], u = (t * sp + ph) % 1, y0 = price(x); out.set([x, y0 + (1 - u * u) * .72, z, mood(x) > .62 ? 2 : .35 + .5 * u], i * 4); } } };
}

// A hill-and-valley surface. Two balls start at the same place: plain gradient descent, and SPGD,
// which every so often tries a handful of nearby points and moves to the lowest. Both are really
// run on this surface, so where they end up is not staged. Tap the surface for a new start.
const DIPS = [[-.95, .3, .14, .28], [-.42, -.3, .2, .27], [.18, .34, .27, .28], [.85, -.15, .3, .3], [.85, -.15, .34, 1.15], [.3, -.62, .1, .18], [-1.15, -.5, .08, .2], [1.2, .6, .08, .2]];
const loss = (x, z) => .46 + .1 * (x * x * .35 + z * z * .5) - DIPS.reduce((s, [a, c, h, w]) => s + h * Math.exp(-((x - a) ** 2 + (z - c) ** 2) / (2 * w * w * .55)), 0) + .03 * Math.sin(x * 6) * Math.cos(z * 7);
function descend(x, z, steepest, r) {
  const path = [[x, loss(x, z), z]], e = .004;
  for (let i = 0; i < 420; i++) {
    x -= ((loss(x + e, z) - loss(x - e, z)) / (2 * e)) * .018; z -= ((loss(x, z + e) - loss(x, z - e)) / (2 * e)) * .018;
    if (steepest && i % 35 === 34) { let best = [x, z]; for (let k = 0; k < 14; k++) { const a = r() * TAU, d = .62 * Math.sqrt(r()), q = [clamp(x + Math.cos(a) * d, -1.4, 1.4), clamp(z + Math.sin(a) * d, -.88, .88)]; if (loss(...q) < loss(...best)) best = q; } [x, z] = best; }
    x = clamp(x, -1.4, 1.4); z = clamp(z, -.88, .88); path.push([x, loss(x, z), z]);
  }
  return path;
}
function spgd(both) {
  const b = bed(13), M = 7200, r = b.rnd, own = Array.from({ length: M }, () => [r(), (r() - .5) * .018, (r() - .5) * .018, r() * TAU, r() * 2 - 1]);
  b.many(M, () => [0, 0, 0, 1]);
  b.rest((q) => { let x, z, y, tries = 0, off; do { x = (q() * 2 - 1) * 1.45; z = (q() * 2 - 1) * .92; y = loss(x, z); off = Math.abs(((y * 34) % 1 + 1) % 1 - .5); } while (off < .36 && q() > .1 && ++tries < 40); return [x, y, z, off < .36 ? .12 : clamp(.35 + (y - .02) * 1.5, .3, .95)]; });
  let paths, t0 = null; const start = (x, z) => { paths = [descend(x, z, false, r), descend(x, z, true, r)].map((p) => ({ at: along(p), end: p.at(-1) })); t0 = null; }; start(-1.0, .02);
  const head = [[0, 0, 0], [0, 0, 0]];
  return { p: b.p, count: M, tap(x, z) { if (Math.abs(x) < 1.42 && Math.abs(z) < .9) start(x, z); }, surface: .25, still: 9, head,
    move(t, out) { t0 ??= t; const g = 1 - (1 - clamp((t - t0) / 2.6)) ** 2; paths.forEach((p, k) => { head[k] = p.at(g); }); for (let i = 0; i < M; i++) { const [u, dx, dz, a, c] = own[i], k = both ? i % 2 : 0; if (u < .3) { const s = Math.sqrt(1 - c * c) * .042, h = head[k]; out.set([h[0] + Math.cos(a) * s, h[1] + .045 + c * .042, h[2] + Math.sin(a) * s, k ? 2 : 1], i * 4); } else { const q = paths[k].at(((u - .3) / .7) * g); out.set([q[0] + dx * .7, q[1] + .012, q[2] + dz * .7, k ? 2 : 1], i * 4); } } } };
}

function golf() {
  const b = bed(15), best = 1.2147, turf = (x, z) => .03 * Math.sin(x * 2.6 + 1) * Math.cos(z * 3.1), far = Math.max(...GOLF_RUNS.map((r) => r[1])) - best, cup = .055;
  let k = 0, o = 0;
  for (const [mb, bpb] of GOLF_RUNS) {
    const over = mb > 16, win = !over && bpb === best, a = over ? .5 + (o++ / 7) * TAU : k++ * 2.399963 + .6, d = win ? .1 : over ? 1.17 : .16 + Math.sqrt(Math.max(0, bpb - best) / far) * .74, x = win ? .1 : Math.cos(a) * d * 1.25, z = win ? .04 : Math.sin(a) * d * .82, rad = win ? .042 : .032;
    b.many(win ? 900 : 520, ball(x, turf(x, z) + rad, z, rad, win ? 2 : over ? .35 : 1));
  }
  b.many(1100, (r) => [(r() - .5) * .01, r() * .66, (r() - .5) * .01, .95]);
  b.many(2600, (r) => { const u = r(); return [u * .26, .52 + r() * .14 * (1 - u * .55) + .012 * Math.sin(u * 9), .02 * Math.sin(u * 8), 2]; });
  b.many(700, (r) => { const a = r() * TAU; return [Math.cos(a) * cup, turf(0, 0) + .004, Math.sin(a) * cup * .82, 1]; });
  b.many(3600, (r) => { const a = r() * TAU, d = 1.02 + r() * .006; return [Math.cos(a) * d * 1.25, turf(0, 0) + .005, Math.sin(a) * d * .82, .8]; });
  b.rest((r) => { let x, z, d; do { const a = r() * TAU; d = Math.sqrt(r()) * 1.28; x = Math.cos(a) * d * 1.25; z = Math.sin(a) * d * .82; } while (d < .07); const stripe = Math.sin(x * 21) > 0; return [x, turf(x, z), z, d < 1.02 ? (stripe ? .3 : .17) : .07]; });
  return { p: b.p };
}

function github() {
  const b = bed(17), total = GH_STRATA.reduce((s, g) => s + g.size, 0), gap = .05, width = 2.85 - gap * 6; let x = -1.425;
  const spans = GH_STRATA.map((g) => { const w = (g.size / total) * width, s = { ...g, x, w }; x += w + gap; return s; });
  // the 16,000 sampled IDs out of 261.7M come to 4.6 of these grains
  for (const [i, z] of [[1, .1], [2, -.12], [3, .16], [4, -.05], [5, .08]]) b.many(1, () => [spans[i].x + spans[i].w * .5, .47, z, 3]);
  let left = GRAINS - 5; spans.forEach((s, i) => { const n = i === 6 ? left : Math.round((s.size / total) * (GRAINS - 5)); left -= n; b.many(n, (r) => { const u = r(), z = r() * 2 - 1, real = r() < s.p, top = .3 * (1 - z * z) ** .7 * (.75 + .25 * Math.sin(Math.PI * u)); return real ? [s.x + u * s.w, .1 + top, z * .55, .4 + .6 * top / .3] : [s.x + u * s.w, -.2, z * .72, .16]; }); });
  return { p: b.rest(ground(1, 1)) };
}


// ---------- scenes for single steps of a story ----------

function paper() {
  const b = bed(21);
  for (const [cx, cz, sheets, first] of [[-.42, 0, 46, 9000], [.5, .12, 24, 9000]]) for (let i = 0; i < sheets; i++) {
    const y = i * .02, a = (b.rnd() - .5) * .22, ox = (b.rnd() - .5) * .05, c = Math.cos(a), s = Math.sin(a), top = i === sheets - 1, on = (u, v, t) => [cx + ox + u * c - v * s, y, cz + u * s + v * c, t];
    b.many(620, (r) => { const e = (r() * 4) | 0, k = r() - .5; return on(e < 2 ? (e - .5) * .72 : k * .72, e < 2 ? k * .96 : (e - 2.5) * .96, e === 3 ? .95 : .55); });
    if (top) { b.many(first * .7, (r) => { const l = (r() * 14) | 0; return on(-.28 + r() * (l === 0 ? .3 : l % 5 === 4 ? .26 : .54), -.38 + l * .055 + (r() - .5) * (l ? .014 : .028), 1); }); b.many(first * .4, (r) => on((r() - .5) * .72, (r() - .5) * .96, .3)); }
  }
  return { p: b.rest(ground(1.5, 1)) };
}

function screen() {
  const M = 1700, b = bed(22), S = (u, v, t) => [-.62 + u * 1.7, .12 + v * 1.02, 0, t], stops = [[.36, .7], [.62, .7], [.36, .42], [.84, .16]], own = Array.from({ length: M }, () => [b.rnd(), b.rnd()]);
  b.many(M, () => [0, 0, 0, 2]);
  b.many(9000, (r) => { const e = (r() * 4) | 0, k = r(); return e < 2 ? S(e, k, 1) : S(k, e - 2, 1); });
  b.many(3000, (r) => S(r(), .92, .8)); b.many(3000, (r) => S(.24, r() * .92, .6));
  b.many(5000, (r) => { const l = (r() * 6) | 0; return S(.05 + r() * (l % 2 ? .1 : .14), .8 - l * .11 + (r() - .5) * .02, .7); });
  for (const [u, v] of stops.slice(0, 3)) { b.many(3600, (r) => { const e = (r() * 4) | 0, k = r() - .5; return S(u + (e < 2 ? (e - .5) * .2 : k * .2), v + (e < 2 ? k * .16 : (e - 2.5) * .16), .75); }); b.many(1800, (r) => S(u - .07 + r() * .12, v + ((r() * 2) | 0) * .045 - .02 + (r() - .5) * .012, .9)); }
  b.many(4200, (r) => S(.84 + (r() - .5) * .18, .16 + (r() - .5) * .1, .95));
  b.many(9000, (r) => S(r(), r(), .1));
  for (const [cx, cz] of [[-1.12, .3], [-.92, .12]]) { b.many(5000, (r) => { const l = (r() * 10) | 0; return [cx - .15 + r() * (l % 4 === 3 ? .16 : .3), .62 - l * .055 + (r() - .5) * .014, cz, 1]; }); b.many(1800, (r) => { const e = (r() * 4) | 0, k = r() - .5; return [cx + (e < 2 ? (e - .5) * .42 : k * .42), .38 + (e < 2 ? k * .64 : (e - 2.5) * .64), cz, .9]; }); }
  const base = b.rest(ground(1.6, .8, 0, .07));
  return { p: base, count: M, move(t, out) { const c = t / 1.5, i = Math.floor(c), f = smooth(0, .6, c - i), A = stops[i % 4], B = stops[(i + 1) % 4], u = A[0] + (B[0] - A[0]) * f, v = A[1] + (B[1] - A[1]) * f, press = Math.max(0, 1 - Math.abs(c - i - .72) * 9); for (let k = 0; k < M; k++) { let [x, y] = own[k]; if (k < 1250) { if (x + y > 1) { x = 1 - x; y = 1 - y; } const q = S(u, v, 2), z = 1 - press * .2; out.set([q[0] + (x * .15 + y * .02) * z, q[1] - (y * .2 + x * .13) * z, .05, 2], k * 4); } else { const a = x * TAU, q = S(u, v, 2), rr = .015 + press * .08; out.set([q[0] + Math.cos(a) * rr, q[1] + Math.sin(a) * rr, .04, 2], k * 4); } } } };
}

// Account numbers in rows, with real gaps: each range loses the share that turned out empty.
function numbers() {
  const b = bed(23), cols = 310, rows = Math.ceil(GRAINS / cols), total = GH_STRATA.reduce((s, g) => s + g.size, 0); let i = 0;
  return { p: b.rest((r) => { const k = i++, c = k % cols, w = (k / cols) | 0, id = (k / GRAINS) * total, g = GH_STRATA.find((q) => id < q.start + q.size) || GH_STRATA.at(-1), real = r() < g.p, x = (c / (cols - 1) - .5) * 2.7, z = (w / (rows - 1) - .5) * 2.1, y = .05 * Math.sin(x * 3) * Math.cos(z * 2.4); return real ? [x, y, z, .6 + .4 * Math.sin(x * 3 + 1)] : [x + (r() - .5) * .02, y - .3 - r() * .06, z, .12]; }) };
}

// Finding the newest account the way the project does: doubling steps until a number is missing,
// then halving the gap. The edge sits at 11.3 on a made-up scale of 0 to 16.
const EDGE = 11.3, PROBES = [1, 2, 4, 8, 16, 12, 10, 11, 11.5, 11.25];
function search() {
  const b = bed(24), X = (v) => -1.12 + (v / 16) * 2.24, M = 7600, H = .26, rad = .055, per = 420, fixed = Array.from({ length: M }, () => [b.rnd() * TAU, b.rnd() * 2 - 1, b.rnd()]), here = [0, 0, 0], state = { halving: false };
  const floor = (v) => (v <= EDGE ? H : 0);
  b.many(M, () => [0, 0, 0, 0]);
  b.many(30000, (r) => { const v = r() * EDGE; return [X(v), H, (r() - .5) * .9, .5 + .3 * Math.sin(v * 9)]; });
  b.many(13000, (r) => { const v = r() * EDGE; return [X(v), r() * H, .45, .2]; });
  b.many(5500, (r) => [X(EDGE), r() * H, (r() - .5) * .9, 1]);
  b.many(10000, (r) => [X(EDGE + r() * (16.6 - EDGE)), 0, (r() - .5) * .9, .14]);
  const p = b.rest(ground(1.6, .9, -.02, .05));
  return { p, count: M, here, state, still: 9.4, move(t, out) {
    const c = (t * 1.05) % (PROBES.length + 2.5), i = Math.min(PROBES.length - 1, Math.floor(c)), f = smooth(0, .55, c - i), from = i ? PROBES[i - 1] : 0, v = from + (PROBES[i] - from) * f, done = i + (c - i > .55 ? 1 : 0); state.halving = i > 4;
    let lo = 0, hi = 16; for (let k = 0; k < done; k++) { if (PROBES[k] <= EDGE) lo = Math.max(lo, PROBES[k]); else hi = Math.min(hi, PROBES[k]); }
    const y = floor(from) + (floor(PROBES[i]) - floor(from)) * f + Math.sin(Math.PI * f) * (.16 + Math.abs(PROBES[i] - from) * .03) + rad; here[0] = X(v); here[1] = y; here[2] = .1;
    for (let k = 0; k < M; k++) { const [a, q, w] = fixed[k], s = Math.sqrt(1 - q * q), slot = (k / per) | 0; if (k < PROBES.length * per) { const on = slot < done - (slot === i ? 0 : 0) && slot < done, u = PROBES[slot], hit = u <= EDGE, rr = on ? .032 : 0; out.set([X(u) + Math.cos(a) * s * rr, floor(u) + .034 + q * rr, .1 + Math.sin(a) * s * rr, on ? (hit ? 1 : .4) : .1], k * 4); } else if (k < PROBES.length * per + 1700) out.set([here[0] + Math.cos(a) * s * rad, here[1] + q * rad, .1 + Math.sin(a) * s * rad, 2], k * 4); else { const right = k % 2, e = state.halving ? (right ? hi : lo) : (right ? 16.4 : 0); out.set([X(e), floor(e) + w * .34, -.45 + (q * .5 + .5) * .012, state.halving ? 1 : .15], k * 4); } }
  } };
}

// a word standing in the sand
function word(text, lit) {
  const b = bed(25), c = document.createElement("canvas"); c.width = 900; c.height = 300; const g = c.getContext("2d", { willReadFrequently: true }); g.font = '700 250px Geologica, sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 450, 160, 860); const d = g.getImageData(0, 0, 900, 300).data, on = []; for (let i = 3, k = 0; i < d.length; i += 4, k++) if (d[i] > 120) on.push(k);
  b.many(Math.round(GRAINS * lit), (r) => { const k = on[(r() * on.length) | 0], x = ((k % 900) + r() - 450) / 380, y = (300 - ((k / 900) | 0) - r()) / 380, deep = r(); return [x, y - .12, deep < .55 ? .1 : .1 - r() * .2, deep < .55 ? 1 : .3]; });
  return { p: b.rest(ground(1.6, .9, -.02, .3)) };
}

function pairs(values, low, high) {
  const b = bed(26); values.forEach(([a, c], i) => { const x = (i - 1) * .82; b.many(9500, box(x - .17, 0, .28, .4, a * low, 0, .7)); b.many(9500, (r) => { const q = box(x + .17, 0, .28, .4, c * high, 0, .8)(r); q[3] = q[3] > .7 ? 2 : 1.35 + q[3] * .8; return q; }); });
  return { p: b.rest(ground(1.6, .8)) };
}

function layers() {
  const b = bed(27), w = 1.02, h = 1.06, e = [-1, 1];
  for (const i of e) for (const j of e) { b.many(1300, (r) => [(r() - .5) * w, .01 + (i > 0 ? h : 0), j * w / 2, 1]); b.many(1300, (r) => [j * w / 2, .01 + (i > 0 ? h : 0), (r() - .5) * w, 1]); b.many(1300, (r) => [i * w / 2, r() * h, j * w / 2, 1]); }
  for (let k = 0; k < 9; k++) b.many(5600, (r) => { const q = box(0, 0, .8, .8, .055, .05 + k * .112, .85)(r); if (k === 8) q[3] = 1 + q[3]; return q; });
  return { p: b.rest(ground(1.3, .95)) };
}

// each cluster is one driver's trips, on the surface of a ball (the model's own space has 128
// directions; this is the idea in three)
function closeness() {
  const b = bed(28), R = .82, r0 = b.rnd, dir = () => { const a = r0() * TAU, c = r0() * 2 - 1, s = Math.sqrt(1 - c * c); return [Math.cos(a) * s, c, Math.sin(a) * s]; }, at = (d, k = 1) => { const l = Math.hypot(...d); return [d[0] / l * R * k, .86 + d[1] / l * R * k, d[2] / l * R * k]; };
  const heart = [[.22, .3, .93], ...Array.from({ length: 54 }, dir)], g = (r) => (r() + r() + r() - 1.5) * .15;
  for (const [i, h] of heart.entries()) b.many(1050, (r) => [...at(h.map((v) => v + g(r)), 1), i ? .35 + .65 * Math.max(0, h[2]) : 1]);
  for (const o of [[-.05, .03], [.06, -.03]]) { const q = at([heart[0][0] + o[0], heart[0][1] + o[1], heart[0][2]], 1.04); b.many(800, ball(...q, .042, 2)); }
  { const q = at([-.75, -.05, .66], 1.04); b.many(800, ball(...q, .042, 1)); }
  return { p: b.rest(ground(1.2, .8)) };
}

function hundred(right) {
  const b = bed(29), miss = new Set(); while (miss.size < 100 - right) miss.add((b.rnd() * 100) | 0);
  for (let i = 0; i < 100; i++) { const x = ((i % 10) - 4.5) * .2, z = (((i / 10) | 0) - 4.5) * .2, no = miss.has(i); b.many(680, box(x, z, .15, .15, no ? .015 : .1, 0, no ? .22 : .9)); }
  return { p: b.rest(ground(1.4, 1.2, -.01, .06)) };
}

function crowd() { const b = bed(30); return { p: b.rest((r) => { const a = r() * TAU, d = Math.sqrt(r()), x = Math.cos(a) * d * 1.25, z = Math.sin(a) * d * 1.05; return [x, .1 * Math.sin(x * 4 + 1) * Math.cos(z * 3.4) + r() * .02, z, .3 + r() * .7]; }) }; }
function groups() { const b = bed(31); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + .3, cx = Math.cos(a) * .8, cz = Math.sin(a) * .68; b.many(12000, (r) => { const t = r() * TAU, d = Math.sqrt(r()), y = .34 * (1 - d * d); return [cx + Math.cos(t) * d * .34, y, cz + Math.sin(t) * d * .32, .35 + .65 * (y / .34)]; }); } return { p: b.rest(ground(1.4, 1.15, 0, .12)) }; }

// Candles standing in the sand; the prices are made up.
function candles() {
  const b = bed(32), N = 22; let last = .3;
  for (let i = 0; i < N; i++) { const x = (i / (N - 1) - .5) * 2.6, open = last, close = clamp(open + (b.rnd() - .46) * .26 + .05 * Math.sin(i * .8), .12, .72), lo = Math.min(open, close), h = Math.max(.02, Math.abs(close - open)), up = close > open, top = lo + h + b.rnd() * .1, foot = lo - b.rnd() * .1; last = close;
    b.many(1500, (r) => { const q = box(x, 0, .078, .078, h, lo, up ? 1 : .5)(r); if (up) q[3] = 1 + q[3] * .9; return q; }); b.many(260, (r) => [x + (r() - .5) * .008, foot + r() * (top - foot), (r() - .5) * .008, up ? 1.7 : .7]); b.many(220, (r) => [x + (r() - .5) * .09, .002, (r() - .5) * .09, .04]); }
  return { p: b.rest(ground(1.7, .8)) };
}

// The live week's 57 decisions: the rule held 41, the model held 4 of the 16 it was asked about,
// and 12 became trades. Every ball rolls in from the left and stops where its decision stopped.
const GATES = [-.12, .62];
function decisions() {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, b = bed(33), per = 150, M = 57 * per, balls = [], rad = .043;
  for (const [n, cols, x0, tone] of [[41, 7, -.98, .55], [4, 1, .25, 1], [12, 3, .86, 2]]) for (let i = 0; i < n; i++) { const rows = Math.ceil(n / cols), c = i % cols, w = (i / cols) | 0; balls.push({ x: x0 + c * .115, z: (w - (rows - 1) / 2) * .16, tone }); }
  const order = balls.map((_, i) => i).sort(() => b.rnd() - .5); order.forEach((ball, i) => { balls[ball].at = (i / 57) * 3.2; });
  const own = Array.from({ length: M }, () => [b.rnd() * TAU, b.rnd() * 2 - 1]);
  let t0 = 0, seen = -9; // starts over whenever the scene is opened again
  b.many(M, () => [0, 0, 0, 0]);
  for (const x of GATES) for (const side of [-1, 1]) b.many(3600, box(x, side * .47, .035, .56, .2, 0, .8));
  b.many(26000, (r) => [(r() - .5) * 3, 0, (r() - .5) * 1.6, .12 + r() * .1]);
  return { p: b.rest(ground(1.75, .95, -.01, .06)), count: M, still: 9, move(t, out) {
    if (t - seen > .3) t0 = calm ? t - 9 : t; seen = t; const c = (t - t0) % 18; for (let i = 0; i < 57; i++) { const q = balls[i], u = clamp((c - q.at) / 2), e = 1 - (1 - u) ** 3, gone = smooth(17.3, 18, c), x = -1.75 + (q.x + 1.75) * e, squeeze = Math.max(...GATES.map((g) => Math.exp(-(((x - g) / .2) ** 2)))) * (e < .98 ? 1 : 0), z = q.z * (1 - .65 * squeeze), y = rad - gone * .16; for (let k = 0; k < per; k++) { const [a, v] = own[i * per + k], s = Math.sqrt(1 - v * v); out.set([x + Math.cos(a) * s * rad, y + v * rad, z + Math.sin(a) * s * rad, u <= 0 ? .1 : q.tone > 1.5 ? q.tone : q.tone * (.6 + .4 * v)], (i * per + k) * 4); } }
  } };
}

// 1,997 tries, one post each; the 99 that became trades stand up.
function tries() {
  const b = bed(34), N = 1997, cols = 57, hit = new Set(); while (hit.size < 99) hit.add((b.rnd() * N) | 0);
  for (let i = 0; i < N; i++) { const x = ((i % cols) / (cols - 1) - .5) * 2.6, z = (((i / cols) | 0) / 35 - .5) * 1.65, on = hit.has(i); b.many(on ? 150 : 24, (r) => { const q = box(x, z, .027, .027, on ? .15 : .012, 0, on ? 1 : .42)(r); if (on) q[3] = 1 + q[3]; return q; }); }
  return { p: b.rest(ground(1.65, 1.1, -.01, .05)) };
}

// How far the paper account was from its start at each close (TAPE_WEEK, in percent), hung from a line.
const START = .86, DROP = .23, DAY = (i) => (i - 2) * .5;
function week() {
  const b = bed(35);
  b.many(7000, (r) => [(r() - .5) * 2.7, START + (r() - .5) * .012, (r() - .5) * .3, .95]);
  TAPE_WEEK.forEach(([, v], i) => { const h = Math.max(.014, -v * DROP), end = i === 4; b.many(1500 + h * 9500, (r) => { const q = box(DAY(i), 0, .3, .26, h, START - h, 1)(r); q[3] = end ? 1.25 + q[3] * .75 : .35 + q[3] * .6; return q; }); });
  return { p: b.rest(ground(1.65, .85)) };
}

// A page of text with one line that is really an instruction.
function planted() {
  const M = 2600, b = bed(36), on = (u, v, t, up = 0) => [(u - .5) * 1.15, .06 + v * 1.12, -(v - .5) * .16 + up, t], rows = Array.from({ length: 13 }, (_, i) => (i === 0 ? .42 : i % 5 === 4 ? .5 : .74 + b.rnd() * .08)), own = Array.from({ length: M }, () => [b.rnd(), b.rnd() - .5, b.rnd()]);
  b.many(M, () => [0, 0, 0, 2]);
  b.many(38000, (r) => { let i; do { i = (r() * 13) | 0; } while (i === 8); return on(.1 + r() * rows[i], .92 - i * .068 + (r() - .5) * (i ? .02 : .036), .95); });
  b.many(6000, (r) => { const s = (r() * 4) | 0, u = r(); return on(s < 2 ? s : u, s < 2 ? u : s - 2, .9); });
  b.many(9000, (r) => on(r(), r(), .16));
  return { p: b.rest(ground(1.5, .8)), count: M, still: 2, move(t, out) { const lift = .05 + .035 * Math.sin(t * 1.7); for (let i = 0; i < M; i++) { const [u, v, w] = own[i]; out.set(on(.1 + u * .78, .92 - 8 * .068 + v * .026, 1.75 + .25 * w, lift), i * 4); } } };
}

// The same curve stored with fewer and fewer levels: 256, 16 and 2 of them.
function levels() {
  const b = bed(37), H = .66;
  [256, 16, 2].forEach((n, i) => { const cx = (i - 1) * .96, f = (u) => { const v = clamp(.5 + .36 * Math.sin(u * 7.4 - .6) + .13 * Math.sin(u * 15 + 1)); return .06 + Math.round(v * (n - 1)) / (n - 1) * H; };
    b.many(8000, (r) => { const u = r(); return [cx + (u - .5) * .82, f(u), (r() - .5) * .34, i === 2 ? 1.9 : .95]; });
    b.many(9000, (r) => { const u = r(), y = r(); return [cx + (u - .5) * .82, f(u) * y, .17, (i === 2 ? .75 : .22) + .35 * y ** 4]; }); });
  return { p: b.rest(ground(1.65, 1.1, 0, .06)) };
}

// Two boards of 120 tests each; the raised tiles are the ones where the request was followed.
function boards(left, right, bad) {
  const b = bed(38);
  [left, right].forEach((n, side) => { const hit = new Set(); while (hit.size < n) hit.add((b.rnd() * 120) | 0);
    for (let i = 0; i < 120; i++) { const x = (side ? .76 : -.76) + ((i % 10) - 4.5) * .125, z = (((i / 10) | 0) - 5.5) * .125, on = hit.has(i); b.many(on ? 300 : 210, (r) => { const q = box(x, z, .095, .095, on ? .13 : .012, 0, on ? 1 : .3)(r); if (on && bad) q[3] = 1 + q[3]; return q; }); } });
  return { p: b.rest(ground(1.7, 1.15, -.01, .05)) };
}

// ---------- the steps ----------

// One entry per step of each story in content.js: the sand (steps that share a scene only move
// the camera), where to look, how steeply, how much of the scene to fit across, and the labels.
const share = (fn) => { let s; return () => (s ??= fn()); };
const view = (make, span, rise, look, yaw = 0, labels = []) => ({ make: share(make), span, rise, look, yaw, labels });
const same = (step, span, rise, look, yaw = 0, labels = []) => ({ ...step, span, rise, look, yaw, labels });
const town = view(driver, 2.35, .86, [-.25, 0, 0], -.25, [["One trip", [-.6, .14, .39]], ["Another trip", [-.29, .14, -.37]]]);
const arch = view(github, 2.7, .5, [0, .08, 0], -.42, [["Real accounts", [-.98, .5, .1]], ["My whole sample", [.42, .58, .1]], ["Empty numbers", [.55, -.2, .7]]]);
const green = view(golf, 2.75, .72, [0, .06, 0], .15, [["Over 16 MB, out of bounds", [.9, .08, .7]]]);
const market = view(sentiment, 1.5, .28, [-.75, .52, 0], .3, [["Good news", [-1.12, 1.02, 0]]]);
const waves = view(() => cats(true), 2.3, .55, [.1, .06, 0], -.2, [["Flagged", [.42, .56, 0]]]);
export const SCENES = {
  manava: [
    view(paper, 2.1, .5, [.03, .36, 0], .35, [["All this, by hand", [-.42, 1.02, 0]]]),
    view(screen, 2.55, .2, [-.08, .56, 0], -.22, [["Drafted by agents", [-1.0, .8, .2]], ["An agent running the tests", [.25, 1.24, 0]]]),
    view(manava, 2.0, .5, [.72, .2, 0], -.3, [["Four client sites", [1.08, .55, 0]]]),
  ],
  tapereader: [
    view(candles, 3.0, .3, [-.04, .32, 0], -.2),
    view(decisions, 2.95, .74, [0, .04, 0], -.12, [["41 held by the rule", [-.66, .16, -.62]], ["4 held by the model", [.25, .02, .84]], ["12 trades", [.98, .16, -.5]]]),
    view(tries, 2.95, .72, [0, .02, 0], .16, [["Each raised one is a trade", [.1, .22, -.86]]]),
    view(week, 3.05, .2, [0, .5, 0], -.2, [["Where it started", [-.98, START + .06, 0]], ["Friday, 1.4% down", [DAY(4) - .05, START + .06, 0]]]),
  ],
  secalign: [
    view(planted, 2.3, .2, [.2, .6, 0], .32, [["Hidden instruction", [.95, .54, .1]]]),
    view(levels, 3.1, .36, [0, .28, 0], -.12, [["8 bits", [-.96, .84, 0]], ["4 bits", [0, .84, 0]], ["1 bit", [.96, .84, 0]]]),
    view(() => boards(48, 2, true), 3.0, .82, [0, 0, 0], .16, [["No training, 48 of 120", [-.76, .2, -.74]], ["4 bits, 2 of 120", [.76, .2, -.74]]]),
    view(() => boards(98, 1, false), 3.0, .82, [0, 0, 0], .16, [["4 bits, 98 of 120 worked", [-.76, .2, -.74]], ["1 bit, 1 of 120", [.76, .2, -.74]]]),
  ],
  "github-estimator": [
    view(numbers, 1.15, .8, [0, -.04, .1], .3, [["A real account", [-.12, .08, .2]], ["Nobody here", [.2, -.24, .32]]]),
    view(search, 2.5, .42, [0, .2, 0], -.12, [[(s) => (s.state.halving ? "Halving the gap" : "Jumping ahead"), (s) => [s.here[0], s.here[1] + .1, .1]], ["Newest account", [-1.12 + (EDGE / 16) * 2.24, -.02, .75]]]),
    arch,
    view(() => word("214M", .818), 2.5, .16, [0, .3, 0], .28, [["Empty numbers, left on the floor", [.2, -.02, .82]]]),
  ],
  spgd: [
    view(() => spgd(false), 1.7, .66, [-.62, .24, .05], .3, [["Stuck", (s) => lift(s.head[0])]]),
    view(() => spgd(true), 2.75, .78, [0, .2, 0], 0, [["Plain descent", (s) => lift(s.head[0])], ["SPGD", (s) => lift(s.head[1], Math.hypot(s.head[1][0] - s.head[0][0], s.head[1][2] - s.head[0][2]) < .5 ? .3 : .13)]]),
    view(() => pairs([[.8045, .8487], [.8265, .8379], [.7387, .7964]], 1, 1), 2.7, .36, [0, .42, 0], -.3, [["Random spot, 80.5%", [-.99, .85, 0]], ["Best spot, 84.9%", [-.62, 1.0, 0]]]),
  ],
  "param-golf": [
    view(layers, 2.0, .42, [0, .5, 0], .55, [["16 MB, and not a byte more", [0, 1.16, 0]]]),
    green,
    same(green, 1.2, .62, [.02, .16, 0], -.3, [["My best run", [.13, .14, .04]]]),
  ],
  "driver-verif": [
    town,
    view(closeness, 2.05, .16, [0, .84, 0], 0, [["Two trips, same driver", [.2, 1.24, .82]], ["Someone else", [-.62, .92, .5]]]),
    view(() => hundred(89), 2.95, .8, [0, 0, 0], .45, []),
  ],
  olist: [
    view(crowd, 2.5, .62, [0, 0, 0], .2),
    view(groups, 2.5, .74, [0, .04, 0], 0),
    view(olist, 2.45, .66, [0, .06, 0], 0, [["15% came back", [0, .46, 0]], ["85% bought once", [.72, .08, .62]]]),
  ],
  cats: [view(() => cats(false), 2.0, .5, [0, 0, 0], .3), waves, same(waves, 1.15, .42, [.38, .14, 0], .35, [["Something’s off here", [.42, .56, 0]]])],
  sentiment: [market, same(market, 2.75, .32, [0, .44, 0], -.12, [["Headlines", [-.9, 1.12, 0]], ["Price", [1.05, .62, .1]]]), same(market, 1.7, .5, [.35, .42, 0], -.6)],
};
function lift(p, by = .13) { return [p[0], p[1] + by, p[2]]; }
