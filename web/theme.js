// Runs before the page paints, so chosen theme and collapsed sidebar never flash.
(function () {
  var root = document.documentElement, dark = window.matchMedia("(prefers-color-scheme: dark)"), saved = null;
  try { var t = localStorage.getItem("theme"); if (t === "dark" || t === "light") saved = t; } catch (err) { /* follows the system */ }
  try { if (localStorage.getItem("side") === "mini") root.dataset.side = "mini"; } catch (err) { /* expanded */ }
  function apply() {
    var theme = saved || (dark.matches ? "dark" : "light");
    root.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0B0D11" : "#EEF1F5");
  }
  apply();
  // the page's switch (app.js) calls these
  window.setTheme = function (v) {
    saved = v === "dark" || v === "light" ? v : null;
    try { if (saved) localStorage.setItem("theme", saved); else localStorage.removeItem("theme"); } catch (err) { /* this visit only */ }
    apply();
  };
  window.themeChoice = function () { return saved || "auto"; };
  window.toggleSide = function () {
    var mini = root.dataset.side !== "mini";
    if (mini) root.dataset.side = "mini"; else delete root.dataset.side;
    try { localStorage.setItem("side", mini ? "mini" : "full"); } catch (err) { /* session only */ }
    return mini;
  };
  if (dark.addEventListener) dark.addEventListener("change", apply);
})();
