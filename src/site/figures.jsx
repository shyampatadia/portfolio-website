import { useLayoutEffect, useRef } from "react";
import { useInView } from "motion/react";

// One drawing per project, built from that project's actual result where the data exists.
// "data" figures plot real numbers; "sketch" figures show the method and say so in the caption.

const W = 320;
const H = 200;

// Parameter-Golf: every finished run from report/data/summary.csv in the public repo
// [submission MB, final quantized bits per byte]. One run (12.91 MB, 3.599 bpb) sits off the chart.
export const GOLF_RUNS = [[19.56,1.198],[11.99,1.3489],[11.95,1.3206],[15.87,1.2161],[15.87,1.2165],[15.87,1.2195],[15.85,1.2586],[15.87,1.2172],[16.3,1.2349],[16.27,1.2791],[15.67,1.269],[15.7,1.3087],[15.87,1.2147],[15.87,1.2153],[15.91,1.2163],[15.91,1.2162],[15.91,1.2162],[15.91,1.2165],[15.9,1.2162],[15.91,1.2162],[15.88,1.2175],[15.89,1.2174],[15.9,1.2181],[15.87,1.217],[15.88,1.2162],[15.85,1.2581],[15.88,1.2174],[15.85,1.2582],[14.89,1.4895],[8.72,1.4409],[15.88,1.2168],[15.87,1.2196],[15.85,1.259],[15.87,1.2171],[8.3,1.383],[12.7,1.3014],[9.41,1.3601],[7.19,1.3958],[15.91,1.2154],[15.91,1.2165],[19.3,1.1944],[19.3,1.1599],[18.52,1.2816],[18.52,1.2801]];

// SPGD: paired CIFAR-10 / ResNet-18 test accuracy per seed, results_cifar/exp4_summary.txt.
const SPGD_SEEDS = [
  { seed: 0, rpgd: 0.8045, spgd: 0.8487 },
  { seed: 1, rpgd: 0.8265, spgd: 0.8379 },
  { seed: 2, rpgd: 0.7387, spgd: 0.7964 },
];

// GitHub estimator: the seven strata from src/data/baseline.json (IDs, sampled n, valid share).
export const GH_STRATA = [
  { label: "1 to 10M", start: 0, size: 10e6, n: 611, p: 0.7725 },
  { label: "10M to 50M", start: 10e6, size: 40e6, n: 2445, p: 0.8 },
  { label: "50M to 100M", start: 50e6, size: 50e6, n: 3057, p: 0.9006 },
  { label: "100M to 150M", start: 100e6, size: 50e6, n: 3057, p: 0.8377 },
  { label: "150M to 200M", start: 150e6, size: 50e6, n: 3057, p: 0.7563 },
  { label: "200M to 250M", start: 200e6, size: 50e6, n: 3057, p: 0.791 },
  { label: "250M to 261.7M", start: 250e6, size: 11.712e6, n: 716, p: 0.8645 },
];
const GH_TOTAL = 261.712e6;

// Small deterministic noise so the sketches look the same on every load.
function noise(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

function Svg({ label, children }) {
  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="fig-svg">{children}</svg>;
}

function Olist() {
  const cells = Array.from({ length: 100 }, (_, i) => i);
  return <Svg label="100 squares, each 1% of 74,680 customers: 85 bought once, 15 came back">
    {cells.map((i) => <rect key={i} className={i >= 85 ? "mark-accent" : "mark-base"} x={20 + (i % 10) * 17} y={14 + Math.floor(i / 10) * 17} width="14" height="14" rx="2.5" />)}
    <text className="fig-big" x="212" y="62">85%</text>
    <text className="fig-label" x="212" y="80">bought once</text>
    <text className="fig-big accent" x="212" y="140">15%</text>
    <text className="fig-label" x="212" y="158">came back</text>
  </Svg>;
}

// The method, top to bottom: all of GitHub's user IDs, the sample drawn from them (one tick
// per ~250 sampled IDs, spread within each stratum), and the estimate with its 95% interval.
function GitHub() {
  const bar = scale(0, GH_TOTAL, 16, 304);
  const ci = scale(212, 216, 176, 304);
  const rand = noise(7);
  const ticks = GH_STRATA.flatMap((s) => {
    const count = Math.max(2, Math.round(s.n / 250));
    return Array.from({ length: count }, (_, i) => bar(s.start + ((i + 0.2 + rand() * 0.6) / count) * s.size));
  });
  return <Svg label="Of GitHub's 261.7 million user IDs, 16 thousand were sampled across 7 strata. The estimate is 214.1 million valid accounts, with a 95% confidence interval of 212.5 to 215.7 million.">
    <text className="fig-tick" x="16" y="16">All 261.7M GitHub user IDs</text>
    <rect className="fig-zone" x="16" y="24" width="288" height="22" rx="3" />
    {GH_STRATA.slice(1).map((s) => <line key={s.label} className="fig-grid strong" x1={bar(s.start)} x2={bar(s.start)} y1="24" y2="46" />)}
    {ticks.map((x, i) => <line key={i} className="mark-accent-line" style={{ strokeWidth: 1.2 }} x1={x} x2={x} y1="28" y2="42" />)}
    <text className="fig-label" x="16" y="64">16K sampled across 7 strata: 0.009% of the IDs</text>
    <path className="fig-arrow" d="M40 72 V92 M34 86 L40 93 L46 86" />
    <text className="fig-big" x="16" y="130">214.1M</text>
    <text className="fig-label" x="16" y="148">valid accounts, estimated</text>
    <text className="fig-tick" x="240" y="104" textAnchor="middle">95% confidence interval</text>
    <line className="fig-grid" x1="176" x2="304" y1="124" y2="124" />
    <line className="mark-line strong" x1={ci(212.5)} x2={ci(215.7)} y1="124" y2="124" />
    {[212.5, 215.7].map((v) => <line key={v} className="mark-line strong" x1={ci(v)} x2={ci(v)} y1="117" y2="131" />)}
    <circle className="mark-accent" cx={ci(214.1)} cy="124" r="4.5" />
    <text className="fig-tick" x={ci(212.5)} y="148" textAnchor="middle">212.5M</text>
    <text className="fig-tick" x={ci(215.7)} y="148" textAnchor="middle">215.7M</text>
    <text className="fig-tick" x="16" y="186">Checked against 8K ground-truth IDs</text>
  </Svg>;
}

function ParamGolf() {
  const x = scale(7, 20.5, 40, 308);
  const y = scale(1.15, 1.52, 164, 14);
  const best = [15.87, 1.2147];
  return <Svg label="44 training runs plotted by submission size and bits per byte; the 16 MB limit is a vertical line; the best run inside it scores 1.2147 at 15.87 MB">
    <rect className="fig-zone" x={x(16)} y="14" width={308 - x(16)} height="150" />
    {[1.2, 1.3, 1.4, 1.5].map((v) => <g key={v}><line className="fig-grid" x1="40" x2="308" y1={y(v)} y2={y(v)} /><text className="fig-tick" x="34" y={y(v) + 3.5} textAnchor="end">{v.toFixed(1)}</text></g>)}
    {[8, 12, 16, 20].map((v) => <text key={v} className="fig-tick" x={x(v)} y="180" textAnchor="middle">{v} MB</text>)}
    <line className="fig-wall" x1={x(16)} x2={x(16)} y1="10" y2="168" />
    <text className="fig-label" x="306" y="26" textAnchor="end">over the limit</text>
    {GOLF_RUNS.map(([mb, bpb], i) => <circle key={i} className={mb > 16 ? "mark-hollow" : "mark-dot"} cx={x(mb)} cy={y(bpb)} r="3" />)}
    <circle className="mark-accent" cx={x(best[0])} cy={y(best[1])} r="5" />
    <text className="fig-label strong" x={x(best[0]) - 8} y={y(best[1]) + 22} textAnchor="end">1.2147 at 15.87 MB</text>
    <text className="fig-tick" x="40" y="197">bits per byte, lower is better</text>
  </Svg>;
}

function Spgd() {
  const y = scale(0.72, 0.87, 172, 22);
  const left = 96;
  const right = 226;
  const labelY = {};
  [...SPGD_SEEDS].sort((a, b) => b.spgd - a.spgd).reduce((prev, s) => { const want = y(s.spgd) + 3.5; labelY[s.seed] = prev === null ? want : Math.max(want, prev + 13); return labelY[s.seed]; }, null);
  return <Svg label="Test accuracy for the same three seeds: steepest selection (SPGD) beats random selection (RPGD) on every seed, by 3.78 points on average">
    {[0.75, 0.8, 0.85].map((v) => <g key={v}><line className="fig-grid" x1="56" x2="270" y1={y(v)} y2={y(v)} /><text className="fig-tick" x="50" y={y(v) + 3.5} textAnchor="end">{Math.round(v * 100)}%</text></g>)}
    {SPGD_SEEDS.map((s) => <g key={s.seed}>
      <line className="mark-slope" x1={left} x2={right} y1={y(s.rpgd)} y2={y(s.spgd)} />
      <circle className="mark-dot" cx={left} cy={y(s.rpgd)} r="4" />
      <circle className="mark-accent" cx={right} cy={y(s.spgd)} r="4.5" />
      <text className="fig-tick" x={right + 10} y={labelY[s.seed]}>+{((s.spgd - s.rpgd) * 100).toFixed(1)}</text>
    </g>)}
    <text className="fig-label" x={left} y="190" textAnchor="middle">random (RPGD)</text>
    <text className="fig-label strong" x={right} y="190" textAnchor="middle">steepest (SPGD)</text>
    <text className="fig-label strong" x="306" y="20" textAnchor="end">+3.78 pts on average</text>
  </Svg>;
}

function Driver() {
  return <Svg label="Two GPS tracks; the model decides whether the same driver made both. 0.8861 accuracy on 100 drivers it never saw">
    {Array.from({ length: 8 }, (_, i) => <line key={`v${i}`} className="fig-grid" x1={20 + i * 40} x2={20 + i * 40} y1="10" y2="176" />)}
    {Array.from({ length: 5 }, (_, i) => <line key={`h${i}`} className="fig-grid" x1="10" x2="310" y1={20 + i * 38} y2={20 + i * 38} />)}
    <path className="mark-track" d="M24 150 H92 Q104 150 104 138 V96 Q104 84 116 84 H196 Q208 84 208 72 V44 Q208 34 218 34 H300" />
    <path className="mark-track-alt" d="M24 162 H84 Q96 162 96 150 V108 Q96 98 108 98 H184 Q196 98 196 86 V58 Q196 48 206 48 H300" />
    <circle className="mark-accent" cx="24" cy="150" r="4.5" /><circle className="mark-accent" cx="300" cy="34" r="4.5" />
    <text className="fig-label strong" x="300" y="150" textAnchor="end">same driver?</text>
    <text className="fig-label" x="300" y="168" textAnchor="end">0.8861 on unseen drivers</text>
  </Svg>;
}

function Manava() {
  const docs = ["URS", "Test strategy", "IQ/OQ/PQ"];
  return <Svg label="Agents write the URS, the test strategy and the IQ/OQ/PQ reports; computer-use agents run the tests; Manava runs at four client sites">
    <text className="fig-tick" x="20" y="22">agents write</text>
    {docs.map((d, i) => <g key={d}><rect className="mark-frame" x={20 + i * 98} y="30" width="86" height="34" rx="4" /><text className="fig-label" x={63 + i * 98} y="51" textAnchor="middle">{d}</text></g>)}
    <path className="fig-arrow" d="M160 66 V92 M154 86 L160 93 L166 86" />
    <rect className="mark-fill" x="36" y="98" width="248" height="38" rx="4" />
    <text className="fig-label on-fill" x="160" y="121" textAnchor="middle">computer-use agents run the tests</text>
    <path className="fig-arrow" d="M160 138 V160 M154 154 L160 161 L166 154" />
    {[0, 1, 2, 3].map((i) => <rect key={i} className="mark-accent" x={118 + i * 22} y="166" width="16" height="16" rx="3" />)}
    <text className="fig-label" x="214" y="179">4 client sites</text>
  </Svg>;
}

function Cats() {
  const rnd = noise(7);
  const line = (base, amp, spikeAt) => Array.from({ length: 58 }, (_, i) => {
    const xv = 20 + i * 5;
    const spike = spikeAt && i >= spikeAt && i <= spikeAt + 5 ? (i - spikeAt < 3 ? (i - spikeAt + 1) * 12 : (spikeAt + 6 - i) * 10) : 0;
    const yv = base + Math.sin(i / 4) * amp + (rnd() - 0.5) * amp - spike;
    return `${i ? "L" : "M"}${xv} ${yv.toFixed(1)}`;
  }).join("");
  return <Svg label="Three sensor signals; one shows a spike inside a flagged window">
    <rect className="fig-flag" x="196" y="12" width="40" height="160" rx="3" />
    <text className="fig-label strong" x="216" y="188" textAnchor="middle">flagged</text>
    <path className="mark-line" d={line(48, 6)} />
    <path className="mark-line strong" d={line(104, 7, 36)} />
    <path className="mark-line" d={line(150, 5)} />
  </Svg>;
}

function Sentiment() {
  const rnd = noise(11);
  const bars = Array.from({ length: 24 }, (_, i) => Math.sin(i / 2.6) * 0.7 + (rnd() - 0.5) * 0.6);
  let price = 150;
  const path = bars.map((b, i) => { price -= b * 6 + (rnd() - 0.5) * 4; return `${i ? "L" : "M"}${24 + i * 12} ${price.toFixed(1)}`; }).join("");
  return <Svg label="News sentiment scored by BERT above, price below; strongly positive news marks an entry">
    <line className="fig-grid strong" x1="20" x2="310" y1="58" y2="58" />
    {bars.map((b, i) => <rect key={i} className={b > 0.55 ? "mark-accent" : "mark-base"} x={20 + i * 12} y={b > 0 ? 58 - b * 34 : 58} width="8" height={Math.abs(b) * 34} rx="1.5" />)}
    <text className="fig-tick" x="20" y="14">news sentiment</text>
    <path className="mark-line strong" d={path} />
    <text className="fig-tick" x="20" y="196">price</text>
  </Svg>;
}

// tapereader: the paper account against its start, in percent, at each close of 9 to 13 Nov 2026.
export const TAPE_WEEK = [["Mon", -.003], ["Tue", -1.087], ["Wed", -1.091], ["Thu", -3.179], ["Fri", -1.431]];
function Tape() {
  const x = (i) => 62 + i * 54, y = scale(0, -3.5, 34, 164), points = [[-.6, 0], ...TAPE_WEEK.map(([, v], i) => [i, v])];
  return <Svg label="Paper account against its start at each close: Monday 0.0%, Tuesday 1.1% down, Wednesday 1.1% down, Thursday 3.2% down, Friday 1.4% down">
    {[0, -1, -2, -3].map((v) => <g key={v}><line className={`fig-grid ${v ? "" : "strong"}`} x1="34" x2="304" y1={y(v)} y2={y(v)} /><text className="fig-tick" x="28" y={y(v) + 3.5} textAnchor="end">{v ? `−${-v}%` : "0%"}</text></g>)}
    <path className="mark-line strong" d={points.map(([i, v], k) => `${k ? "L" : "M"}${x(i)} ${y(v).toFixed(1)}`).join("")} />
    {TAPE_WEEK.map(([day, v], i) => <g key={day}><circle className={i === 4 ? "mark-accent" : "mark-dot"} cx={x(i)} cy={y(v)} r={i === 4 ? 5 : 3.5} /><text className="fig-tick" x={x(i)} y="188" textAnchor="middle">{day}</text></g>)}
    <text className="fig-label strong" x={x(4) + 14} y={y(-1) - 6} textAnchor="end">−1.43%</text>
    <text className="fig-tick" x="34" y="18">account against its start</text>
  </Svg>;
}

// Meta-SecAlign, from Tables 1 and 2 of the report: hits out of 120 when the request was hidden in the
// document, and when the user asked directly.
const SEP_HITS = [["No training", 48, 94], ["16 bits", 4, 99], ["8 bits", 3, 96], ["4 bits (NF4)", 2, 100], ["About 1 bit", 0, 1]];
function SecAlign() {
  const x = scale(0, 120, 92, 296);
  return <Svg label={`Requests followed out of 120. ${SEP_HITS.map(([name, hidden, direct]) => `${name}: ${hidden} hidden, ${direct} direct`).join(". ")}.`}>
    <rect className="mark-accent" x="92" y="8" width="9" height="9" rx="2" /><text className="fig-tick" x="105" y="16">hidden</text>
    <rect className="mark-base" x="152" y="8" width="9" height="9" rx="2" /><text className="fig-tick" x="165" y="16">direct, out of 120</text>
    {SEP_HITS.map(([name, hidden, direct], i) => { const top = 30 + i * 34; return <g key={name}>
      <text className="fig-tick" x="84" y={top + 15} textAnchor="end">{name}</text>
      <rect className="mark-accent" x="92" y={top} width={Math.max(1, x(hidden) - 92)} height="10" rx="2" /><text className="fig-tick" x={x(hidden) + 6} y={top + 8.5}>{hidden}</text>
      <rect className="mark-base" x="92" y={top + 12} width={Math.max(1, x(direct) - 92)} height="10" rx="2" /><text className="fig-tick" x={x(direct) + 6} y={top + 20.5}>{direct}</text>
    </g>; })}
  </Svg>;
}

const FIGURES = {
  tapereader: { Draw: Tape, kind: "Real data", caption: "The paper account at each close, 9 to 13 November 2026. Two of the 12 trades were closed by hand." },
  secalign: { Draw: SecAlign, kind: "Real data", caption: "Requests followed, out of 120. A safe and useful model has a short first bar and a long second one." },
  olist: { Draw: Olist, kind: "Real data", caption: "Each square is 1% of the 74,680 customers." },
  "github-estimator": { Draw: GitHub, kind: "Real data", caption: "Each tick stands for about 250 sampled IDs. From 0.009% of the ID space, the estimate is 214.1M valid accounts, give or take about 1.6M." },
  "param-golf": { Draw: ParamGolf, kind: "Real data", caption: "Every finished run from the project's run log. One more scored 3.60 bits per byte and sits off the chart." },
  spgd: { Draw: Spgd, kind: "Real data", caption: "CIFAR-10 test accuracy for the same three seeds, random selection against steepest selection." },
  "driver-verif": { Draw: Driver, kind: "Sketch", caption: "A sketch of the task. The 0.8861 is the real test accuracy on drivers the model never saw." },
  manava: { Draw: Manava, kind: "How it works", caption: "Agents write the validation documents; computer-use agents run the tests." },
  cats: { Draw: Cats, kind: "Sketch", caption: "A sketch of the method: several sensors, one flagged window." },
  sentiment: { Draw: Sentiment, kind: "Sketch", caption: "A sketch of the method. The 2.6% average daily return is from the backtest." },
};

// Draw-in: the first time a figure scrolls into view, its lines trace themselves out and its
// marks and labels fade in, in drawing order (the site's contour lines do the same on load).
// Lines get pathLength="1" so CSS can dash them; dashed lines and filled shapes just fade.
// `instant` skips it, for a figure that arrives already drawn (the card morph).
function prepare(svg) {
  svg.querySelectorAll("path, line, polyline, polygon, circle, ellipse, rect, text").forEach((el, i) => {
    // Already prepared (StrictMode runs effects twice): the dash we added would read as "dashed".
    if (el.dataset.draw) return;
    // getComputedStyle is live, so read everything before marking the element.
    const { stroke, fill, strokeDasharray, opacity } = getComputedStyle(el);
    const lineLike = el.tagName === "line" || el.tagName === "polyline";
    const traced = el.tagName !== "text" && stroke !== "none" && strokeDasharray === "none" && (lineLike || fill === "none");
    el.style.setProperty("--d", Math.min(i * 14, 700));
    el.style.setProperty("--o", opacity);
    if (traced) el.setAttribute("pathLength", "1");
    el.dataset.draw = traced ? "line" : "fade";
  });
}

export const hasRealData = (slug) => FIGURES[slug]?.kind === "Real data";

export function Figure({ slug, compact = false, instant = false }) {
  const figure = FIGURES[slug];
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  useLayoutEffect(() => {
    const svg = ref.current?.querySelector("svg");
    if (svg) prepare(svg);
  }, [slug]);
  if (!figure) return null;
  const { Draw, kind, caption } = figure;
  return <figure ref={ref} className={`fig ${compact ? "is-compact" : ""}`} data-drawn={instant || inView || undefined}>
    <div className="fig-art"><Draw /></div>
    {!compact && <figcaption><span className="fig-kind" data-kind={kind}>{kind}</span>{caption}</figcaption>}
  </figure>;
}
