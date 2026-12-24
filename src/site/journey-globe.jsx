import { useEffect, useRef } from "react";
import { useMotionValueEvent } from "motion/react";
import { toRgb } from "./contour-field";
import { landContours } from "./world-land";

// Mumbai to Worcester on a globe drawn in contour lines. Scroll progress (0 to 1) turns the
// globe along the great circle between the two cities while the route draws itself in ember.
// The continents (world-land.js) are drawn like the skill islands: coast, rings rising inland,
// depth rings offshore. Each city sits on a small "hill" of contour rings, the site's motif.
// Orthographic projection on a 2D canvas; only the near side of the sphere is drawn.

const R = Math.PI / 180;
export const MUMBAI = { lat: 19.076, lon: 72.877, name: "Mumbai" };
export const WORCESTER = { lat: 42.263, lon: -71.802, name: "Worcester" };

const toVec = ({ lat, lon }) => [Math.cos(lat * R) * Math.cos(lon * R), Math.cos(lat * R) * Math.sin(lon * R), Math.sin(lat * R)];
const toLatLon = ([x, y, z]) => ({ lat: Math.asin(Math.max(-1, Math.min(1, z))) / R, lon: Math.atan2(y, x) / R });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const A = toVec(MUMBAI);
const B = toVec(WORCESTER);
const OMEGA = Math.acos(dot(A, B));
const along = (t) => { const s = Math.sin(OMEGA); return A.map((a, i) => (Math.sin((1 - t) * OMEGA) * a + Math.sin(t * OMEGA) * B[i]) / s); };
export const DISTANCE_KM = Math.round(OMEGA * 6371);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function JourneyGlobe({ progress, className = "" }) {
  const canvasRef = useRef(null);
  const state = useRef({ draw: () => {} });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const world = landContours();
    let width = 0, height = 0, colors = {};
    const readColors = () => {
      const css = getComputedStyle(document.documentElement);
      const rgba = (name, alpha) => { const { r, g, b, a } = toRgb(css.getPropertyValue(name).trim()); return `rgba(${r},${g},${b},${alpha ?? a})`; };
      colors = { grid: rgba("--contour"), gridStrong: rgba("--line-strong", .55), rim: rgba("--line-strong"), face: rgba("--paper-2"), shade: rgba("--sunk", .9), ember: rgba("--ember"), emberSoft: rgba("--ember", .18), ink: rgba("--ink"), muted: rgba("--muted"), land: rgba("--data-base", .28), rise: rgba("--data-base", .09), shore: rgba("--ink", .4), ring: rgba("--ink", .14), off: rgba("--ink", .07) };
    };
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      width = box.width; height = box.height;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    function draw(p) {
      const t = ease(clamp01((p - .08) / .8));
      const route = clamp01((p - .14) / .66);
      // Look from a little south of the route, so the great circle reads as an arc over the
      // globe instead of a straight line through the middle.
      const centre = toLatLon(along(.18 + .64 * t));
      const lat0 = (centre.lat - 24) * R, lon0 = centre.lon * R;
      const sin0 = Math.sin(lat0), cos0 = Math.cos(lat0);
      const radius = Math.min(width, height) * .44;
      const cx = width / 2, cy = height / 2;
      const project = (lat, lon) => {
        const phi = lat * R, dl = lon * R - lon0;
        const cosPhi = Math.cos(phi);
        return {
          x: cx + radius * cosPhi * Math.sin(dl),
          y: cy - radius * (cos0 * Math.sin(phi) - sin0 * cosPhi * Math.cos(dl)),
          visible: sin0 * Math.sin(phi) + cos0 * cosPhi * Math.cos(dl) > 0,
        };
      };
      // Draw a polyline of [lat, lon] points, skipping the far side of the sphere.
      const line = (points) => {
        let pen = false;
        for (const [lat, lon] of points) {
          const q = project(lat, lon);
          if (!q.visible) { pen = false; continue; }
          if (pen) ctx.lineTo(q.x, q.y); else { ctx.moveTo(q.x, q.y); pen = true; }
        }
      };

      // The same projection for the land loops, which are stored as unit vectors: x, y and
      // depth are dot products with the camera's east, north and forward axes.
      const cl = Math.cos(lon0), sl = Math.sin(lon0);
      const E = [-sl, cl, 0], N = [-sin0 * cl, -sin0 * sl, cos0], F = [cos0 * cl, cos0 * sl, sin0];
      // Filled shapes: points on the far side fold onto the rim, so a coast that runs over the
      // horizon closes along the edge of the globe. Loops wholly out of sight are skipped.
      const shape = (v) => {
        let seen = false;
        for (let i = 0; i < v.length; i += 3) if (v[i] * F[0] + v[i + 1] * F[1] + v[i + 2] * F[2] > 0) { seen = true; break; }
        if (!seen) return;
        for (let i = 0; i < v.length; i += 3) {
          let x = v[i] * E[0] + v[i + 1] * E[1] + v[i + 2] * E[2], y = v[i] * N[0] + v[i + 1] * N[1] + v[i + 2] * N[2];
          if (v[i] * F[0] + v[i + 1] * F[1] + v[i + 2] * F[2] < 0) { const len = Math.hypot(x, y) || 1; x /= len; y /= len; }
          if (i) ctx.lineTo(cx + radius * x, cy - radius * y); else ctx.moveTo(cx + radius * x, cy - radius * y);
        }
        ctx.closePath();
      };
      // Lines: the pen lifts on the far side.
      const contour = (v) => {
        let pen = false;
        for (let i = 0; i <= v.length; i += 3) {
          const j = i % v.length; // back to the first point, closing the loop
          if (v[j] * F[0] + v[j + 1] * F[1] + v[j + 2] * F[2] <= 0) { pen = false; continue; }
          const x = cx + radius * (v[j] * E[0] + v[j + 1] * E[1] + v[j + 2] * E[2]), y = cy - radius * (v[j] * N[0] + v[j + 1] * N[1] + v[j + 2] * N[2]);
          if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
        }
      };

      ctx.clearRect(0, 0, width, height);
      // the sphere
      const shading = ctx.createRadialGradient(cx - radius * .35, cy - radius * .4, radius * .1, cx, cy, radius);
      shading.addColorStop(0, colors.face);
      shading.addColorStop(1, colors.shade);
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = shading; ctx.fill();
      ctx.save(); ctx.clip();

      // graticule: meridians and parallels every 15 degrees, equator stronger
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let lon = -180; lon < 180; lon += 15) line(Array.from({ length: 61 }, (_, i) => [-90 + i * 3, lon]));
      for (let lat = -75; lat <= 75; lat += 15) if (lat !== 0) line(Array.from({ length: 121 }, (_, i) => [lat, -180 + i * 3]));
      ctx.strokeStyle = colors.grid; ctx.stroke();
      ctx.beginPath(); line(Array.from({ length: 121 }, (_, i) => [0, -180 + i * 3]));
      ctx.strokeStyle = colors.gridStrong; ctx.stroke();

      // the land: depth rings offshore, the coast, then rings rising inland, each a step darker
      ctx.beginPath(); for (const level of world.offshore) for (const v of level) contour(v);
      ctx.strokeStyle = colors.off; ctx.stroke();
      // each level casts a small shadow on the one below, so the land stands up in layers
      const raise = (loops, dy) => { ctx.save(); ctx.translate(dy * .5, dy); ctx.beginPath(); for (const v of loops) shape(v); ctx.fillStyle = "rgba(6,32,22,.17)"; ctx.fill("evenodd"); ctx.restore(); };
      raise(world.coast, 5);
      ctx.beginPath(); for (const v of world.coast) shape(v);
      ctx.fillStyle = colors.face; ctx.fill("evenodd");
      ctx.fillStyle = colors.land; ctx.fill("evenodd");
      for (const level of world.inland) {
        raise(level, 2.5);
        ctx.beginPath(); for (const v of level) shape(v);
        ctx.fillStyle = colors.rise; ctx.fill("evenodd");
        ctx.beginPath(); for (const v of level) contour(v);
        ctx.strokeStyle = colors.ring; ctx.stroke();
      }
      ctx.beginPath(); for (const v of world.coast) contour(v);
      ctx.lineWidth = 1.2; ctx.strokeStyle = colors.shore; ctx.stroke();
      ctx.lineWidth = 1;
      // light from the upper left, falling away toward the far edge
      const dusk = ctx.createRadialGradient(cx - radius * .38, cy - radius * .45, radius * .55, cx - radius * .12, cy - radius * .14, radius * 1.2);
      dusk.addColorStop(0, "rgba(6,32,22,0)"); dusk.addColorStop(1, "rgba(6,32,22,.36)");
      ctx.fillStyle = dusk; ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.restore();
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.lineWidth = 1.2; ctx.strokeStyle = colors.rim; ctx.stroke();
      ctx.lineWidth = 1;

      // each city is a small hill of contour rings
      const ring = (city, deg) => {
        const c = toVec(city);
        const north = [0, 0, 1];
        let e = [c[1] * north[2] - c[2] * north[1], c[2] * north[0] - c[0] * north[2], c[0] * north[1] - c[1] * north[0]];
        const en = Math.hypot(...e); e = e.map((v) => v / en);
        const n = [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]];
        const a = deg * R;
        return Array.from({ length: 49 }, (_, i) => {
          const th = (i / 48) * Math.PI * 2;
          const v = c.map((ci, k) => ci * Math.cos(a) + Math.sin(a) * (e[k] * Math.cos(th) + n[k] * Math.sin(th)));
          const ll = toLatLon(v);
          return [ll.lat, ll.lon];
        });
      };
      const arrived = clamp01((route - .9) / .1);
      for (const [city, show] of [[MUMBAI, 1], [WORCESTER, arrived]]) {
        if (show <= 0) continue;
        ctx.globalAlpha = show;
        ctx.beginPath();
        for (const deg of [1.6, 3.2, 4.8, 6.4]) line(ring(city, deg));
        ctx.strokeStyle = colors.gridStrong; ctx.lineWidth = 1; ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // the route, drawn up to `route`, with a dot at its head
      if (route > 0) {
        const steps = Math.max(2, Math.ceil(140 * route));
        const pts = Array.from({ length: steps + 1 }, (_, i) => { const ll = toLatLon(along((i / steps) * route)); return [ll.lat, ll.lon]; });
        ctx.beginPath(); line(pts);
        ctx.strokeStyle = colors.emberSoft; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.stroke();
        ctx.beginPath(); line(pts);
        ctx.strokeStyle = colors.ember; ctx.lineWidth = 2.2; ctx.stroke();
        const head = project(...pts[pts.length - 1]);
        if (head.visible && route < 1) { ctx.beginPath(); ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = colors.ember; ctx.fill(); }
      }

      // pins and labels
      ctx.font = `600 13px Geologica, system-ui, sans-serif`;
      for (const [city, show] of [[MUMBAI, 1], [WORCESTER, arrived]]) {
        const q = project(city.lat, city.lon);
        if (!q.visible || show <= 0) continue;
        ctx.globalAlpha = show;
        ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, Math.PI * 2); ctx.fillStyle = colors.emberSoft; ctx.fill();
        ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = colors.ember; ctx.fill();
        ctx.fillStyle = colors.ink;
        ctx.textAlign = q.x > cx ? "right" : "left";
        ctx.fillText(city.name, q.x + (q.x > cx ? -14 : 14), q.y - 10);
        ctx.globalAlpha = 1;
      }
    }

    state.current.draw = () => draw(progress.get());
    readColors(); resize(); state.current.draw();
    const sizeObserver = new ResizeObserver(() => { resize(); state.current.draw(); });
    sizeObserver.observe(canvas);
    const themeObserver = new MutationObserver(() => { readColors(); state.current.draw(); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    document.fonts?.ready.then(() => state.current.draw());
    return () => { sizeObserver.disconnect(); themeObserver.disconnect(); };
  }, [progress]);

  useMotionValueEvent(progress, "change", () => state.current.draw());
  return <canvas ref={canvasRef} className={`journey-globe ${className}`} role="img" aria-label={`A globe with the route from Mumbai to Worcester, about ${DISTANCE_KM.toLocaleString()} km`} />;
}
