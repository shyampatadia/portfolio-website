// Whether a visit should be counted at all. The backend applies its own rules too
// (backend/app/core/audience.py); these keep the obvious non-visits from being sent.
// Keep in sync with the copy at the top of public/analytics.js and public/clarity.js.
import { isAdminPath } from "@/utils/paths";

const OWNER_KEY = "portfolio_owner";

// A copy running on this computer or the home network, not the public site.
export function isLocalCopy({ protocol, hostname } = window.location) {
  return protocol === "file:" || !hostname.includes(".") || /^[\d.]+$/.test(hostname) || hostname.startsWith("[") || hostname.endsWith(".local");
}

// Set by the admin on every browser that signs in, because it shares this storage with the site.
export function isOwner() {
  try { return window.localStorage.getItem(OWNER_KEY) === "1"; } catch { return false; }
}

export function setOwner(on) {
  try { if (on) window.localStorage.setItem(OWNER_KEY, "1"); else window.localStorage.removeItem(OWNER_KEY); } catch { /* storage is off */ }
}

export function isCounted() {
  return !isLocalCopy() && !isAdminPath() && !isOwner() && !window.navigator.webdriver;
}

// Runs `send` once someone is really there: the page has been on screen for three seconds, or they
// have moved, scrolled, tapped or typed. Pages opened by link previews and robots mostly never get that far.
let here = false;
let waiting = null;
export function whenHere(send) {
  if (here) { send(); return; }
  if (waiting) { waiting.push(send); return; }
  waiting = [send];
  const signs = ["pointerdown", "pointermove", "wheel", "touchstart", "keydown", "scroll"];
  let seconds = 0;
  const arrive = () => {
    if (here) return;
    here = true;
    clearInterval(clock);
    signs.forEach((name) => window.removeEventListener(name, sign, true));
    waiting.forEach((run) => run());
    waiting = null;
  };
  const sign = (event) => { if (event.isTrusted) arrive(); };
  const clock = setInterval(() => { if (document.visibilityState === "visible" && ++seconds >= 3) arrive(); }, 1000);
  signs.forEach((name) => window.addEventListener(name, sign, { capture: true, passive: true }));
}
