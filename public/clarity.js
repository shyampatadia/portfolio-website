// Microsoft Clarity loader for the vanilla pages that are not part of the Vite
// build (resume-pdf.html). The React entries use src/utils/clarity.js instead.
// Keep the project id in sync with CLARITY_PROJECT_ID there.
(function () {
  // Same rules as isCounted() in src/utils/visits.js: not a local copy of the site, not the admin,
  // not the owner's own browser, not an automated one.
  function isCounted() {
    var here = window.location, host = here.hostname, owner = false;
    try { owner = window.localStorage.getItem("portfolio_owner") === "1"; } catch (error) { /* storage is off */ }
    var local = here.protocol === "file:" || host.indexOf(".") < 0 || /^[\d.]+$/.test(host) || host[0] === "[" || /\.local$/.test(host);
    return !local && !owner && !navigator.webdriver && !/(^|\/)admin(\/|$)/.test(here.pathname);
  }
  if (!isCounted()) return;
  if (window.clarity) return;

  (function (c, l, a, r, i, t, y) {
    c[a] =
      c[a] ||
      function () {
        (c[a].q = c[a].q || []).push(arguments);
      };
    t = l.createElement(r);
    t.async = 1;
    t.src = "https://www.clarity.ms/tag/" + i;
    y = l.getElementsByTagName(r)[0];
    y.parentNode.insertBefore(t, y);
  })(window, document, "clarity", "script", "y83iybmxln");
})();
