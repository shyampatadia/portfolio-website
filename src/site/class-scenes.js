// The small live drawings on the Education page, one idea per class. A scene is a function that
// returns { draw(g, w, h, t, C, p), tap(t, p, w, h), size(w, h) }, in CSS pixels, so the same
// drawing fits a wide card or a narrow one. `p` is the pointer; when nobody is touching the
// drawing it wanders by itself (p.on is false). All data here is made up, and the page says so.
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
const dot = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); };
const stroke = (g, pts, colour, lw = 1.5) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.strokeStyle = colour; g.lineWidth = lw; g.lineJoin = g.lineCap = "round"; g.stroke(); };
const say = (g, text, x, y, fill, { size = 13, weight = 600, align = "left" } = {}) => { g.font = `${weight} ${size}px Geologica, system-ui, sans-serif`; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillStyle = fill; g.fillText(text, x, y); };

// Introduction to data science: a line through scattered points, pulled by one more point.
export function fit() {
  const r = seeded(4), pts = Array.from({ length: 30 }, (_, i) => { const x = (i + .5) / 30; return [x, clamp(.24 + .5 * x + normal(r) * .1, .05, .95)]; });
  return { draw(g, w, h, t, C, p) {
    const m = 18, X = (v) => m + v * (w - 2 * m), Y = (v) => h - m - v * (h - 2 * m), px = clamp((p.x - m) / (w - 2 * m)), py = clamp((h - m - p.y) / (h - 2 * m)), W = 9;
    let n = W, sx = px * W, sy = py * W, xx = px * px * W, xy = px * py * W;
    for (const [x, y] of pts) { n++; sx += x; sy += y; xx += x * x; xy += x * y; }
    const b = (n * xy - sx * sy) / (n * xx - sx * sx), a = (sy - b * sx) / n;
    for (const [x, y] of pts) stroke(g, [[X(x), Y(y)], [X(x), Y(a + b * x)]], C.line, 1);
    for (const [x, y] of pts) dot(g, X(x), Y(y), 3.4, C.sage);
    stroke(g, [[X(-.03), Y(a - .03 * b)], [X(1.03), Y(a + 1.03 * b)]], C.ink, 2.6);
    dot(g, X(px), Y(py), 13, C.soft); dot(g, X(px), Y(py), 6, C.ember);
  } };
}

// Statistical methods: k-means, for real. Six centres move to the middle of the points nearest them.
export function groups() {
  const r = seeded(21), K = 6, mids = [[.14, .3], [.35, .72], [.44, .24], [.62, .62], [.77, .24], [.89, .7]];
  const pts = Array.from({ length: 330 }, (_, i) => { const m = mids[i % K]; return [clamp(m[0] + normal(r) * .045, .02, .98), clamp(m[1] + normal(r) * .095, .05, .95)]; });
  let at, to, near = pts.map(() => 0), next = 0, began = 0;
  const restart = (t) => { at = mids.map((m) => [mix(m[0], .5, .6) + normal(r) * .04, mix(m[1], .5, .55) + normal(r) * .05]); to = at.map((c) => [...c]); began = t; next = t + 1; };
  restart(0);
  return { tap(t) { restart(t); }, draw(g, w, h, t, C, p) {
    const m = 14, X = (v) => m + v * (w - 2 * m), Y = (v) => m + v * (h - 2 * m), D = (a, b) => ((a[0] - b[0]) * w) ** 2 + ((a[1] - b[1]) * h) ** 2;
    if (t - began > 9 && !p.on) restart(t);
    if (t > next) {
      next = t + .55; const sum = to.map(() => [0, 0, 0]);
      pts.forEach((q, i) => { const s = sum[near[i]]; s[0] += q[0]; s[1] += q[1]; s[2]++; });
      sum.forEach((s, i) => { if (s[2]) to[i] = [s[0] / s[2], s[1] / s[2]]; });
    }
    let held = -1; if (p.on) { const q = [(p.x - m) / (w - 2 * m), (p.y - m) / (h - 2 * m)]; held = at.reduce((b, c, i) => D(c, q) < D(at[b], q) ? i : b, 0); at[held] = [mix(at[held][0], q[0], .3), mix(at[held][1], q[1], .3)]; }
    at.forEach((c, i) => { if (i !== held) at[i] = [mix(c[0], to[i][0], .1), mix(c[1], to[i][1], .1)]; });
    pts.forEach((q, i) => { let b = 0; for (let k = 1; k < K; k++) if (D(q, at[k]) < D(q, at[b])) b = k; near[i] = b; });
    g.globalAlpha = .55; pts.forEach((q, i) => { const c = at[near[i]]; stroke(g, [[X(q[0]), Y(q[1])], [X(c[0]), Y(c[1])]], near[i] === held ? C.ember : C.line, .8); }); g.globalAlpha = 1;
    pts.forEach((q, i) => dot(g, X(q[0]), Y(q[1]), 2.7, near[i] === held ? C.ember : C.sage));
    at.forEach((c, i) => { dot(g, X(c[0]), Y(c[1]), 9, C.paper); dot(g, X(c[0]), Y(c[1]), 6.5, i === held ? C.ember : C.ink); });
  } };
}

// Business applications: contacting more customers pays, until it doesn't.
export function payoff() {
  const f = (x) => 1.32 * (1 - Math.exp(-4.4 * x)) - 1.02 * x; let best = 0; for (let x = 0; x <= 1; x += .01) if (f(x) > f(best)) best = x;
  return { draw(g, w, h, t, C, p) {
    const m = 18, base = h - 30, X = (v) => m + v * (w - 2 * m), Y = (v) => base - v / f(best) * (base - 52), x = clamp((p.x - m) / (w - 2 * m)), curve = Array.from({ length: 61 }, (_, i) => [X(i / 60), Y(f(i / 60))]);
    const upto = [...curve.filter(([q]) => q < X(x)), [X(x), Y(f(x))]];
    g.beginPath(); g.moveTo(X(0), base); upto.forEach((q) => g.lineTo(...q)); g.lineTo(X(x), base); g.closePath(); g.fillStyle = C.soft; g.fill();
    stroke(g, [[m, base], [w - m, base]], C.line, 1.2); stroke(g, curve, C.sage, 2.4); stroke(g, upto, C.ember, 3);
    stroke(g, [[X(best), Y(f(best))], [X(best), base]], C.line, 1.2); say(g, "Best", X(best), Y(f(best)) - 14, C.ink, { align: "center" });
    dot(g, X(x), Y(f(x)), 11, C.soft); dot(g, X(x), Y(f(x)), 6, C.ember);
    say(g, `Contact ${Math.round(x * 100)}% of customers`, m, h - 9, C.ink);
  } };
}

// Big data management: the same pile of work, split over more machines.
export function split() {
  const N = 48, ways = [2, 3, 4, 6, 8], pos = Array.from({ length: N }, () => null); let n = 4, began = 0;
  return { draw(g, w, h, t, C, p) {
    const m = 18, want = ways[Math.min(ways.length - 1, Math.floor(clamp((p.x - m) / (w - 2 * m)) * ways.length))]; if (want !== n) { n = want; began = t; }
    const per = N / n, top = 14, room = h - 46 - top, lane = room / n, step = Math.min(24, lane, (w - 2 * m) / per), s = step - 3, done = (t - began) * 4.4 - 1; if (done > per + 7) began = t;
    for (let i = 0; i < N; i++) {
      const row = i % n, col = (i / n) | 0, x = m + col * step, y = top + (row + .5) * lane - s / 2, q = pos[i] ??= [x, y]; q[0] = mix(q[0], x, .16); q[1] = mix(q[1], y, .16);
      const on = clamp(done - col); g.beginPath(); g.roundRect(q[0], q[1], s, s, 2.5); g.fillStyle = C.line; g.fill(); if (on > 0) { g.globalAlpha = on; g.fillStyle = done - col < 1.6 ? C.ember : C.ink; g.fill(); g.globalAlpha = 1; }
    }
    say(g, `${n} machines`, m, h - 9, C.ink); say(g, done >= per ? "Done" : `${Math.round(clamp(done / per) * 100)}%`, w - m, h - 9, done >= per ? C.emberInk : C.muted, { align: "right" });
  } };
}

// Big data analytics: count a small part, estimate the whole. Every estimate lands on the scale below.
export function sample() {
  const SHARE = .3; let pts = [], truth = 0, marks = [], next = 0;
  return { size(w, h) {
    const r = seeded(9), s = 11; pts = []; marks = []; for (let y = 12; y < h - 84; y += s) for (let x = 14; x < w - 10; x += s) pts.push([x + (r() - .5) * 6, y + (r() - .5) * 6, r() < SHARE]);
    truth = pts.filter((q) => q[2]).length / pts.length;
  }, draw(g, w, h, t, C, p) {
    const bottom = h - 84, R = Math.max(8, Math.min(52, bottom * .32)), cx = clamp(p.x, R + 6, w - R - 6), cy = clamp(p.y, R + 4, bottom - R + 2); let n = 0, k = 0;
    for (const [x, y, yes] of pts) { const inside = (x - cx) ** 2 + (y - cy) ** 2 < R * R; if (inside) { n++; if (yes) k++; } g.globalAlpha = inside ? 1 : .42; dot(g, x, y, inside ? 3.6 : 2.3, yes ? C.ember : C.sage); } g.globalAlpha = 1;
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke();
    const guess = n ? k / n : 0, m = 14, base = h - 28, X = (v) => m + clamp(v / .6) * (w - 2 * m);
    if (t > next) { next = t + .3; marks.push([Math.round(guess * 50) / 50, t]); if (marks.length > 70) marks.shift(); }
    stroke(g, [[m, base], [w - m, base]], C.line, 1.2); const pile = {};
    for (const [v, born] of marks) { const i = pile[v] = (pile[v] || 0) + 1, fall = 1 - clamp((t - born) / .3); if (i <= 7) { g.globalAlpha = 1 - fall; dot(g, X(v), base - i * 6 + 1 - fall * 16, 2.6, C.sage); } } g.globalAlpha = 1;
    stroke(g, [[X(truth), base - 48], [X(truth), base + 5]], C.ember, 2.2);
    say(g, `This sample: ${Math.round(guess * 100)}% orange`, m, h - 7, C.ink); say(g, `Really: ${Math.round(truth * 100)}%`, w - m, h - 7, C.emberInk, { align: "right" });
  } };
}

// Computational statistics: two balls on the same hills. One only rolls, the other looks around.
export function descend() {
  const hills = [[.2, .34, .15, -.62], [.75, .62, .2, -1.25], [.47, .5, .12, .5], [.5, .1, .17, .55], [.93, .15, .16, .45], [.28, .84, .15, .35], [.05, .75, .15, .4]], LEVELS = 13;
  const f = (x, y) => { let v = 0; for (const [a, b, s, k] of hills) v += k * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * s * s)); return v; };
  const starts = [[.32, .5], [.1, .55], [.36, .34]]; let lines = [], turn = 0, began = 0, balls = [], tried = [], looked = 0, r = seeded(5);
  const drop = (t, x, y) => { began = looked = t; tried = []; balls = [0, 1].map(() => ({ x, y, vx: 0, vy: 0, path: [[x, y]] })); };
  drop(0, ...starts[0]);
  return { size(w, h) { // contour lines by marching squares
    const nx = 90, ny = Math.max(20, Math.round(90 * h / w)), v = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v.push(f(i / nx, j / ny));
    const lo = Math.min(...v), hi = Math.max(...v); lines = Array.from({ length: LEVELS }, (_, l) => { const at = mix(lo, hi, (l + .6) / LEVELS), path = new Path2D();
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = v[j * (nx + 1) + i], b = v[j * (nx + 1) + i + 1], c = v[(j + 1) * (nx + 1) + i + 1], d = v[(j + 1) * (nx + 1) + i], q = [], cut = (p1, p2, x1, y1, x2, y2) => { if (p1 > at !== p2 > at) { const k = (at - p1) / (p2 - p1); q.push([mix(x1, x2, k) / nx * w, mix(y1, y2, k) / ny * h]); } };
        cut(a, b, i, j, i + 1, j); cut(b, c, i + 1, j, i + 1, j + 1); cut(d, c, i, j + 1, i + 1, j + 1); cut(a, d, i, j, i, j + 1); for (let e = 0; e + 1 < q.length; e += 2) { path.moveTo(...q[e]); path.lineTo(...q[e + 1]); } } return path; });
  }, tap(t, p, w, h) { drop(t, clamp(p.x / w, .03, .97), clamp(p.y / h, .04, .96)); }, draw(g, w, h, t, C) {
    if (t - began > 9) drop(t, ...starts[++turn % starts.length]);
    lines.forEach((path, l) => { g.strokeStyle = l < 4 ? C.sage : C.line; g.lineWidth = l < 4 ? 1.6 : 1.1; g.stroke(path); });
    if (t - began > .6) balls.forEach((b, i) => {
      const e = .004, gx = (f(b.x + e, b.y) - f(b.x - e, b.y)) / (2 * e), gy = (f(b.x, b.y + e) - f(b.x, b.y - e)) / (2 * e); b.vx = b.vx * .86 - gx * .0004; b.vy = b.vy * .86 - gy * .0004; b.x = clamp(b.x + b.vx, .02, .98); b.y = clamp(b.y + b.vy, .03, .97);
      if (i && t - looked > 1.7) { looked = t; tried = Array.from({ length: 16 }, () => { const a = r() * TAU, d = .15 + r() * .5; return [clamp(b.x + Math.cos(a) * d, .03, .97), clamp(b.y + Math.sin(a) * d, .04, .96)]; }); const best = tried.reduce((m, q) => f(...q) < f(...m) ? q : m); if (f(...best) < f(b.x, b.y) - .01) { b.x = best[0]; b.y = best[1]; b.vx = b.vy = 0; } }
      const last = b.path.at(-1); if (Math.hypot(b.x - last[0], b.y - last[1]) > .004) b.path.push([b.x, b.y]);
    });
    const fade = clamp(1 - (t - looked) / .9); if (tried.length && fade > 0) { g.globalAlpha = fade; tried.forEach(([x, y]) => dot(g, x * w, y * h, 3, C.ember)); g.globalAlpha = 1; }
    balls.forEach((b, i) => { const c = i ? C.ember : C.ink; g.globalAlpha = .7; stroke(g, b.path.map(([x, y]) => [x * w, y * h]), c, 1.8); g.globalAlpha = 1; });
    balls.forEach((b, i) => { dot(g, b.x * w, b.y * h, 9, C.paper); dot(g, b.x * w, b.y * h, 6.5, i ? C.ember : C.ink); });
  } };
}

// Responsible AI: one cutoff, two groups, different outcomes.
export function cutoff() {
  const r = seeded(14), make = (mid) => Array.from({ length: 60 }, () => clamp(mid + normal(r) * .15, .02, .98)), rows = [["Group A", make(.6)], ["Group B", make(.42)]];
  return { draw(g, w, h, t, C, p) {
    const m = 18, X = (v) => m + v * (w - 2 * m), at = clamp((p.x - m) / (w - 2 * m), .04, .96), x = p.on ? at : .32 + at * .36, half = (h - 10) / 2, labels = [];
    rows.forEach(([name, vals], k) => {
      const base = 6 + half * (k + 1) - 12, bins = {}; let pass = 0; stroke(g, [[m, base + 5], [w - m, base + 5]], C.line, 1);
      for (const v of vals) { const b = Math.round(v * 26), i = bins[b] = (bins[b] || 0) + 1, ok = b / 26 >= x; if (ok) pass++; dot(g, X(b / 26), base - (i - 1) * 7.4, 3.3, ok ? C.ink : C.line); }
      labels.push([name, `${Math.round(pass / vals.length * 100)}% approved`, base - half + 32]);
    });
    stroke(g, [[X(x), 6], [X(x), h - 8]], C.ember, 2.4);
    for (const [name, share, y] of labels) { g.font = "600 13px Geologica, system-ui, sans-serif"; const wide = g.measureText(share).width; g.fillStyle = C.paper; g.fillRect(m - 2, y - 13, g.measureText(name).width + 6, 18); g.fillRect(w - m - wide - 4, y - 13, wide + 6, 18); say(g, name, m, y, C.muted); say(g, share, w - m, y, C.ink, { align: "right" }); }
    dot(g, X(x), h / 2 + 2, 11, C.soft); dot(g, X(x), h / 2 + 2, 6, C.ember);
  } };
}

// Machine learning operations: a model goes stale until somebody trains it again.
export function drift() {
  const r = seeded(3), FLOOR = .42; let hist = [], v = .92, slip = 0, fresh = [], clock = 0;
  const step = () => { slip += .00016; v = Math.max(.12, v - slip - r() * .002); if (v < FLOOR - .06) train(); hist.push(clamp(v + normal(r) * .012, 0, 1)); clock++; if (hist.length > 220) hist.shift(); }, train = () => { v = .92; slip = 0; fresh.push(clock); };
  for (let i = 0; i < 200; i++) step(); let was = 0;
  return { tap() { train(); }, draw(g, w, h, t, C) {
    if (t - was > .05) { step(); was = t; }
    const m = 18, top = 34, base = h - 14, X = (i) => m + (i + 220 - hist.length) / 219 * (w - 2 * m - 6), Y = (q) => base - q * (base - top), first = clock - hist.length;
    g.setLineDash([4, 5]); stroke(g, [[m, Y(FLOOR)], [w - m, Y(FLOOR)]], C.muted, 1.2); g.setLineDash([]);
    fresh = fresh.filter((c) => c >= first); for (const c of fresh) { const x = X(c - first); stroke(g, [[x, top], [x, base]], C.soft, 5); }
    stroke(g, hist.map((q, i) => [X(i), Y(q)]), C.ink, 2.2); const now = hist.at(-1), low = now < FLOOR + .08; dot(g, X(hist.length - 1), Y(now), 10, C.soft); dot(g, X(hist.length - 1), Y(now), 5.5, C.ember);
    say(g, `${Math.round(50 + now * 48)}% right`, m, 22, C.ink); say(g, clock - (fresh.at(-1) ?? -99) < 30 ? "Just retrained" : low ? "Going stale" : "", w - m, 22, C.emberInk, { align: "right" });
  } };
}

// Natural language processing: each word looks at the others to work out what it means.
export function attend() {
  const words = ["The", "cup", "fell", "off", "the", "shelf", "and", "it", "broke"], IT = 7, look = { 0: [[1, .9]], 1: [[2, .8], [0, .3], [8, .5]], 2: [[1, .9], [3, .5], [5, .4]], 3: [[2, .7], [5, .7]], 4: [[5, .9]], 5: [[3, .6], [4, .5], [2, .3]], 6: [[2, .5], [8, .6]], 7: [[1, 1], [5, .35], [8, .45]], 8: [[7, .6], [1, .9]] }, force = words.map(() => words.map(() => 0));
  return { draw(g, w, h, t, C, p) {
    const m = 14; let size = 19, gap = 9, wide; do { size -= .5; g.font = `600 ${size}px Geologica, system-ui, sans-serif`; wide = words.map((q) => g.measureText(q).width); gap = size * .42; } while (size > 11 && wide.reduce((a, b) => a + b + gap, -gap) > w - 2 * m);
    let x = (w - wide.reduce((a, b) => a + b + gap, -gap)) / 2; const mid = wide.map((q) => { const c = x + q / 2; x += q + gap; return c; }), base = Math.min(h - 34, h / 2 + w * .2), on = p.on ? mid.reduce((b, c, i) => Math.abs(c - p.x) < Math.abs(mid[b] - p.x) ? i : b, 0) : IT;
    words.forEach((_, i) => words.forEach((_, j) => { const goal = i === on ? look[i].find(([k]) => k === j)?.[1] || 0 : 0; force[i][j] = mix(force[i][j], goal, .12); const k = force[i][j]; if (k < .02) return;
      const a = mid[i], b = mid[j], top = Math.min(base - 44, Math.abs(a - b) * .62 + 18); g.beginPath(); g.moveTo(a, base - size - 2); g.bezierCurveTo(a, base - size - top * 1.2, b, base - size - top * 1.2, b, base - size - 2); g.strokeStyle = k > .75 ? C.ember : C.sage; g.globalAlpha = clamp(k * 1.3); g.lineWidth = 1 + k * 5; g.lineCap = "round"; g.stroke(); g.globalAlpha = 1; }));
    words.forEach((q, i) => { const best = force[on][i] > .75; if (i === on) { g.beginPath(); g.roundRect(mid[i] - wide[i] / 2 - 6, base - size - 1, wide[i] + 12, size + 10, 6); g.fillStyle = C.soft; g.fill(); } say(g, q, mid[i], base, i === on || best ? C.emberInk : C.ink, { size, align: "center" }); });
  } };
}

// The bachelor's: a time series, and how quickly certainty runs out.
export function forecast() {
  const r = seeded(33), N = 240, line = [.45]; for (let i = 1; i < N; i++) line.push(clamp(line[i - 1] + normal(r) * .013 + (.52 + Math.sin(i / 24) * .16 - line[i - 1]) * .05, .08, .92));
  const paths = Array.from({ length: 16 }, () => { let v = 0; return Array.from({ length: N }, () => v += normal(r) * .016); });
  return { draw(g, w, h, t, C, p) {
    const m = 18, X = (i) => m + i / (N - 1) * (w - 2 * m), Y = (v) => h - 26 - v * (h - 48), now = Math.round(clamp((p.x - m) / (w - 2 * m), .12, .8) * (N - 1)), v = line[now], fan = (k) => Array.from({ length: N - now }, (_, i) => [X(now + i), Y(clamp(v + k * .021 * Math.sqrt(i), .0, 1))]);
    g.beginPath(); [...fan(2), ...fan(-2).reverse()].forEach((q, i) => g[i ? "lineTo" : "moveTo"](...q)); g.closePath(); g.fillStyle = C.soft; g.globalAlpha = .6; g.fill(); g.beginPath(); [...fan(1), ...fan(-1).reverse()].forEach((q, i) => g[i ? "lineTo" : "moveTo"](...q)); g.closePath(); g.globalAlpha = 1; g.fill();
    g.globalAlpha = .45; paths.forEach((d) => stroke(g, Array.from({ length: N - now }, (_, i) => [X(now + i), Y(clamp(v + d[i] - d[0], 0, 1))]), C.ember, .9)); g.globalAlpha = 1;
    stroke(g, line.slice(now).map((q, i) => [X(now + i), Y(q)]), C.sage, 1.6); stroke(g, line.slice(0, now + 1).map((q, i) => [X(i), Y(q)]), C.ink, 2.4);
    dot(g, X(now), Y(v), 11, C.soft); dot(g, X(now), Y(v), 6, C.ember); say(g, "Known", X(now) - 14, h - 8, C.ink, { align: "right" }); say(g, "Guess", X(now) + 14, h - 8, C.emberInk);
  } };
}
