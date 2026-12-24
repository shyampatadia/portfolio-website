import { useEffect, useState } from "react";

// A slice of a four-dimensional surface, cut by a flat plane and drawn as contour
// lines. Every page has its own cut, and moving between pages turns one into the next.
const ORDER = ["about", "projects", "research", "experience", "education", "skills", "credentials", "writing", "reading"];
const cutOf = (page) => { const i = Math.max(0, ORDER.indexOf(page)); return { turn: .35 + i * .43, lift: [.1, 0, .3, .52, .16, .42, .24, .6, .06][i] }; };
let lastCut = cutOf("about");
const N = 58, SPAN = 1.75, LEVELS = [-.16, -.06, .04, .14, .24, .34];
function cutPaths({ turn, lift }) {
  const c = Math.cos(turn), s = Math.sin(turn), field = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - .5) * 2 * SPAN, y = (j / (N - 1) - .5) * 2 * SPAN;
    field[j * N + i] = Math.hypot(Math.hypot(x * c, y * .81 + lift * .58) - .74, Math.hypot(lift * .81 - y * .58, x * s) - .74) - .25;
  }
  return LEVELS.map((level) => {
    let d = "";
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const v = [field[j * N + i], field[j * N + i + 1], field[(j + 1) * N + i + 1], field[(j + 1) * N + i]], on = [];
      const f = (a, b) => (level - a) / (b - a);
      if (v[0] > level !== v[1] > level) on.push([i + f(v[0], v[1]), j]);
      if (v[1] > level !== v[2] > level) on.push([i + 1, j + f(v[1], v[2])]);
      if (v[3] > level !== v[2] > level) on.push([i + f(v[3], v[2]), j + 1]);
      if (v[0] > level !== v[3] > level) on.push([i, j + f(v[0], v[3])]);
      for (let k = 0; k + 1 < on.length; k += 2) d += `M${on[k][0].toFixed(1)} ${on[k][1].toFixed(1)}L${on[k + 1][0].toFixed(1)} ${on[k + 1][1].toFixed(1)}`;
    }
    return d;
  });
}
export function SliceMark({ page }) {
  const target = cutOf(page);
  const [from] = useState(lastCut);
  const [paths, setPaths] = useState(() => cutPaths(from));
  useEffect(() => {
    lastCut = target;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setPaths(cutPaths(target)); return undefined; }
    let raf, start;
    const step = (now) => {
      start ??= now;
      const t = Math.min(1, (now - start) / 1100), k = 1 - (1 - t) ** 4;
      setPaths(cutPaths({ turn: from.turn + (target.turn - from.turn) * k, lift: from.lift + (target.lift - from.lift) * k }));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <svg className="slice-mark" viewBox={`0 0 ${N - 1} ${N - 1}`} aria-hidden="true">{paths.map((d, i) => <path key={LEVELS[i]} d={d} data-level={i} />)}</svg>;
}
