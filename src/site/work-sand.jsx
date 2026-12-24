// The stage on Projects: it tells each piece of work as a short story, one step at a time, with
// the words on one side and a bed of sand on the other. Every step has its own scene or its own
// view of a shared one (work-scenes.js). The flowing happens in the vertex shader; only a scene's
// moving grains are written each frame. Raw WebGL2, no 3D library.
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { toRgb } from "./contour-field";
import { GRAINS, SCENES } from "./work-scenes";

const TRAIL = 8, FLOW = 1.15, FOV = .42; // seconds for the sand to settle into a new scene
const VS = `#version 300 es
in vec4 a,b; in float s; uniform mat4 M; uniform float k,px,t; uniform vec2 wave; uniform vec3 trail[${TRAIL}]; out float tone; out float v;
float hum(vec3 p){ return .032*sin(p.x*7.+p.z*9.-t*1.5)+.02*sin(p.x*19.-t*2.6+p.z*31.); }
void main(){ float e=clamp((k-.35*s)/.65,0.,1.); e=1.-pow(1.-e,3.); vec3 p=mix(a.xyz,b.xyz,e); float arc=sin(3.14159*e);
 p.y+=arc*(.1+.3*s)+hum(p)*mix(wave.x,wave.y,e); p.xz+=arc*.16*vec2(sin(s*40.),cos(s*57.));
 for(int i=0;i<${TRAIL};i++){ vec2 d=p.xz-trail[i].xy; float w=trail[i].z*exp(-dot(d,d)*70.); p.xz+=d/(length(d)+.02)*w*.09; p.y+=w*.13*s; }
 gl_Position=M*vec4(p,1.); tone=mix(a.w,b.w,e); v=s; gl_PointSize=px*(.8+.45*s)*(tone>2.?1.+(tone-2.)*7.:1.)/gl_Position.w; }`;
const FS = `#version 300 es
precision highp float; in float tone; in float v; uniform vec3 dim,sand,hot; out vec4 o;
void main(){ vec2 c=gl_PointCoord*2.-1.; float d=dot(c,c); if(d>1.) discard; vec3 col=tone<1.?mix(dim,sand,max(tone,0.)):mix(sand,hot,min(tone-1.,1.)); o=vec4(col*(.86+.14*v)*(1.05-.28*(c.y*.6+c.x*.4+.3)),1.); }`;
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

const SIDE = 400; // room for the words beside the sand on wide screens (.work-story in contour.css)
function useSand(shot, host, labelEls, onError) {
  const show = useRef(null);
  useEffect(() => { show.current?.(shot); }, [shot]);
  useEffect(() => {
    // a fresh canvas each time: a lost context can't be reused when StrictMode runs this twice
    const cv = document.createElement("canvas"), gl = cv.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true }); if (!gl) { onError(); return; }
    host.current.prepend(cv);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh)); gl.attachShader(prog, sh); }
    ["a", "b", "s"].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); gl.useProgram(prog);
    const at = Object.fromEntries(["M", "k", "px", "t", "wave", "trail", "dim", "sand", "hot"].map((n) => [n, gl.getUniformLocation(prog, n)]));
    const S = Float32Array.from({ length: GRAINS }, Math.random), A = new Float32Array(GRAINS * 4);
    const attach = (data, loc, size) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, size === 1 ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); return b; };
    for (let i = 0; i < GRAINS; i++) A.set([(Math.random() * 2 - 1) * 1.7, Math.random() * .05, (Math.random() * 2 - 1), .3], i * 4);
    const bufA = attach(A, 0, 4), bufB = attach(A, 1, 4); attach(S, 2, 1);
    const colours = () => { const night = document.documentElement.dataset.theme === "dark", css = getComputedStyle(document.documentElement), col = (n) => { const { r, g, b } = toRgb(css.getPropertyValue(n).trim()); return [r / 255, g / 255, b / 255]; }, green = col("--data-base"); gl.uniform3fv(at.dim, green.map((v) => v * (night ? .78 : .55))); gl.uniform3fv(at.sand, night ? [.955, .945, .87] : col("--paper-2")); gl.uniform3fv(at.hot, col("--ember").map((v) => Math.min(1, v * (night ? 1.06 : 1.14)))); };
    colours();
    let scene = null, view = null, span = 3, k = 1, wave = [0, 0], clock = 0, W = 1, H = 1, yaw = 0, goal = 0, rise = .6, look = [0, .1, 0], cam, seen = true, raf = 0, last = 0, held = null;
    const trail = new Float32Array(TRAIL * 3);
    const camera = () => {
      const inset = W > 900 ? SIDE / W : 0, asp = W / H, f = 1 / Math.tan(FOV / 2), dist = span * f / 2 / (asp * (1 - inset)), sy = Math.sin(yaw), cy = Math.cos(yaw), sr = Math.sin(rise), cr = Math.cos(rise);
      const z = [sy * cr, sr, cy * cr], x = [cy, 0, -sy], y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]], eye = look.map((v, n) => v + z[n] * dist), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      // the third column's x term slides the picture sideways, clear of the words
      cam = { eye, x, y, z, f, asp, inset, M: mul(new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -inset, 0, -1.02, -1, 0, 0, -.4, 0]), new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1])) };
    };
    const draw = () => {
      camera(); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(at.M, false, cam.M); gl.uniform1f(at.k, k); gl.uniform1f(at.t, clock); gl.uniform2fv(at.wave, wave); gl.uniform3fv(at.trail, trail);
      gl.uniform1f(at.px, Math.max(cv.height * .0152, 6.4 * Math.min(devicePixelRatio, 2))); // divided by distance in the shader
      gl.drawArrays(gl.POINTS, 0, GRAINS);
      view?.labels.forEach(([text, p], i) => { const el = labelEls.current[i]; if (!el) return; if (typeof text === "function" && el.firstChild.textContent !== text(scene)) el.firstChild.textContent = text(scene); const q = typeof p === "function" ? p(scene) : p, m = cam.M, c = [0, 1, 3].map((r) => m[r] * q[0] + m[4 + r] * q[1] + m[8 + r] * q[2] + m[12 + r]), half = el.offsetWidth / 2 + 10, x = Math.min(W - half, Math.max(half + cam.inset * W, (c[0] / c[2] * .5 + .5) * W)); el.style.transform = `translate(${x}px, ${Math.max(40, (.5 - c[1] / c[2] * .5) * H)}px) translate(-50%, -100%)`; });
    };
    const write = () => { if (!scene.move) return; scene.move(clock, scene.p); gl.bindBuffer(gl.ARRAY_BUFFER, bufB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, scene.p, 0, scene.count * 4); };
    // where every grain is right now becomes the starting point, so changing your mind mid-flow is smooth
    const freeze = () => { if (!scene) return; for (let i = 0; i < GRAINS; i++) { let e = Math.min(1, Math.max(0, (k - .35 * S[i]) / .65)); e = 1 - (1 - e) ** 3; for (let c = 0; c < 4; c++) { const j = i * 4 + c; A[j] += (scene.p[j] - A[j]) * e; } } gl.bindBuffer(gl.ARRAY_BUFFER, bufA); gl.bufferSubData(gl.ARRAY_BUFFER, 0, A); };
    const settle = () => { rise = view.rise; look = [...view.look]; span = view.span; yaw = goal = view.yaw; };
    show.current = (next) => {
      const base = next.make(); view = next; goal = next.yaw;
      if (base !== scene) {
        freeze(); scene = base; wave = [wave[1], calm ? 0 : scene.wave || 0]; k = calm ? 1 : 0; scene.move?.(clock, scene.p); if (calm && scene.move) { clock = scene.still || 3; scene.move(clock, scene.p); }
        gl.bindBuffer(gl.ARRAY_BUFFER, bufB); gl.bufferData(gl.ARRAY_BUFFER, scene.p, gl.DYNAMIC_DRAW);
      }
      if (calm) { settle(); draw(); }
    };
    const frame = (now) => {
      const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; clock += dt; k = Math.min(1, k + dt / FLOW);
      const ease = 1 - Math.exp(-dt * 4); yaw += (goal + (held ? 0 : Math.sin(clock * .22) * .07) - yaw) * ease; rise += (view.rise - rise) * ease; span += (view.span - span) * ease; look = look.map((v, i) => v + (view.look[i] - v) * ease);
      for (let i = 0; i < TRAIL; i++) trail[i * 3 + 2] *= Math.exp(-dt * 3.2); write(); draw(); raf = requestAnimationFrame(frame);
    };
    const run = () => { cancelAnimationFrame(raf); if (!calm && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const spot = (e, y) => { const b = cv.getBoundingClientRect(), u = ((e.clientX - b.left) / b.width * 2 - 1) * cam.asp / cam.f - cam.inset * cam.asp / cam.f, v = (1 - (e.clientY - b.top) / b.height * 2) / cam.f, d = [0, 1, 2].map((i) => cam.x[i] * u + cam.y[i] * v - cam.z[i]), s = (y - cam.eye[1]) / d[1]; return [cam.eye[0] + d[0] * s, cam.eye[2] + d[2] * s]; };
    let slot = 0, prev = [9, 9];
    const move = (e) => {
      if (calm) return;
      if (held && e.pointerType === "mouse") { goal = Math.max(view.yaw - 1.2, Math.min(view.yaw + 1.2, held.yaw - (e.clientX - held.x) / W * 2.6)); return; }
      const p = spot(e, .12); if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < .045) { trail[((slot + TRAIL - 1) % TRAIL) * 3 + 2] = 1; return; } prev = p; trail.set([p[0], p[1], 1], slot * 3); slot = (slot + 1) % TRAIL;
    };
    const down = (e) => { held = { x: e.clientX, y: e.clientY, yaw: goal }; if (e.pointerType === "mouse") cv.setPointerCapture(e.pointerId); else move(e); };
    const up = (e) => { if (!held) return; const dx = e.clientX - held.x, dy = e.clientY - held.y; held = null; if (Math.hypot(dx, dy) < 7) { if (scene.tap) { scene.tap(...spot(e, scene.surface || 0)); if (calm) { scene.move(clock, scene.p); clock += scene.still || 3; write(); draw(); } } } };
    cv.addEventListener("pointermove", move); cv.addEventListener("pointerdown", down); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", () => { held = null; });
    const size = () => { const r = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * r); cv.height = Math.round(H * r); draw(); };
    show.current(shot); settle(); size();
    const ro = new ResizeObserver(size); ro.observe(cv); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(cv);
    const mo = new MutationObserver(() => { colours(); draw(); }); mo.observe(document.documentElement, { attributeFilter: ["data-theme"] }); document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(raf); show.current = null; ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener("visibilitychange", run); gl.getExtension("WEBGL_lose_context")?.loseContext(); cv.remove(); };
  }, []);
}

export function WorkSand({ items, position, onStep, fallback }) {
  const item = items[position], { slug, story } = item, shots = SCENES[slug];
  const host = useRef(null), labelEls = useRef([]), touch = useRef(null), [broken, setBroken] = useState(false), [place, setPlace] = useState({ slug, step: 0 });
  const step = place.slug === slug ? Math.min(place.step, story.steps.length - 1) : 0, shot = shots[step], now = story.steps[step];
  useSand(shot, host, labelEls, () => setBroken(true));
  // past the last step is the next project; before the first is the end of the previous one
  const to = (index, at) => { const i = (index + items.length) % items.length, steps = items[i].story.steps.length; setPlace({ slug: items[i].slug, step: at < 0 ? steps - 1 : at }); if (i !== position) onStep(i); };
  const go = (d) => { const s = step + d; if (s < 0) to(position - 1, -1); else if (s >= story.steps.length) to(position + 1, 0); else to(position, s); };
  const ends = step === story.steps.length - 1, next = items[(position + 1) % items.length];
  return <section className="work-stage" data-plain={broken || undefined} aria-label={story.title}
    onTouchStart={(e) => { const t = e.touches[0]; touch.current = [t.clientX, t.clientY]; }}
    onTouchEnd={(e) => { if (!touch.current) return; const t = e.changedTouches[0], dx = t.clientX - touch.current[0], dy = t.clientY - touch.current[1]; touch.current = null; if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1); }}>
    {broken ? fallback : <div className="work-sand" ref={host} aria-hidden="true">{shot.labels.map(([text], i) => <span key={slug + step + i} className="work-label" ref={(el) => { labelEls.current[i] = el; }}><b>{typeof text === "function" ? "" : text}</b></span>)}</div>}
    <div className="work-story">
      <p className="work-kind">{story.kind}</p>
      <h2>{story.title}</h2>
      <div className="work-now" key={slug + step} aria-live="polite"><h3>{now.name}</h3><p>{now.text}</p></div>
      <div className="work-links">{(item.links || []).map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.label}<ArrowUpRight size={14} aria-hidden="true" /></a>)}</div>
      <div className="work-steps">
        <div className="work-bars" style={{ "--n": story.steps.length }}>{story.steps.map((s, i) => <button key={s.name} type="button" aria-label={`Step ${i + 1}: ${s.name}`} aria-current={i === step ? "step" : undefined} data-done={i <= step || undefined} onClick={() => to(position, i)} />)}</div>
        <button type="button" className="work-back" aria-label="Back" onClick={() => go(-1)}><ChevronLeft size={18} /></button>
        <button type="button" className="work-next" onClick={() => go(1)}><span>{ends ? `Next: ${next.story.tab || next.shortName}` : story.steps[step + 1].name}</span><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </div>
  </section>;
}
