// Keeps each thread tied to its row and its skill area while rows open and close, and plucks the lit
// ones: they swing and settle. Threads live only in the gap between the two columns, never over text.
export function startThreads(root, svg, still) {
  const paths = [...svg.querySelectorAll("path")], started = new Map();
  let frame = 0;
  const draw = (now) => {
    frame = 0;
    const box = svg.getBoundingClientRect(), at = new Map();
    const y = (el) => { if (!at.has(el)) { const r = el.getBoundingClientRect(); at.set(el, r.top + r.height / 2 - box.top); } return at.get(el); };
    let moving = false;
    for (const path of paths) {
      const from = root.querySelector(`[data-knot="${path.dataset.item}"]`), to = root.querySelector(`[data-knot="${path.dataset.area}"]`);
      const a = y(from), b = y(to), t = started.has(path) ? (now - started.get(path)) / 1000 : 9;
      const swing = t < 1.4 ? 15 * Math.sin(t * 25) * Math.exp(-3.4 * t) : 0;
      if (t < 1.4) moving = true; else started.delete(path);
      path.setAttribute("d", `M0,${a.toFixed(1)}C${(box.width * .48).toFixed(1)},${(a + swing).toFixed(1)} ${(box.width * .52).toFixed(1)},${(b + swing).toFixed(1)} ${box.width.toFixed(1)},${b.toFixed(1)}`);
    }
    if (moving) frame = requestAnimationFrame(draw);
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const size = new ResizeObserver(wake);
  root.querySelectorAll(".rs-work, .rs-work li, .rs-side").forEach((el) => size.observe(el));
  document.fonts?.ready.then(wake);
  wake();
  return {
    pluck() { if (!still) { const now = performance.now(); paths.forEach((path) => { if (path.dataset.lit !== undefined) started.set(path, now); }); } wake(); },
    stop() { cancelAnimationFrame(frame); size.disconnect(); },
  };
}
