(function () {
  const VISITOR_KEY = "portfolio_visitor_id";
  const PRODUCTION_API = "https://portfolio-website-nine-red-56.vercel.app/api";

  function getApiBase() {
    const isLocal =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "file:";

    return isLocal ? "http://localhost:8000/api" : PRODUCTION_API;
  }

  function getVisitorId() {
    try {
      const existing = window.localStorage.getItem(VISITOR_KEY);
      if (existing) return existing;

      const nextId =
        typeof window.crypto?.randomUUID === "function"
          ? `v_${window.crypto.randomUUID()}`
          : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

      window.localStorage.setItem(VISITOR_KEY, nextId);
      return nextId;
    } catch {
      return `v_session_${Date.now().toString(36)}`;
    }
  }

  // Same rules as isCounted() in src/utils/visits.js: not a local copy of the site, not the admin,
  // not the owner's own browser, not an automated one.
  function isCounted() {
    var here = window.location, host = here.hostname, owner = false;
    try { owner = window.localStorage.getItem("portfolio_owner") === "1"; } catch (error) { /* storage is off */ }
    var local = here.protocol === "file:" || host.indexOf(".") < 0 || /^[\d.]+$/.test(host) || host[0] === "[" || /\.local$/.test(host);
    return !local && !owner && !navigator.webdriver && !/(^|\/)admin(\/|$)/.test(here.pathname);
  }

  // Same as whenHere() in src/utils/visits.js: wait for three seconds on screen or a sign of life.
  let here = false;
  let waiting = null;
  function whenHere(send) {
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

  function post(endpoint, payload) {
    if (!isCounted()) return;

    const body = JSON.stringify({
      ...payload,
      visitor_id: getVisitorId(),
      user_agent: window.navigator.userAgent,
    });

    whenHere(() => fetch(`${getApiBase()}/analytics/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body,
      keepalive: body.length < 60000,
    }).catch(() => {}));
  }

  window.analytics = {
    getVisitorId,
    trackPageView() {
      post("track/page", {
        page_path: `${window.location.pathname}${window.location.search}`,
        page_title: document.title,
        referrer: document.referrer || null,
      });
    },
    trackResumeView() {
      post("track/resume", {
        action_type: "view",
      });
    },
    trackResumeDownload() {
      post("track/resume", {
        action_type: "download",
      });
    },
  };
})();
