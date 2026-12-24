// Skills: sand on a vibrating plate (Chladni figures). Each skill has its own note, and the grains
// drift to where the plate stands still. Hover, tap, swipe or slide to play; sound is off until
// asked for. Raw WebGL2, no 3D library.
import { useEffect, useRef, useState } from "react";
import { skillColumns } from "./content";
import { SkillLogo } from "./logos";
import { toRgb } from "./contour-field";
import { WordReveal } from "./interactions";

const order = ["Languages", "AI tools and agents", "Web, APIs, and data", "Machine learning", "Cloud and infrastructure", "Testing"];
export const skillAreas = skillColumns.flat().sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title));
const areas = skillAreas, skills = areas.flatMap((a) => a.skills);
const COLUMNS = [[0, 5], [1, 4], [2, 3]]; // indexes into `order`, paired so the three columns end about level
// A note is two whole numbers and a sign. Both odd or both even gives a pattern that is the same
// from all four sides; the plainest few are left out, which leaves one each.
const PAIRS = []; for (let n = 2; n <= 11; n++) for (let m = n % 2; m < n; m += 2) for (const sign of [-1, 1]) PAIRS.push([n, m, sign]);
PAIRS.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2 || a[2] - b[2]).splice(0, PAIRS.length - skills.length);
// step through the notes so neighbours in the list look nothing alike
const NOTES = skills.map((_, i) => PAIRS[(i * 21 + 9) % PAIRS.length]);
if (NOTES.some((n) => !n) || new Set(NOTES.map(String)).size !== skills.length) console.error("two skills share a note");
const pitch = ([n, m, sign]) => 150 + (n * n + m * m) * 3.1 + (sign > 0 ? 9 : 0);

const PHONE = "(max-width: 940px)", SHORT = ["Languages", "AI", "Web and data", "ML", "Cloud", "Testing"]; // same order as `order`
const G = 256, GRAINS = matchMedia(PHONE).matches ? 24000 : 46000; // fewer, larger grains on a phone
function plateFor([n, m, sign]) {
  const f = new Float32Array(G * G), c = (k) => Float32Array.from({ length: G }, (_, i) => Math.cos((k * Math.PI * i) / (G - 1))), a = c(n), b = c(m); let top = 0;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const v = a[i] * b[j] + sign * b[i] * a[j]; f[j * G + i] = v; top = Math.max(top, Math.abs(v)); }
  for (let i = 0; i < f.length; i++) f[i] /= top; return f;
}
const VS_PLATE = `#version 300 es
in vec2 p; uniform mat4 M; uniform sampler2D F; uniform float amp; uniform float drop; out vec2 q; out float h; out vec3 n;
void main(){ q=p; vec2 u=p*.5+.5; float e=1./128.; h=texture(F,u).r; n=normalize(vec3((texture(F,u-vec2(e,0)).r-texture(F,u+vec2(e,0)).r)*amp*32.,1.,(texture(F,u-vec2(0,e)).r-texture(F,u+vec2(0,e)).r)*amp*32.)); gl_Position=M*vec4(p.x,h*amp-drop,p.y,1.); }`;
const FS_PLATE = `#version 300 es
precision highp float; in vec2 q; in float h; in vec3 n; uniform vec3 base,lite; uniform float drop; out vec4 o;
void main(){ if(drop>0.){ o=vec4(mix(base,lite,.16+.1*step(.5,fract(drop*30.))),1.); return; } float l=dot(normalize(n),normalize(vec3(-.5,.8,-.35))); vec3 r=reflect(normalize(vec3(.2,-1.,-.5)),normalize(n)); float s=pow(max(0.,dot(r,normalize(vec3(-.35,.9,-.3)))),24.);
 float g=length(q-vec2(-.5,-.6)); o=vec4(mix(base,lite,clamp((l-.62)*.75,0.,1.)+.2*(1.-g*.6))+lite*s*.1,1.); }`;
const VS_SAND = `#version 300 es
in vec3 p; in float s; uniform mat4 M; uniform float px; out float v; out float air; void main(){ gl_Position=M*vec4(p.x,p.y+.006,p.z,1.); gl_PointSize=px*(.75+.6*s)*(1.+p.y*1.2); v=s; air=p.y; }`;
const FS_SAND = `#version 300 es
precision highp float; in float v; in float air; uniform vec3 sand,hot; out vec4 o;
void main(){ vec2 c=gl_PointCoord*2.-1.; float d=dot(c,c); if(d>1.) discard; vec3 k=v>.955?hot:sand*(.72+.28*v); o=vec4(k*(1.06-.38*(c.y*.6+c.x*.4+.4)),1.); }`;
const VS_SHADE = `#version 300 es
in vec2 p; uniform mat4 M; out vec2 q; void main(){ q=p*1.7; gl_Position=M*vec4(q.x+.03,-.2,q.y+.05,1.); }`;
const FS_SHADE = `#version 300 es
precision highp float; in vec2 q; uniform vec4 c; out vec4 o; void main(){ vec2 d=abs(q)-.92; float s=length(max(d,0.))+min(max(d.x,d.y),0.); float a=c.a*(1.-smoothstep(-.2,.24,s)); o=vec4(c.rgb*a,a); }`;
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

function Plate({ note, onError, onSwipe }) {
  const host = useRef(null), play = useRef(null), swipe = useRef(onSwipe); swipe.current = onSwipe;
  useEffect(() => { play.current?.(note); }, [note]);
  useEffect(() => {
    // a fresh canvas each time: a lost context can't be reused when StrictMode runs this twice
    const cv = document.createElement("canvas"); host.current.append(cv); const gl = cv.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true }); if (!gl) { cv.remove(); onError(); return; }
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const col = (n) => { const { r, g, b } = toRgb(getComputedStyle(document.documentElement).getPropertyValue(n).trim()); return [r / 255, g / 255, b / 255]; };
    const prog = (v, f, names) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); const u = (n) => gl.getUniformLocation(p, n); return { p, u }; };
    const plate = prog(VS_PLATE, FS_PLATE, ["p"]), sand = prog(VS_SAND, FS_SAND, ["p", "s"]), shade = prog(VS_SHADE, FS_SHADE, ["p"]);
    const vao = (fill) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); fill(); gl.bindVertexArray(null); return v; };
    const buf = (data, loc, size, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); return b; };
    const Q = 128, verts = [], idx = []; for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) verts.push(i / Q * 2 - 1, j / Q * 2 - 1); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i; idx.push(a, a + 1, a + Q + 1, a + 1, a + Q + 2, a + Q + 1); }
    const top = vao(() => { buf(new Float32Array(verts), 0, 2); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); });
    const quad = vao(() => buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 0, 2));
    const P = new Float32Array(GRAINS * 3), S = new Float32Array(GRAINS), up = new Float32Array(GRAINS);
    for (let i = 0; i < GRAINS; i++) { P[i * 3] = Math.random() * 1.96 - .98; P[i * 3 + 2] = Math.random() * 1.96 - .98; S[i] = Math.random(); }
    let pb; const grains = vao(() => { pb = buf(P, 0, 3, gl.DYNAMIC_DRAW); buf(S, 1, 1); });
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    let F = new Float32Array(G * G), scale = 1, energy = 1, loose = .03;
    const at = (i, j) => F[Math.min(G - 1, Math.max(0, j)) * G + Math.min(G - 1, Math.max(0, i))];
    const step = (dt) => {
      const rush = Math.max(0, energy - .45) * 1.9, pull = (1 - Math.exp(-dt * 90)) / (scale * scale * 9), jig = Math.sqrt(dt);
      for (let i = 0, k = 0; i < GRAINS; i++, k += 3) {
        let x = P[k], z = P[k + 2]; const gi = ((x * .5 + .5) * (G - 1) + .5) | 0, gj = ((z * .5 + .5) * (G - 1) + .5) | 0, f = at(gi, gj), a = Math.abs(f);
        const dx = (at(gi + 1, gj) - at(gi - 1, gj)) * (G - 1) / 4, dz = (at(gi, gj + 1) - at(gi, gj - 1)) * (G - 1) / 4, still = 1 - Math.min(1, rush);
        const n = (loose + a * .1 + rush * .34) * jig; x += -f * dx * pull * still + (Math.random() - .5) * n * 2; z += -f * dz * pull * still + (Math.random() - .5) * n * 2;
        if (finger.on) { const ex = x - finger.x, ez = z - finger.z, d = ex * ex + ez * ez; if (d < .026) { const w = (1 - d / .026) * finger.push; const l = Math.sqrt(d) + .001; x += (ex / l * .9 + finger.vx) * w * dt; z += (ez / l * .9 + finger.vz) * w * dt; if (P[k + 1] < .01) up[i] = .5 * w * Math.random(); } }
        if (x > .985) x = 1.97 - x; else if (x < -.985) x = -1.97 - x; if (z > .985) z = 1.97 - z; else if (z < -.985) z = -1.97 - z;
        up[i] -= 5.5 * dt; let y = P[k + 1] + up[i] * dt; if (y <= 0) { y = 0; up[i] = Math.random() < .25 ? (a * .75 + rush * 1.2) * Math.random() * energy : 0; }
        P[k] = x; P[k + 1] = y; P[k + 2] = z;
      }
    };
    const finger = { on: false, x: 0, z: 0, vx: 0, vz: 0, push: 0 };
    play.current = (nt) => { F = plateFor(nt); scale = Math.hypot(nt[0], nt[1]) / 3; loose = .24 / Math.hypot(nt[0], nt[1]); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, G, G, 0, gl.RED, gl.FLOAT, F); energy = 1; if (calm) { for (let i = 0; i < 260; i++) { energy = Math.max(.05, 1 - i / 60); step(1 / 60); } for (let i = 0; i < GRAINS; i++) P[i * 3 + 1] = 0; draw(0); } };
    let M, inv, W = 1, H = 1, yaw = -.1, lean = 0, gyaw = -.1, glean = 0;
    const camera = () => {
      const asp = W / H, fov = .42, dist = 5.15 * Math.max(1, 1.12 / asp), e = .98 + lean, eye = [Math.sin(yaw) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(yaw) * Math.cos(e) * dist], l = Math.hypot(...eye), z = eye.map((v) => v / l), rx = Math.hypot(z[2], z[0]), x = [z[2] / rx, 0, -z[0] / rx], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], f = 1 / Math.tan(fov / 2);
      const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); M = mul(new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, -1.02, -1, 0, 0, -.4, 0]), view); inv = { eye, x, y, z, f, asp };
    };
    const plateAt = (e) => { const b = cv.getBoundingClientRect(), u = ((e.clientX - b.left) / b.width * 2 - 1) * inv.asp / inv.f, v = (1 - (e.clientY - b.top) / b.height * 2) / inv.f, d = [0, 1, 2].map((k) => inv.x[k] * u + inv.y[k] * v - inv.z[k]), t = -inv.eye[1] / d[1]; return [inv.eye[0] + d[0] * t, inv.eye[2] + d[2] * t, b]; };
    const move = (e) => { const [x, z] = plateAt(e), t = performance.now(), dt = Math.max(8, t - (finger.t || 0)) / 1000; finger.vx = Math.max(-3, Math.min(3, (x - finger.x) / dt)) * .6; finger.vz = Math.max(-3, Math.min(3, (z - finger.z) / dt)) * .6; Object.assign(finger, { x, z, t, on: Math.abs(x) < 1.1 && Math.abs(z) < 1.1, push: 2.2 }); if (calm) return; if (e.pointerType !== "touch") { const b = cv.getBoundingClientRect(); gyaw = -.1 + ((e.clientX - b.left) / b.width - .5) * .3; glean = ((e.clientY - b.top) / b.height - .5) * -.14; } };
    const leave = () => { finger.on = false; gyaw = -.1; glean = 0; }; cv.addEventListener("pointermove", move); cv.addEventListener("pointerdown", move); cv.addEventListener("pointerleave", leave); let from = null; cv.addEventListener("pointerdown", (e) => { from = e.pointerType === "touch" ? e.clientX : null; });
    cv.addEventListener("pointerup", (e) => { if (e.pointerType !== "touch") return; leave(); const d = e.clientX - (from ?? e.clientX); from = null; if (Math.abs(d) > 32) swipe.current(d < 0 ? 1 : -1); }); cv.addEventListener("pointercancel", () => { from = null; leave(); });
    let night, base, lite, sandC, hot; const colours = () => { night = document.documentElement.dataset.theme === "dark"; base = night ? col("--data-base").map((v) => v * .42) : col("--ink"); lite = col("--data-base"); sandC = night ? col("--ink") : col("--paper-2"); hot = col("--ember"); }; colours();
    const draw = (t) => {
      camera(); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.useProgram(shade.p); gl.uniformMatrix4fv(shade.u("M"), false, M); gl.uniform4f(shade.u("c"), 0, .06, .04, night ? .6 : .3); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND);
      const amp = calm ? .012 : (.012 + energy * .05) * Math.sin(t * .045); gl.useProgram(plate.p); gl.uniformMatrix4fv(plate.u("M"), false, M); gl.uniform3fv(plate.u("base"), base); gl.uniform3fv(plate.u("lite"), lite); gl.uniform1f(plate.u("amp"), amp); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(top);
      for (let k = 9; k >= 0; k--) { gl.uniform1f(plate.u("drop"), k * .0085); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); }
      gl.useProgram(sand.p); gl.uniformMatrix4fv(sand.u("M"), false, M); gl.uniform1f(sand.u("px"), GRAINS < 30000 ? Math.max(1.6, cv.width / 330) : Math.max(1.5, cv.width / 430)); gl.uniform3fv(sand.u("sand"), sandC); gl.uniform3fv(sand.u("hot"), hot); gl.bindVertexArray(grains); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P); gl.drawArrays(gl.POINTS, 0, GRAINS);
    };
    let raf = 0, last = 0, seen = true; const frame = (t) => { const dt = Math.min(.033, (t - last) / 1000 || .016); last = t; energy += (.05 - energy) * (1 - Math.exp(-dt * 4.6)); yaw += (gyaw - yaw) * .06; lean += (glean - lean) * .06; finger.vx *= .8; finger.vz *= .8; finger.push *= .94; step(dt); draw(t); raf = requestAnimationFrame(frame); };
    const run = () => { cancelAnimationFrame(raf); if (!calm && seen && !document.hidden) raf = requestAnimationFrame(frame); };
    const size = () => { const r = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; draw(0); }; play.current(note); size();
    const ro = new ResizeObserver(size); ro.observe(cv); const mo = new MutationObserver(() => { colours(); draw(0); }); mo.observe(document.documentElement, { attributeFilter: ["data-theme"] }); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(cv); document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", run); gl.getExtension("WEBGL_lose_context")?.loseContext(); cv.remove(); };
  }, []);
  return <div ref={host} aria-hidden="true" />;
}

// `trails` lists the projects, studies and roles that used each skill; `focus` is a tool to play
// on arrival (from a tool chip on another page).
export function SkillSand({ trails, keyOf, focus, onGo }) {
  const [at, setAt] = useState(skills.indexOf("Python")), [auto, setAuto] = useState(true), [sound, setSound] = useState(false), [broken, setBroken] = useState(false);
  const tab = areas.findIndex((a) => a.skills.includes(skills[at]));
  const audio = useRef(null), last = useRef(null), idle = useRef(0), nowAt = useRef(at); nowAt.current = at;
  const tone = (i) => {
    const c = audio.current; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    last.current?.gain.cancelScheduledValues(t); last.current?.gain.setTargetAtTime(0, t, .06); last.current = g; // let go of the previous note
    o.frequency.value = pitch(NOTES[i]); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.08, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + 1.6); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.7);
  };
  const show = (i) => { if (i === nowAt.current) return; nowAt.current = i; tone(i); setAt(i); };
  // on a phone it starts playing by itself again a few seconds after the last touch
  const go = (i) => { setAuto(false); clearTimeout(idle.current); if (matchMedia(PHONE).matches) idle.current = setTimeout(() => setAuto(true), 5000); show(i); };
  const next = (d) => go((nowAt.current + d + skills.length) % skills.length);
  useEffect(() => { if (!auto || matchMedia("(prefers-reduced-motion: reduce)").matches) return; const phone = matchMedia(PHONE).matches, id = setInterval(() => show((nowAt.current + (phone ? 1 : 13)) % skills.length), phone ? 3000 : 5200); return () => clearInterval(id); }, [auto]);
  useEffect(() => () => clearTimeout(idle.current), []);
  const openTab = (k) => go(skills.indexOf(areas[k].skills[0]));
  // a finger sliding over the names plays each one it crosses
  // (a mouse only has to move over them; a list that arrives under a still cursor plays nothing)
  const slide = (e) => { if (e.pointerType === "mouse" && !e.movementX && !e.movementY) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-skill]"); if (el) go(+el.dataset.skill); };
  useEffect(() => { const i = focus ? skills.findIndex((s) => keyOf(s) === keyOf(focus.tool)) : -1; if (i >= 0) { setAuto(false); clearTimeout(idle.current); show(i); } }, [focus]);
  useEffect(() => () => { audio.current?.close(); }, []);
  const flip = () => { if (!sound) { audio.current ??= new AudioContext({ latencyHint: "interactive" }); audio.current.resume(); tone(at); } else { audio.current?.close(); audio.current = null; } setSound(!sound); };
  const name = skills[at], used = trails[keyOf(name)] || [];
  const link = (p) => <button type="button" onClick={() => onGo(p)}>{p.kind === "Role" ? `${p.label.split(",")[0]} role` : p.label}</button>;
  return <div className="sand">
      <div className="sand-stage"><header><WordReveal as="h1" text="Skills" tabIndex={-1} /><p>Scatter sand on a metal plate and play it a note, and the sand settles into a pattern. Here, every skill has its own note.<span className="sand-hint"> Swipe the plate, or slide a finger over the names.</span></p></header><div className="sand-pin">{!broken && <Plate note={NOTES[at]} onError={() => setBroken(true)} onSwipe={next} />}
        <div className="sand-now"><div key={name}><h2><SkillLogo label={name} />{name}</h2><p>{used.length ? <>Used in {used.map((p, i) => <span key={p.label} className={i && used.length > 2 ? "sand-full" : undefined}>{i ? (i === used.length - 1 ? (used.length > 2 ? ", and " : " and ") : ", ") : ""}{link(p)}</span>)}{used.length > 2 && <span className="sand-brief"> and {used.length - 1} more</span>}</> : areas[tab].title}</p></div><button type="button" aria-pressed={sound} onClick={flip}>{sound ? "Sound on" : "Sound off"}</button></div></div>
      </div>
      <div className="sand-tabs" role="group" aria-label="Kinds of work">{SHORT.map((label, k) => <button key={label} type="button" aria-pressed={k === tab} aria-label={areas[k].title} onClick={() => openTab(k)}>{label}</button>)}</div>
      <div className="sand-keys" onPointerDown={slide} onPointerMove={slide}>{COLUMNS.map((column) => <div className="sand-column" key={column[0]}>{column.map((k) => areas[k]).map((a) => <section key={a.title} data-open={areas.indexOf(a) === tab || undefined} style={{ order: areas.indexOf(a) }}><h3>{a.title}</h3><ul>{a.skills.map((s) => { const i = skills.indexOf(s); return <li key={s}><button type="button" data-skill={i} aria-pressed={i === at} onClick={() => go(i)}><SkillLogo label={s} />{s}</button></li>; })}</ul></section>)}</div>)}</div>
  </div>;
}
