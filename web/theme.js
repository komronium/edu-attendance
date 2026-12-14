// Runs before the page paints, so the chosen theme never flashes. Dark is the default; Sozlamalar can choose
// light, or "auto", which follows prefers-color-scheme.
(function () {
  var root = document.documentElement, system = window.matchMedia("(prefers-color-scheme: dark)"), choice = "dark";
  try { var t = localStorage.getItem("theme"); if (t === "dark" || t === "light" || t === "auto") choice = t; } catch (err) { /* the default */ }
  function apply() {
    var theme = choice === "auto" ? (system.matches ? "dark" : "light") : choice;
    root.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#1F1E1D" : "#FAF9F5");
  }
  apply();
  // the page's switch (app.js) calls these
  window.setTheme = function (v) {
    choice = v === "light" || v === "auto" ? v : "dark";
    try { if (choice === "dark") localStorage.removeItem("theme"); else localStorage.setItem("theme", choice); } catch (err) { /* this visit only */ }
    apply();
  };
  window.themeChoice = function () { return choice; };
  if (system.addEventListener) system.addEventListener("change", apply);
})();
