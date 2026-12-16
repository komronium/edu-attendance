// Browser smoke test: starts `attendance demo --no-login --with-site` and drives headless Chrome over
// the DevTools protocol (Node 22+, no npm packages). Every route in both themes at two widths, the
// timetable at five widths, and a few scripted flows. Exits 1 on any failure.
//
//   node scripts/e2e.mjs [path/to/attendance]        (make e2e)
//   E2E_SHOTS=dir   also save a screenshot of every page there
//   E2E_CHROME=...  the Chrome binary (default: google-chrome, then chromium)
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const binary = process.argv[2] || "bin/attendance";
const shots = process.env.E2E_SHOTS || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// checks that are known to fail until a planned task lands: they are reported, not fatal.
// Remove an entry when its task is done; the script says so when one starts passing.
const EXPECTED = {};

const ROUTES = ["#/", "#/kutayotgan", "#/jadval", "#/reja", "#/yuklama", "#/ilmiy-kpi", "#/lms", "#/fanlar", "#/hujjatlar", "#/ustama", "#/guruh", "#/dars/8", "#/guruh/talabalar", "#/talaba/1", "#/guruh/qarzlar", "#/guruh/mavzular", "#/bildirishnomalar", "#/sozlamalar", "#/darslar", "#/talabalar", "#/qarzlar", "#/kabinet"];
const SIZES = [[1280, 720], [1440, 900]];
const TIMETABLE_WIDTHS = [1024, 1280, 1366, 1440, 1920];
const NARROW_WIDTHS = [360, 390, 768];   // phone, phone, tablet

function chromeBinary() {
  if (process.env.E2E_CHROME) return process.env.E2E_CHROME;
  for (const c of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) if (spawnSync("which", [c]).status === 0) return c;
  throw new Error("no Chrome found; set E2E_CHROME");
}

async function waitFor(url) {
  for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return r; } catch { /* not up yet */ } await sleep(100); }
  throw new Error("not reachable: " + url);
}

// ---------------------------------------------------------------- the app and the browser
const appPort = 20000 + Math.floor(Math.random() * 20000), cdpPort = appPort + 1;
const base = `http://127.0.0.1:${appPort}`;
const app = spawn(binary, ["demo", "--no-login", "--with-site", "--port", String(appPort)], { stdio: ["ignore", "ignore", "pipe"] });
let appLog = ""; app.stderr.on("data", (d) => { appLog += d; });
const profile = mkdtempSync(join(tmpdir(), "attendance-e2e-"));
const chrome = spawn(chromeBinary(), ["--headless=new", "--remote-debugging-port=" + cdpPort, "--user-data-dir=" + profile, "--no-first-run",
  "--disable-extensions", "--hide-scrollbars", "--disable-gpu", "about:blank"], { stdio: "ignore" });
const stop = () => { app.kill(); chrome.kill(); try { rmSync(profile, { recursive: true, force: true }); } catch { /* temp */ } };
process.on("exit", stop);

await waitFor(base + "/healthz");
await waitFor(`http://127.0.0.1:${cdpPort}/json/version`);
const target = await (await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const waits = new Map(); const pageErrors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") pageErrors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
  if (m.method === "Runtime.exceptionThrown") pageErrors.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error") pageErrors.push("log: " + m.params.entry.text + " " + (m.params.entry.url || ""));
};
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; waits.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error("evaluate: " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value;
};
for (const d of ["Page", "Runtime", "Log", "Network"]) await send(d + ".enable");

async function open(hash, { w = 1440, h = 900, dark = false } = {}) {
  pageErrors.length = 0;
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  // the theme is the page's own setting (dark unless chosen): set it, then open the page
  await send("Page.navigate", { url: base + "/healthz" });
  await evaluate(`localStorage.setItem("theme", ${JSON.stringify(dark ? "dark" : "light")})`);
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: base + "/" + hash });
  // the view is drawn when the skeleton is gone and the h1 is there
  for (let i = 0; i < 60; i++) { await sleep(50); if (await evaluate(`!!document.querySelector("#view h1") && !document.querySelector("#view .skeleton")`)) break; }
  await sleep(150);
}

// ---------------------------------------------------------------- checks inside the page
const PAGE_CHECKS = `(() => {
  const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const parse = (s) => { const m = /rgba?\\(([^)]+)\\)/.exec(s); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { rgb: p.slice(0, 3), a: p[3] === undefined ? 1 : p[3] }; };
  const bgOf = (el) => { for (let n = el; n; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.backgroundImage !== "none") return null; const c = parse(cs.backgroundColor); if (c && c.a > 0) return c.a < 1 ? null : c.rgb; } return [255, 255, 255]; };
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden], .sr-only, dialog:not([open])"); };
  const out = { contrast: [], small: [], unlabeled: [], targets: [] };
  const de = document.documentElement;
  out.overflow = de.scrollWidth > innerWidth ? [de.scrollWidth + " > " + innerWidth] : [];
  const h1s = [...document.querySelectorAll("h1")].filter(visible);
  out.h1 = h1s.length === 1 ? [] : [h1s.length + " visible h1"];
  for (const el of document.querySelectorAll("body *")) {
    if (!visible(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
    if (fs < 12) out.small.push(fs + "px " + el.className + " «" + el.textContent.trim().slice(0, 24) + "»");
    const fg = parse(cs.color), bg = bgOf(el);
    if (fg && bg && fg.a === 1) {
      const a = lum(fg.rgb), b = lum(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      const big = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700);
      if (ratio < (big ? 3 : 4.5)) out.contrast.push(ratio.toFixed(2) + " " + el.tagName.toLowerCase() + "." + el.className + " «" + el.textContent.trim().slice(0, 24) + "»");
    }
  }
  for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea")) {
    if (!visible(el) && !(el.tagName === "INPUT" && el.getAttribute("tabindex") !== "-1" && el.offsetParent)) continue;
    const name = el.getAttribute("aria-label") || el.textContent.trim() || el.title || el.labels?.length || el.getAttribute("aria-labelledby") || el.placeholder;
    if (!name) out.unlabeled.push(el.tagName.toLowerCase() + "." + el.className);
  }
  for (const el of document.querySelectorAll("button, input:not([type=hidden]), select, textarea, summary")) {
    if (!visible(el) || el.tabIndex < 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 23.5 || r.height < 23.5) {
      out.targets.push(Math.round(r.width) + "x" + Math.round(r.height) + " " + el.tagName.toLowerCase() + "." + (el.className || "").toString());
    }
  }
  for (const k of Object.keys(out)) out[k] = [...new Set(out[k])];
  return out;
})()`;
const CLIP_CHECK = `[...document.querySelectorAll(".timetable .slot .badge")].filter((s) => {
  const slot = s.closest(".slot"), a = s.getBoundingClientRect(), b = slot.getBoundingClientRect();
  return s.scrollWidth > s.clientWidth + 1 || a.right > b.right + 0.5 || a.bottom > b.bottom + 0.5;
}).map((s) => s.closest(".slot").getAttribute("aria-label") || s.textContent.trim())`;

// ---------------------------------------------------------------- run
const failures = [], expectedSeen = new Set();
function report(check, where, items) {
  if (!items.length) return;
  if (EXPECTED[check]) { expectedSeen.add(check); console.log(`  expected (${EXPECTED[check]}) ${check} @ ${where}: ${items.slice(0, 3).join(" | ")}`); return; }
  failures.push(`${check} @ ${where}: ${items.slice(0, 5).join(" | ")}`);
}
async function shot(name) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  const m = await evaluate(`({ h: Math.min(document.documentElement.scrollHeight, 4000), w: innerWidth })`);
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: m.w, height: m.h, scale: 1 } });
  writeFileSync(join(shots, name + ".png"), Buffer.from(r.result.data, "base64"));
}

for (const hash of ROUTES) {
  for (const [w, h] of SIZES) {
    for (const dark of [false, true]) {
      const where = `${hash} ${w}x${h}${dark ? " dark" : ""}`;
      await open(hash, { w, h, dark });
      const r = await evaluate(PAGE_CHECKS);
      report("console", where, [...pageErrors]);
      for (const k of ["overflow", "h1", "small", "contrast", "unlabeled", "targets"]) report(k, where, r[k]);
      const title = await evaluate("document.title");
      if (!/· ustoz$|^ustoz$/.test(title)) report("title", where, [title]);
      await shot((hash.replace(/[#/]+/g, "-").replace(/^-|-$/g, "") || "home") + `-${w}${dark ? "-dark" : ""}`);
    }
  }
  process.stdout.write(".");
}
console.log();
for (const w of TIMETABLE_WIDTHS) {
  for (const dark of [false, true]) {
    await open("#/jadval", { w, h: 900, dark });
    report("timetable-clip", `#/jadval ${w}${dark ? " dark" : ""}`, await evaluate(CLIP_CHECK));
  }
}

// flows: each returns a list of problems
const FLOWS = {
  // E2E-1: start today's course lesson from its page, mark two absent by typing, finish
  async "take attendance"() {
    await open("#/darslar");
    const id = await evaluate(`(async () => {
      const r = await fetch("/api/sessions", { method: "POST", headers: { "X-Requested-With": "attendance", "Content-Type": "application/json" }, body: JSON.stringify({ date: "2030-01-07", para: 1 }) });
      return (await r.json()).id; })()`);
    await open("#/dars/" + id);
    const total = await evaluate(`document.querySelectorAll("table.roster tbody tr.tap").length`);
    for (const name of ["Karimova", "Saidov"]) {
      await evaluate(`(() => { const f = document.getElementById("roster-find"); f.value = ${JSON.stringify(name)}; f.dispatchEvent(new Event("input")); f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
      await sleep(250);
    }
    const s = await evaluate(`fetch("/api/sessions/${id}").then((r) => r.json())`);
    const away = s.students.filter((x) => !x.present).map((x) => x.name);
    const out = [];
    if (away.length !== 2) out.push("absent after typing two names: " + JSON.stringify(away));
    if (total !== s.students.length) out.push(`roster shows ${total} rows, lesson has ${s.students.length}`);
    await evaluate(`fetch("/api/sessions/${id}", { method: "DELETE", headers: { "X-Requested-With": "attendance" } })`);
    return out;
  },
  // BUG-01: with a sync made just now every ended site lesson is known; none reads "Noma'lum" and no age line shows
  async "fresh data is not unknown"() {
    await open("#/jadval");
    const out = [];
    const unknown = await evaluate(`document.querySelectorAll(".timetable .slot [data-st=unknown]").length`);
    if (unknown) out.push(unknown + " lessons marked unknown on fresh data");
    if (await evaluate(`!!document.querySelector(".age-line")`)) out.push("age line shown on fresh data");
    if (!(await evaluate(`document.querySelectorAll(".timetable .slot [data-st=taken]").length`))) out.push("no site lesson shows as taken");
    return out;
  },
  // an independent-study para (the site's type "Mustaqil talim") stays on the timetable with a neutral badge,
  // and is never missing attendance, though the site lists it as unsaved
  async "dark is the default; Avto follows the system; the choice is kept"() {
    const out = [];
    const themeWith = async (saved, system) => {
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: system }] });
      await send("Page.navigate", { url: base + "/healthz" });
      await evaluate(saved ? `localStorage.setItem("theme", ${JSON.stringify(saved)})` : `localStorage.removeItem("theme")`);
      await send("Page.navigate", { url: base + "/#/" });
      for (let i = 0; i < 40; i++) { await sleep(50); if (await evaluate(`!!document.documentElement.dataset.theme`)) break; }
      return evaluate(`[document.documentElement.dataset.theme, document.querySelector('meta[name="theme-color"]').content]`);
    };
    for (const [saved, system, want, color] of [[null, "light", "dark", "#1F1E1D"], [null, "dark", "dark", "#1F1E1D"], ["light", "dark", "light", "#FAF9F5"],
      ["auto", "light", "light", "#FAF9F5"], ["auto", "dark", "dark", "#1F1E1D"]]) {
      const [got, meta] = await themeWith(saved, system);
      if (got !== want || meta !== color) out.push(`saved ${saved} on a ${system} system: ${got} ${meta}, expected ${want} ${color}`);
    }
    await evaluate(`localStorage.removeItem("theme")`);
    return out;
  },

  async "an open-lesson stage is ticked and taken back on its own"() {
    const state = () => evaluate(`(() => {
      const row = [...document.querySelectorAll(".track")].find((t) => t.querySelectorAll("li").length === 7 && /Telegram/.test(t.textContent));
      return row ? { done: [...row.querySelectorAll("li")].map((li) => li.classList.contains("done")), label: row.getAttribute("aria-label"),
        free: !row.querySelector("li:last-child button").disabled } : null;
    })()`);
    const click = async () => {
      await evaluate(`[...document.querySelectorAll(".track")].find((t) => t.querySelectorAll("li").length === 7 && /Telegram/.test(t.textContent)).querySelector("li:last-child button").click()`);
      for (let i = 0; i < 40; i++) { await sleep(50); if (await evaluate(`!!document.querySelector(".track") && !document.querySelector("#view .skeleton")`)) break; }
      await sleep(200);
    };
    await open("#/ustama");
    const before = await state();
    if (!before) return ["no seven-stage open lesson track on Ustama"];
    if (!before.free) return ["the Telegram stage is not the teacher's to tick"];
    const out = [];
    await click();
    const after = await state();
    const changed = before.done.map((d, n) => d !== after.done[n] ? n : -1).filter((n) => n >= 0);
    if (changed.join() !== "6") out.push("ticking stage 7 changed stages " + JSON.stringify(changed.map((n) => n + 1)) + ", expected only 7");
    const count = (d) => d.filter(Boolean).length;
    if (!after.label.includes(count(after.done) + " / 7")) out.push("the track says " + after.label + " for " + count(after.done) + " done");
    await click();
    const back = await state();
    if (back.done.join() !== before.done.join()) out.push("taking stage 7 back did not leave the rest as they were: " + JSON.stringify(back.done));
    return out;
  },

  async "the Kutayotgan pills only filter what is shown"() {
    await open("#/kutayotgan");
    const count = () => evaluate(`document.querySelectorAll(".inbox .tasks li").length`);
    const pills = await evaluate(`[...document.querySelectorAll(".task-filter .seg")].map((b) => [b.dataset.k, +b.querySelector(".seg-n").textContent, b.getAttribute("aria-pressed")])`);
    const out = [];
    if (pills.length !== 3) return ["expected three pills (Hammasi, Shoshilinch, Keyinroq), got " + JSON.stringify(pills)];
    const [all, urgent, later] = pills;
    if (all[2] !== "true") out.push("Hammasi is not chosen first");
    if (all[1] !== urgent[1] + later[1]) out.push("Hammasi is not the sum of the two: " + JSON.stringify(pills));
    if ((await count()) !== all[1]) out.push("Hammasi does not show every item");
    for (const [k, n] of [urgent, later]) {
      await evaluate(`document.querySelector('.task-filter .seg[data-k="${k}"]').click()`);
      await sleep(50);
      if ((await count()) !== n) out.push(k + " shows " + (await count()) + ", expected " + n);
    }
    return out;
  },

  // the year's missing personal plan waits under Keyinroq, on both pages and in the menu's count
  async "a missing personal plan is not urgent"() {
    const out = [];
    const listed = (k) => evaluate(`(() => { document.querySelector('.task-filter .seg[data-k="${k}"]').click();
      const more = [...document.querySelectorAll(".tasks li")];
      return { plan: more.filter((li) => /Shaxsiy ish rejasi yaratilmagan/.test(li.textContent)).map((li) => li.className + " " + li.querySelector("a").getAttribute("href")), n: more.length }; })()`);
    for (const page of ["#/kutayotgan", "#/"]) {
      await open(page);
      const model = await evaluate(`dayModel().then((m) => ({ urgent: m.urgent.length, inUrgent: m.urgent.some((x) => /Shaxsiy ish rejasi/.test(x[2])), inLater: m.later.some((x) => /Shaxsiy ish rejasi/.test(x[2])) }))`);
      if (model.inUrgent || !model.inLater) out.push(page + ": " + JSON.stringify(model));
      const urgent = await listed("urgent");
      if (urgent.plan.length) out.push(page + ": listed as urgent");
      const badge = await evaluate(`+document.getElementById("inbox-badge").textContent`);
      if (badge !== model.urgent) out.push(page + ": the menu counts " + badge + ", urgent are " + model.urgent);
      if (page === "#/kutayotgan") {
        const later = await listed("later");
        if (later.plan.join() !== "is-neutral https://digital.oxu.uz/shaxsiy_ish_reja/reja.asp") out.push("under Keyinroq: " + JSON.stringify(later.plan));
      }
    }
    return out;
  },

  async "independent study has no attendance"() {
    await open("#/jadval");
    const r = await evaluate(`(() => {
      const slots = [...document.querySelectorAll(".timetable .slot")].filter((s) => s.querySelector("[data-st=independent]"));
      const rows = [...document.querySelectorAll(".missing tr")].map((tr) => tr.textContent);
      return { n: slots.length, text: slots.map((s) => s.textContent).join(" | "), red: slots.filter((s) => s.matches(".is-missing")).length,
        listed: rows.filter((t) => /K4-ATT-25/.test(t) && /7-para/.test(t)).length };
    })()`);
    const out = [];
    if (r.n !== 1) out.push("expected one independent-study para this week, got " + r.n);
    if (!/Mustaqil ta'lim/.test(r.text)) out.push("no «Mustaqil ta'lim» badge: " + r.text);
    if (r.red) out.push("an independent-study para is marked missing");
    if (r.listed) out.push("an independent-study para is listed as missing attendance");
    const api = await evaluate(`fetch("/api/oxu").then((r) => r.json()).then((x) => x.data.unsaved.filter((l) => /mustaqil/i.test(l.type)).length)`);
    if (!api) out.push("the demo's unsaved list has no independent-study para, so nothing was checked");
    return out;
  },
  // on a phone the week is a list of days, one of them open, and the grid is not drawn
  async "timetable on a phone is a day list"() {
    await open("#/jadval", { w: 390, h: 844 });
    const r = await evaluate(`({ grid: !!document.querySelector(".timetable")?.offsetParent, days: document.querySelectorAll(".day-list .day").length,
      open: document.querySelectorAll(".day-list details.day[open]").length, cards: document.querySelectorAll(".day-list details[open] .slot").length,
      wide: document.documentElement.scrollWidth > innerWidth })`);
    const out = [];
    if (r.grid) out.push("the week grid is shown at 390px");
    if (r.days < 5) out.push("day list has " + r.days + " days");
    if (r.open !== 1 || !r.cards) out.push("expected one open day with lessons, got " + r.open + " open, " + r.cards + " cards");
    if (r.wide) out.push("page scrolls sideways at 390px");
    return out;
  },
  // no page scrolls sideways on a phone or a tablet, in either theme, and every page passes the same checks
  // as on a desktop (contrast AA, labels, targets); the demo carries the long names and the six-month
  // history that once pushed Ustama and Mavzular wider than the screen
  async "no page scrolls sideways on a phone or tablet"() {
    const out = [];
    for (const w of NARROW_WIDTHS) for (const dark of [false, true]) for (const r of ROUTES) {
      await open(r, { w, h: w > 600 ? 1024 : 800, dark });
      const sw = await evaluate(`document.documentElement.scrollWidth`);
      if (sw > w) out.push(`${r} at ${w}px${dark ? " dark" : ""}: ${sw}px wide`);
      const c = await evaluate(PAGE_CHECKS);
      for (const k of ["contrast", "unlabeled"]) if (c[k].length) out.push(`${k} ${r} at ${w}px${dark ? " dark" : ""}: ${c[k].slice(0, 3).join(" | ")}`);
      await shot((r.replace(/[#/]+/g, "-").replace(/^-|-$/g, "") || "home") + `-${w}${dark ? "-dark" : ""}`);
    }
    await open("#/guruh/mavzular", { w: 390, h: 800 });
    if (!(await evaluate(`!!document.querySelector(".no-list-card button")`))) out.push("demo has no subject without a topic list on Mavzular");
    await open("#/ustama", { w: 390, h: 800 });
    if ((await evaluate(`document.querySelectorAll(".ustama-hist .mcol").length`)) < 6) out.push("demo has fewer than six months in the Ustama history");
    return out;
  },
  // the phone bar is one row of named icons; the other sections, search and theme are under "Yana"
  async "phone bar is one row with a Yana menu"() {
    const out = [];
    for (const w of [360, 390]) {
      await open("#/", { w, h: 800 });
      const r = await evaluate(`(() => {
        const bar = [...document.querySelectorAll(".sidebar a, .sidebar button, .context-bar a, .context-bar button")].filter((el) => el.offsetParent && el.getBoundingClientRect().width);
        const mids = bar.map((el) => { const b = el.getBoundingClientRect(); return b.top + b.height / 2; });
        return { rows: Math.max(...mids) - Math.min(...mids) > 12 ? 2 : 1, small: bar.filter((el) => { const b = el.getBoundingClientRect(); return b.width < 44 || b.height < 44; }).length,
          unnamed: bar.filter((el) => !(el.getAttribute("aria-label") || el.textContent.trim())).length, wide: document.documentElement.scrollWidth > innerWidth,
          clipped: [".sidebar", ".context-bar"].some((q) => { const e = document.querySelector(q); return e.scrollWidth > e.clientWidth + 1; }) };
      })()`);
      if (r.rows !== 1) out.push(w + "px: the bar takes more than one row");
      if (r.small) out.push(w + "px: " + r.small + " bar control(s) under 44px");
      if (r.unnamed) out.push(w + "px: " + r.unnamed + " bar control(s) without a name");
      if (r.wide) out.push(w + "px: page scrolls sideways");
      if (r.clipped) out.push(w + "px: the bar is cut off at its edge");
    }
    await evaluate(`document.getElementById("more-btn").click()`);
    await sleep(150);
    const items = await evaluate(`[...document.querySelectorAll("#more-menu a, #more-menu button")].filter((el) => el.offsetParent).map((el) => el.textContent.trim())`);
    for (const want of ["Yuklama", "Ustama", "Ilmiy KPI", "LMS", "Fanlar", "Hujjatlar", "Sozlamalar", "Qidirish", "Chiqish"]) if (!items.includes(want)) out.push("Yana menu has no " + want);
    await evaluate(`[...document.querySelectorAll("#more-menu a")].find((a) => a.textContent.trim() === "Ustama").click()`);
    await sleep(600);
    if ((await evaluate(`location.hash`)) !== "#/ustama") out.push("Yana menu link did not navigate");
    if (!(await evaluate(`document.getElementById("more-menu").hidden`))) out.push("Yana menu stays open after navigating");
    if (!(await evaluate(`document.getElementById("more-btn").classList.contains("is-current")`))) out.push("Yana not marked when its page is open");
    return out;
  },
  // a phone can install the app: before login only the manifest, its icons and the service worker open;
  // /api and the pages still ask for the login; Chrome finds nothing missing to install it
  async "installable on a phone"() {
    const out = [];
    const port3 = appPort + 3, base3 = `http://127.0.0.1:${port3}`;
    const third = spawn(binary, ["demo", "--port", String(port3)], { stdio: "ignore" });
    try {
      await waitFor(base3 + "/healthz");
      for (const p of ["/manifest.webmanifest", "/sw.js", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-192.png", "/icons/maskable-512.png"]) {
        const r = await fetch(base3 + p, { redirect: "manual" });
        if (r.status !== 200) out.push(p + " without login: " + r.status);
      }
      const api = await fetch(base3 + "/api/day", { redirect: "manual" });
      if (api.status !== 401) out.push("/api without login: " + api.status + ", want 401");
      for (const p of ["/", "/app.js", "/index.html"]) {
        const r = await fetch(base3 + p, { redirect: "manual" });
        if (r.status !== 303) out.push(p + " without login: " + r.status + ", want a redirect to /login");
      }
      const sw = await (await fetch(base3 + "/sw.js")).text();
      if (sw.includes("__CACHE_VERSION__")) out.push("sw.js cache is not named by the version");
    } finally { third.kill(); }
    await open("#/", { w: 412, h: 915 });
    for (let i = 0; i < 40 && !(await evaluate(`navigator.serviceWorker.getRegistration().then((r) => !!(r && r.active))`)); i++) await sleep(100);
    if (!(await evaluate(`navigator.serviceWorker.getRegistration().then((r) => !!(r && r.active))`))) out.push("the service worker did not start");
    const m = await send("Page.getAppManifest");
    if (!m.result || m.result.errors?.length || !m.result.data) out.push("manifest: " + JSON.stringify(m.result?.errors || m.error));
    const inst = await send("Page.getInstallabilityErrors");
    const errs = (inst.result?.installabilityErrors || []).map((e) => e.errorId);
    if (inst.error || errs.length) out.push("Chrome says not installable: " + (errs.join(", ") || JSON.stringify(inst.error)));
    const api2 = await evaluate(`fetch("/api/day").then((r) => r.headers.get("Cache-Control"))`);
    if (api2 !== "no-store") out.push("/api answers may be stored: " + api2);
    // offline, a page is the plain "Aloqa yo'q": a server of its own is stopped under an open page
    const port4 = appPort + 4, base4 = `http://127.0.0.1:${port4}`;
    const fourth = spawn(binary, ["demo", "--no-login", "--port", String(port4)], { stdio: "ignore" });
    try {
      await waitFor(base4 + "/healthz");
      await send("Page.navigate", { url: base4 + "/" });
      for (let i = 0; i < 60 && !(await evaluate(`navigator.serviceWorker.getRegistration().then((r) => !!(r && r.active))`)); i++) await sleep(100);
      await send("Page.reload", {}); await sleep(800);   // now the worker controls the page
    } finally { fourth.kill(); }
    await sleep(300);
    await send("Page.navigate", { url: base4 + "/" }); await sleep(800);
    const seen = await evaluate(`document.querySelector("h1")?.textContent || document.body?.innerText.slice(0, 80)`);
    if (seen !== "Aloqa yo'q") out.push("offline page is not 'Aloqa yo'q': " + seen);
    await open("#/", { w: 412, h: 915 });
    const kept = await evaluate(`caches.keys().then(async (ks) => (await Promise.all(ks.map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat())`);
    const wrong = (kept || []).filter((p) => !/^\/(?:(?:css|fonts|lib|icons)\/|[a-z]+\.(?:css|js)$|favicon\.svg$|manifest\.webmanifest$)/.test(p));
    if (wrong.length) out.push("the cache holds more than static files: " + wrong.join(", "));
    if (!(kept || []).length) out.push("the cache is empty");
    return out;
  },
  // E2E-5, BUG-06: a session that ends while a sheet is being filled asks for the password in place
  async "session ends in place"() {
    const port2 = appPort + 2, base2 = `http://127.0.0.1:${port2}`;
    const second = spawn(binary, ["demo", "--port", String(port2)], { stdio: "ignore" });
    try {
      await waitFor(base2 + "/healthz");
      await send("Page.navigate", { url: base2 + "/login" }); await sleep(400);
      await evaluate(`fetch("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "password=demo" }).then((r) => r.status)`);
      await send("Page.navigate", { url: base2 + "/#/talabalar" }); await sleep(900);
      await evaluate(`(() => { document.querySelector(".head-actions button.primary").click(); document.querySelector("#sheet textarea").value = "Yangi Talaba"; })()`);
      await send("Network.deleteCookies", { name: "session", url: base2 });
      await evaluate(`window.__p = api("GET", "/api/students").then(() => "resolved", (e) => "failed: " + e.message); true`);
      await sleep(300);
      const out = [];
      const state = await evaluate(`({ hash: location.hash, path: location.pathname, open: document.getElementById("relogin").open, kept: document.querySelector("#sheet textarea")?.value })`);
      if (!state.open) out.push("no password prompt");
      if (state.path !== "/" || state.hash !== "#/talabalar") out.push("page left: " + state.path + state.hash);
      if (state.kept !== "Yangi Talaba") out.push("typed text lost");
      await evaluate(`(() => { const f = document.querySelector("#relogin form"); f.elements.password.value = "demo"; f.requestSubmit(); })()`);
      await sleep(600);
      const after = await evaluate(`window.__p`);
      if (after !== "resolved") out.push("the waiting request did not go through: " + after);
      if (await evaluate(`document.getElementById("relogin").open`)) out.push("prompt still open");
      if (await evaluate(`document.querySelector("#sheet textarea")?.value`) !== "Yangi Talaba") out.push("typed text lost after login");
      return out;
    } finally { second.kill(); }
  },
  // E2E-2, BUG-02: a view that finishes after the owner went to another page does not cover it
  async "late view does not cover the page"() {
    await open("#/kabinet");
    await evaluate(`(() => { setTimeout(() => cabinetView(), 400); location.hash = "#/talabalar"; return true; })()`);
    await sleep(1200);
    const h = await evaluate(`document.querySelector("#view h1")?.textContent`);
    return h === "Talabalar" ? [] : ["the page shows «" + h + "» instead of Talabalar"];
  },
  // E2E-6, UX-08: a save that redraws the page keeps the scroll position and the focus
  async "redraw keeps the place"() {
    await open("#/ustama", { w: 1280, h: 720 });
    const before = await evaluate(`(async () => {
      const b = [...document.querySelectorAll(".track button:not([disabled])")].pop();
      b.scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 100));
      b.focus(); const y = scrollY, label = b.getAttribute("title") + "|" + b.textContent; b.click();
      return { y, label: b.textContent };
    })()`);
    await sleep(900);
    const after = await evaluate(`({ y: scrollY, focus: document.activeElement?.textContent || "", tag: document.activeElement?.tagName })`);
    const out = [];
    if (Math.abs(after.y - before.y) > 4) out.push(`scroll moved from ${before.y} to ${after.y}`);
    if (after.tag !== "BUTTON" || after.focus !== before.label) out.push(`focus on ${after.tag} «${after.focus}», want «${before.label}»`);
    return out;
  },
  // E2E-3, BUG-10: five quick clicks on one student leave the server and the screen in agreement
  async "quick clicks agree"() {
    await open("#/dars/8");
    const r = await evaluate(`(async () => {
      const row = document.querySelector("table.roster tbody tr.tap"), btn = row.querySelector("button.state");
      for (let i = 0; i < 5; i++) btn.click();
      await new Promise((r) => setTimeout(r, 800));
      const shown = btn.getAttribute("aria-pressed") === "true";
      const s = await (await fetch("/api/sessions/8")).json();
      const name = row.querySelector(".strong").textContent;
      return { shown, server: !!s.students.find((x) => x.name === name).present };
    })()`);
    return r.shown === r.server ? [] : [`screen says present=${r.shown}, server ${r.server}`];
  },
  // UX-09: a deleted lesson comes back whole from the toast
  async "delete and undo"() {
    await open("#/dars/7");
    const before = await evaluate(`fetch("/api/sessions/7").then((r) => r.text())`);
    await evaluate(`(async () => { window.ask = async () => true; [...document.querySelectorAll("button")].find((b) => b.textContent === "Davomatni o'chirish").click(); })()`);
    await sleep(700);
    const out = [];
    if (await evaluate(`location.hash`) !== "#/darslar") out.push("not back on the lessons list");
    if ((await evaluate(`fetch("/api/sessions/7").then((r) => r.status)`)) !== 404) out.push("the lesson still opens after delete");
    const undo = await evaluate(`!!document.querySelector("#msg .toast-undo")`);
    if (!undo) return [...out, "no undo button in the toast"];
    await evaluate(`document.querySelector("#msg .toast-undo").click()`);
    await sleep(800);
    const after = await evaluate(`fetch("/api/sessions/7").then((r) => r.text())`);
    if (after !== before) out.push("the restored lesson differs");
    if (await evaluate(`location.hash`) !== "#/dars/7") out.push("not taken to the restored lesson");
    return out;
  },
  // E2E-4, BUG-05: a student added after the lesson started can be put on its list, absent
  async "late student joins the lesson"() {
    await open("#/talabalar");
    await evaluate(`fetch("/api/students", { method: "POST", headers: { "X-Requested-With": "attendance", "Content-Type": "application/json" }, body: JSON.stringify({ names: ["Kechikkan Talaba"] }) })`);
    await open("#/dars/8");
    const out = [];
    if (!(await evaluate(`!!document.querySelector(".roster-missing button")`))) return ["no offer to add the late student"];
    await evaluate(`document.querySelector(".roster-missing button").click()`);
    await sleep(200);
    await evaluate(`[...document.querySelectorAll("#sheet .late li")].find((li) => li.textContent.includes("Kechikkan")).querySelectorAll("button")[1].click()`);
    await sleep(800);
    const s = await evaluate(`fetch("/api/sessions/8").then((r) => r.json())`);
    const st = s.students.find((x) => x.name === "Kechikkan Talaba");
    if (!st || st.present) out.push("not on the list as absent: " + JSON.stringify(st));
    if (await evaluate(`!![...document.querySelectorAll("table.roster .strong")].find((x) => x.textContent === "Kechikkan Talaba")`) !== true) out.push("not shown on the roster");
    const debts = await evaluate(`fetch("/api/retakes").then((r) => r.json())`);
    if (!debts.items.some((x) => x.name === "Kechikkan Talaba")) out.push("the absence is not a debt");
    return out;
  },
  // Bugun: attendance starts only from its labelled button, and the step then leads to that lesson
  async "only the plan button starts attendance"() {
    await open("#/");
    const count = () => evaluate(`fetch("/api/sessions").then((r) => r.json()).then((x) => x.sessions.length)`);
    if (!(await evaluate(`!!document.querySelector(".steps .step")`))) return ["no plan steps on Bugun"];
    const before = await count(), out = [];
    await evaluate(`document.querySelector(".steps .step .step-body").click()`);
    await sleep(400);
    if ((await count()) !== before) out.push("clicking a step started a lesson");
    const button = await evaluate(`!!document.querySelector(".steps [data-start]")`);
    if (!button) return out;   // today's lessons are already started in this demo
    await evaluate(`(() => { window.ask = async () => true; document.querySelector(".steps [data-start]").click(); })()`);
    await sleep(1200);
    if ((await count()) !== before + 1) out.push("the button did not start a lesson");
    if (!/^#\/dars\/\d+$/.test(await evaluate(`location.hash`))) out.push("not taken to the new lesson");
    return out;
  },
  // the sidebar and context bar links navigate cleanly, update the breadcrumb, mark active state, and toggle theme
  async "sidebar navigation"() {
    await open("#/");
    const out = [];
    await evaluate(`document.querySelector('.side-sys a[href="#/sozlamalar"]').click()`);
    await sleep(600);
    if ((await evaluate(`location.hash`)) !== "#/sozlamalar") out.push("not on the settings page");
    if ((await evaluate(`document.querySelector('.side-sys a[href="#/sozlamalar"]').getAttribute("aria-current")`)) !== "page") out.push("settings link not marked current");
    if ((await evaluate(`document.getElementById("ctx-page")?.textContent`)) !== "Sozlamalar") out.push("breadcrumb did not update to Sozlamalar");
    await evaluate(`document.getElementById("topbar-notes").click()`);
    await sleep(600);
    if ((await evaluate(`location.hash`)) !== "#/bildirishnomalar") out.push("not on the notifications page");
    if ((await evaluate(`document.getElementById("topbar-notes").getAttribute("aria-current")`)) !== "page") out.push("notifications icon not marked current");
    if ((await evaluate(`document.getElementById("ctx-page")?.textContent`)) !== "Bildirishnomalar") out.push("breadcrumb did not update to Bildirishnomalar");
    const themeBefore = await evaluate(`document.documentElement.dataset.theme`);
    await evaluate(`document.getElementById("theme-toggle").click()`);
    const themeAfter = await evaluate(`document.documentElement.dataset.theme`);
    if (themeBefore === themeAfter) out.push("theme toggle did not switch data-theme");
    await evaluate(`setTheme("light"); paintTheme();`);
    return out;
  },
  // FEAT-01: a new semester archives the students and folds the old lessons; run last, it changes the demo
  async "zz new semester"() {
    await open("#/kabinet");
    const t = await evaluate(`today()`);
    await evaluate(`(async () => { window.ask = async () => true; [...document.querySelectorAll("button")].find((b) => b.textContent === "Yangi semestr").click();
      await new Promise((r) => setTimeout(r, 200));
      const f = document.querySelector("#sheet form"); const d = f.querySelector(".date-field input[type=text]"); d.value = ${JSON.stringify("")} + inputDay(shiftDay(today(), 1)); d.dispatchEvent(new Event("blur"));
      f.requestSubmit(); })()`);
    await sleep(1200);
    const out = [];
    const students = await evaluate(`fetch("/api/students").then((r) => r.json())`);
    if (students.students.some((x) => x.active)) out.push("students still active");
    await open("#/darslar");
    if (!(await evaluate(`!!document.querySelector("details.older")`))) out.push("no fold for earlier lessons");
    await sleep(300);
    if ((await evaluate(`document.getElementById("owed-badge").hidden`)) !== true) out.push("the debts badge still counts the old semester: " + await evaluate(`JSON.stringify({ sem: semesterNow, badge: document.getElementById("owed-badge").textContent })`));
    await open("#/qarzlar");
    if (!(await evaluate(`!!document.querySelector(".older-toggle")`))) out.push("no way to see earlier debts");
    return out;
  },
  // an archived student can be erased for good, after their full name is typed; an active one cannot
  async "erase an archived student"() {
    const out = [];
    const H = `{ "X-Requested-With": "attendance", "Content-Type": "application/json" }`;
    const id = await evaluate(`(async () => {
      await fetch("/api/students", { method: "POST", headers: ${H}, body: JSON.stringify({ names: ["Gʻaniyev Sinov"] }) });
      const st = (await (await fetch("/api/students")).json()).students.find((x) => x.name === "Gʻaniyev Sinov");
      await fetch("/api/sessions/8/students", { method: "POST", headers: ${H}, body: JSON.stringify({ student_id: st.id, present: false }) });
      return st.id; })()`);
    const button = `[...document.querySelectorAll("#view button")].find((b) => b.textContent === "Butunlay o'chirish")`;
    await open("#/talaba/" + id);
    if (await evaluate(`!!${button}`)) out.push("an active student has the button");
    await evaluate(`fetch("/api/students/${id}", { method: "PATCH", headers: ${H}, body: JSON.stringify({ active: false }) }).then((r) => r.ok)`);
    await open("#/guruh/talabalar"); await open("#/talaba/" + id);
    if (!(await evaluate(`${button}?.classList.contains("danger")`))) return [...out, "no red button on an archived student"];
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await evaluate(`${button}.click()`);
    await sleep(200);
    const sheet = await evaluate(`({ text: document.getElementById("sheet").innerText, wide: document.getElementById("sheet").scrollWidth > document.getElementById("sheet").clientWidth || document.documentElement.scrollWidth > innerWidth })`);
    for (const word of ["Davomat", "Baholar", "Qarzlar (NB)", "Izohlar"]) if (!sheet.text.includes(word)) out.push("the sheet does not name " + word);
    if (sheet.wide) out.push("the sheet scrolls sideways at 390px");
    if (shots) writeFileSync(join(shots, "erase-390.png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
    const type = (v) => evaluate(`(() => { const i = document.querySelector('#sheet [name="name"]'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("input")); return document.querySelector("#sheet [type=submit]").disabled; })()`);
    if (!(await type("Gʻaniyev"))) out.push("half a name is enough");
    if (await type("G'aniyev Sinov")) out.push("the full name does not enable the button");
    await evaluate(`document.querySelector("#sheet form").requestSubmit()`);
    await sleep(700);
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    const after = await evaluate(`(async () => ({ hash: location.hash, open: document.getElementById("sheet").open, status: (await fetch("/api/students/${id}")).status, owed: (await (await fetch("/api/retakes")).json()).items.some((x) => x.student_id === ${id}) }))()`);
    if (after.hash !== "#/talabalar" || after.open || after.status !== 404 || after.owed) out.push("not erased: " + JSON.stringify(after));
    return out;
  },
  // Ilmiy KPI: the own score on top, bands split by whose they are, what is under review, the plan last
  async "the KPI page says whose each band is"() {
    await open("#/ilmiy-kpi");
    const r = await evaluate(`({ hero: document.querySelector(".kpi-hero").innerText.replace(/\\s+/g, " "),
      groups: [...document.querySelectorAll(".kpi-bands tr.group")].map((x) => x.textContent),
      dept: [...document.querySelectorAll(".kpi-bands tbody:last-child td.strong")].map((x) => x.firstChild.textContent),
      tezis: [...document.querySelectorAll(".kpi-bands tbody:first-of-type tr")].find((x) => /tezis/.test(x.textContent)).innerText.replace(/\\s+/g, " "),
      last: document.querySelector("#view").lastElementChild.className })`);
    const out = [];
    if (!/6\s*\/ 17 ball/.test(r.hero) || !/Tekshiruvda 2 ta tasdiqlansa \+5 ballgacha/.test(r.hero) || !/Rad etilgan 1 ta/.test(r.hero)) out.push("hero: " + r.hero);
    if (r.groups.length !== 2 || !/^O'zimning/.test(r.groups[0]) || !/^Kafedra/.test(r.groups[1])) out.push("groups: " + r.groups);
    if (r.dept.join() !== "Patent (IAP, FAP, SAP)") out.push("department bands: " + r.dept);
    if (!/ 2 1 2 \/ 3 Tekshiruvda/.test(r.tezis)) out.push("works under review are not in the row: " + r.tezis);
    if (!/green-plan/.test(r.last)) out.push("the plan is not last: " + r.last);
    return out;
  },
  // LMS: only the teacher's modules, each with its topics and the planned ones not made yet; a plan with no
  // module waits under them
  async "my modules on the LMS page"() {
    await open("#/lms");
    const out = [];
    const module = (group) => `[...document.querySelectorAll("#view section.lms-module")].find((x) => (x.getAttribute("aria-label") || "").includes("${group}"))`;
    const rows = (el) => evaluate(`Object.fromEntries([...${el}.querySelectorAll("tbody tr")].map((r) => [r.cells[0].textContent, (r.querySelector("[aria-pressed=true]") || r.querySelector(".w-video")).textContent.trim()]))`);
    const day = `document.querySelector('[data-key="plan|KA1406|kunduzgi"]')`, evening = module("K1-ATT-25"), extramural = module("S1-ATT-24");
    const d = await rows(day), e = await rows(evening), x = await rows(extramural);
    if (Object.keys(d).length !== 22 || d[1] !== "Sirtqidan" || d[2] !== "Yozish kerak" || d[21] !== "Sirtqidan") out.push("kunduzgi, no module: " + JSON.stringify(d));
    if (Object.keys(e).length !== 15 || e[14] !== "Sirtqidan" || e[15] !== "Yozish kerak") out.push("kechki: " + JSON.stringify(e));
    if (Object.keys(x).length !== 6 || x[1] !== "bor" || x[3] !== "Yozildi") out.push("sirtqi: " + JSON.stringify(x));
    const sums = await evaluate(`${evening}.querySelector(".lms-counts").innerText.replace(/\\s+/g, " ")`);
    if (!/Tasdiqlangan 0\/15 mavzu/.test(sums)) out.push("approved count: " + sums);
    const first = await evaluate(`${evening}.querySelector("tbody td.w-title").textContent`);
    if (first !== "1-mavzu. Kiberxavfsizlikning asosiy tushunchalari") out.push("kechki is not named as the site names topics: " + first);
    const text = await evaluate(`document.getElementById("view").innerText`);
    if (!/LMS modullarim/.test(text) || /Bulutli|tuzilmasi|Fan nomi|[Ss]illabus/.test(text)) out.push("the LMS page still shows the taught subjects, or has no heading");
    const key = "video|102|A2|yozildi";
    await evaluate(`(() => { const b = document.querySelector('[data-key="${key}"]'); b.focus(); b.click(); })()`);
    await sleep(500);
    const after = await evaluate(`({ focus: document.activeElement.dataset.key, pressed: document.querySelector('[data-key="${key}"]').getAttribute("aria-pressed"), sum: ${evening}.querySelector(".lms-videos").textContent })`);
    if (after.focus !== key || after.pressed !== "true" || !/10 yozish kerak · 1 yozildi · 4 sirtqidan/.test(after.sum)) out.push("after a choice: " + JSON.stringify(after));
    await evaluate(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Reja qo'shish").click()`);
    await evaluate(`(() => { const f = document.querySelector("#sheet form"); f.subject.value = "Algoritmlash"; f.code.value = "al1"; f.form.value = "kechki"; f.topics.value = "A1 Kirish\\n2. Sikllar"; f.requestSubmit(); })()`);
    await sleep(500);
    const added = await evaluate(`({ open: document.getElementById("sheet").open, text: document.querySelector('[data-key="plan|AL1|kechki"]')?.innerText })`);
    if (added.open || !/Kechki · Algoritmlash · AL1 · 2 ta mavzu/.test(added.text || "")) out.push("plan not added: " + JSON.stringify(added));
    return out;
  },
  // the taught subjects have their own page, without the heading row of the site's table
  async "taught subjects are apart from the LMS"() {
    await open("#/fanlar");
    const r = await evaluate(`({ rows: [...document.querySelectorAll(".lms-subjects tbody tr .strong")].map((x) => x.textContent), text: document.getElementById("view").innerText, nav: document.querySelector('.side-nav a[data-nav="subjects"]').getAttribute("aria-current") })`);
    const out = [];
    if (r.rows.length !== 2 || !/^Bulutli/.test(r.rows[0]) || /Fan nomi/.test(r.text)) out.push("subjects: " + JSON.stringify(r.rows));
    if (/Kiberxavfsizlik/.test(r.text)) out.push("an LMS module is on the subjects page");
    if (r.nav !== "page") out.push("the menu does not mark the page");
    await open("#/kutayotgan");
    const tasks = await evaluate(`[...document.querySelectorAll('#view a[href="#/fanlar"]')].map((a) => a.textContent).join("|")`);
    if (!/Sillabus yo'q: Bulutli/.test(tasks) || /Fan nomi/.test(tasks)) out.push("Kutayotgan: " + tasks);
    return out;
  },
  // UX-07: a rejected form shows its error inside the sheet, marks the field, and shows no toast
  async "error inside the sheet"() {
    await open("#/qarzlar");
    await evaluate(`document.querySelector("button.small").click()`);
    await sleep(200);
    await evaluate(`(() => { const t = document.querySelector('#sheet [name="time"]'); t.removeAttribute("pattern"); t.value = "25:99"; document.querySelector("#sheet form").requestSubmit(); })()`);
    await sleep(500);
    const r = await evaluate(`({ err: document.getElementById("sheet-error").textContent, hidden: document.getElementById("sheet-error").hidden, invalid: document.activeElement?.getAttribute("name") + "/" + document.activeElement?.getAttribute("aria-invalid"), open: document.getElementById("sheet").open, toast: !document.getElementById("msg").hidden })`);
    const out = [];
    if (r.hidden || !/vaqt/.test(r.err)) out.push("no message in the sheet: " + JSON.stringify(r));
    if (r.invalid !== "time/true") out.push("field not marked and focused: " + r.invalid);
    if (!r.open) out.push("the sheet closed");
    if (r.toast) out.push("a toast was shown as well");
    return out;
  },
  // UX-16: the students' page offers a name filter once the list is long, and the list works without it
  async "public page filter"() {
    await open("#/qarzlar");
    const token = await evaluate(`(async () => {
      const H = { "X-Requested-With": "attendance", "Content-Type": "application/json" };
      const st = (await (await fetch("/api/students")).json()).students.filter((x) => x.active);
      for (const x of st) await fetch("/api/sessions/8/students/" + x.id, { method: "PUT", headers: H, body: JSON.stringify({ present: false }) });
      return (await (await fetch("/api/retake-share", { method: "POST", headers: H, body: JSON.stringify({ title: "T" }) })).json()).share.token;
    })()`);
    const out = [];
    await send("Page.navigate", { url: base + "/q/" + token }); await sleep(600);
    const total = await evaluate(`document.querySelectorAll(".public-list > section").length`);
    if (total < 11) out.push("only " + total + " students on the page");
    if (await evaluate(`document.getElementById("public-find").hidden`)) out.push("filter not shown");
    await evaluate(`(() => { const i = document.querySelector("#public-find input"); i.value = "karimov"; i.dispatchEvent(new Event("input")); })()`);
    const shown = await evaluate(`[...document.querySelectorAll(".public-list > section")].filter((c) => !c.hidden).map((c) => c.querySelector("h2 span").textContent)`);
    if (shown.length !== 1 || !/Karimova/.test(shown[0])) out.push("filter shows " + JSON.stringify(shown));
    await evaluate(`(() => { const i = document.querySelector("#public-find input"); i.value = "zzz"; i.dispatchEvent(new Event("input")); })()`);
    if (await evaluate(`document.getElementById("public-none").hidden`)) out.push("no 'not found' note");
    // put the demo back
    await open("#/qarzlar");
    await evaluate(`fetch("/api/sessions/8/all-present", { method: "POST", headers: { "X-Requested-With": "attendance" } })`);
    await evaluate(`fetch("/api/retake-share", { method: "DELETE", headers: { "X-Requested-With": "attendance" } })`);
    return out;
  },
  // UX-15: typing "dav" in the palette offers to start today's course lesson, and Enter does it
  async "palette starts attendance"() {
    await open("#/");
    const id = await evaluate(`(async () => {
      const H = { "X-Requested-With": "attendance", "Content-Type": "application/json" };
      const ss = (await (await fetch("/api/sessions")).json()).sessions;
      for (const x of ss.filter((x) => x.date === today())) await fetch("/api/sessions/" + x.id, { method: "DELETE", headers: H });
      return true; })()`);
    await send("Page.reload"); await sleep(900);
    await evaluate(`document.getElementById("open-palette").click()`);
    await sleep(700);
    await evaluate(`(() => { const i = document.getElementById("palette-input"); i.value = "dav"; i.dispatchEvent(new Event("input")); })()`);
    const first = await evaluate(`document.querySelector("#palette-list li a span")?.textContent`);
    // today's lesson is offered only while there is one still to take; the sync action is always there
    const offered = await evaluate(`(async () => { const { sessions } = await (await fetch("/api/sessions")).json();
      const e = nextEntry(lessonContext(sessions, null, new Set()), today(), nowTime()); return !!e && e.kind === "course" && e.date === today(); })()`);
    const out = [];
    if (offered) {
      if (!/^Davomatni (boshlash|davom ettirish)/.test(first || "")) return ["first palette item for 'dav' is «" + first + "»"];
      await evaluate(`document.getElementById("palette-input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
      await sleep(900);
      const hash = await evaluate(`location.hash`);
      if (!/^#\/dars\/\d+$/.test(hash)) out.push("Enter did not open a lesson: " + hash);
    } else if (/^Davomatni/.test(first || "")) out.push("a lesson is offered but none is on today");
    await open("#/");
    await evaluate(`document.getElementById("open-palette").click()`);
    await sleep(500);
    await evaluate(`(() => { const i = document.getElementById("palette-input"); i.value = "sinx"; i.dispatchEvent(new Event("input")); })()`);
    await sleep(300);
    if (!(await evaluate(`[...document.querySelectorAll("#palette-list span")].some((x) => x.textContent === "Hozir sinxronlash")`))) out.push("no sync action in the palette");
    return out;
  },
  // BUG-12: once the semester is over no course lesson is generated, and none is reported missing
  async "semester bounds"() {
    await open("#/");
    return evaluate(`(async () => {
      const t = today(), out = [];
      const inside = lessonContext([], null, new Set(), { start: shiftDay(t, -20), end: shiftDay(t, 20) });
      const over = lessonContext([{ date: shiftDay(t, -30), para: 1, finished_at: 1, total: 1, came: 1 }], null, new Set(), { start: shiftDay(t, -40), end: shiftDay(t, -1) });
      const week = [...Array(14).keys()].map((i) => shiftDay(t, i - 7));
      if (!entriesFor(week, inside).some((e) => e.kind === "course")) out.push("no course lessons inside the semester");
      if (entriesFor(week.filter((d) => d >= t), over).some((e) => e.kind === "course")) out.push("course lessons generated after the semester");
      const gaps = courseGaps(over, t, "23:59").filter((e) => e.date > shiftDay(t, -1));
      if (gaps.length) out.push(gaps.length + " missing-attendance items after the semester ended");
      return out;
    })()`);
  },
  // FEAT-02: unpaid debts show inline oral questions + practical exercises, shuffle in place, and save custom overrides
  async "retake questions"() {
    await open("#/guruh/qarzlar");
    const out = [];
    const first = await evaluate(`(() => {
      const box = document.querySelector(".q-box");
      if (!box) return null;
      const tr = box.closest("tr");
      return {
        oral: box.querySelectorAll(".q-oral").length,
        tasks: box.querySelectorAll(".q-task").length,
        texts: [...box.querySelectorAll(".q-text")].map((x) => x.textContent),
        studentHref: tr.querySelector("a.person")?.getAttribute("href") || "",
      };
    })()`);
    if (!first || !first.oral || !first.tasks) return ["missing inline questions on unpaid debts: " + JSON.stringify(first)];

    await evaluate(`document.querySelector('.q-box .q-act[data-act="shuffle"]').click()`);
    const shuffled = await evaluate(`[...document.querySelector(".q-box").querySelectorAll(".q-text")].map((x) => x.textContent)`);
    if (JSON.stringify(shuffled) === JSON.stringify(first.texts)) out.push("shuffle did not change displayed questions");

    await evaluate(`document.querySelector('.q-box .q-act[data-act="edit"]').click()`);
    await sleep(150);
    const prefilled = await evaluate(`({ open: document.getElementById("sheet").open, oral: document.querySelector('#sheet textarea[name="oral"]')?.value.trim() || "", tasks: document.querySelector('#sheet textarea[name="tasks"]')?.value.trim() || "" })`);
    if (!prefilled.open || !prefilled.oral || !prefilled.tasks) return [...out, "edit sheet did not open with prefilled lists: " + JSON.stringify(prefilled)];

    await evaluate(`(() => {
      document.querySelector('#sheet textarea[name="oral"]').value = "Maxsus test savoli?";
      document.querySelector('#sheet textarea[name="tasks"]').value = "Maxsus amaliy masala.";
      document.querySelector("#sheet form").requestSubmit();
    })()`);
    await sleep(600);
    const saved = await evaluate(`document.querySelector(".q-box")?.textContent || ""`);
    if (!saved.includes("Maxsus test savoli?") || !saved.includes("Maxsus amaliy masala.")) out.push("saved custom questions missing on qarzlar: " + saved);

    if (!first.studentHref) return [...out, "missing student href on debt row"];
    await open(first.studentHref);
    const onStudent = await evaluate(`document.querySelector("tr.q-subrow .q-box")?.textContent || ""`);
    if (!onStudent.includes("Maxsus test savoli?") || !onStudent.includes("Maxsus amaliy masala.")) out.push("custom questions missing on student profile: " + onStudent);

    await evaluate(`document.querySelector('tr.q-subrow .q-box .q-act[data-act="edit"]').click()`);
    await sleep(150);
    await evaluate(`[...document.querySelectorAll("#sheet button")].find((b) => b.textContent === "Standartga qaytarish").click()`);
    await sleep(600);
    const restored = await evaluate(`({ text: document.querySelector("tr.q-subrow .q-box")?.textContent || "", oral: document.querySelectorAll("tr.q-subrow .q-oral").length, tasks: document.querySelectorAll("tr.q-subrow .q-task").length })`);
    if (restored.text.includes("Maxsus test savoli?") || !restored.oral || !restored.tasks) out.push("defaults did not restore cleanly: " + JSON.stringify(restored));
    return out;
  },
  // UX-17: pressing Enter in Mavzu saves the topic in place without finalizing or leaving the lesson
  async "topic enter does not finish lesson"() {
    const id = await evaluate(`(async () => {
      const r = await fetch("/api/sessions", { method: "POST", headers: { "X-Requested-With": "attendance", "Content-Type": "application/json" }, body: JSON.stringify({ date: "2030-01-08", para: 1 }) });
      return (await r.json()).id; })()`);
    await open("#/dars/" + id);
    const out = [];
    await evaluate(`(() => {
      const i = document.querySelector('input[name="topic"]');
      i.value = "Rekursiya asoslari";
      i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    })()`);
    await sleep(450);
    const hash = await evaluate(`location.hash`);
    if (hash !== "#/dars/" + id) out.push("Enter in topic navigated away to " + hash);
    const s = await evaluate(`fetch("/api/sessions/${id}").then((r) => r.json())`);
    if (s.topic !== "Rekursiya asoslari") out.push("topic was not saved: " + JSON.stringify(s.topic));
    if (s.finished_at) out.push("Enter in topic accidentally finished the session");
    await evaluate(`fetch("/api/sessions/${id}", { method: "DELETE", headers: { "X-Requested-With": "attendance" } })`);
    return out;
  },
  async "load override and substitute"() {
    await open("#/yuklama");
    const out = [];
    const kpiCount = await evaluate(`document.querySelectorAll(".load-kpis .load-kpi").length`);
    if (kpiCount !== 4) out.push("want 4 load KPI cells, got " + kpiCount);
    await evaluate(`(() => {
      const row = [...document.querySelectorAll("table.load tr.line")].find((tr) => tr.textContent.includes("14-OHI-26"));
      row.querySelector("button.plan-edit").click();
    })()`);
    await sleep(150);
    await evaluate(`(() => {
      [...document.querySelectorAll("#sheet button")].find((b) => b.textContent === "O'rniga kirilgan").click();
      const inp = document.getElementById("load-edit-hours");
      inp.value = "2";
      document.getElementById("load-edit-note").value = "1 marta o'rniga kirdim";
      document.querySelector("#sheet form").requestSubmit();
    })()`);
    await sleep(600);
    const subRow = await evaluate(`(() => {
      const row = [...document.querySelectorAll("table.load tr.line")].find((tr) => tr.textContent.includes("14-OHI-26"));
      return { text: row?.textContent || "", plan: row?.querySelector("button.plan-edit")?.textContent || "", orig: row?.querySelector(".plan-orig")?.textContent || "" };
    })()`);
    if (!subRow.text.includes("O'rniga") || subRow.plan !== "2" || subRow.orig !== "30") out.push("substitute edit mismatch: " + JSON.stringify(subRow));
    await evaluate(`(() => {
      const row = [...document.querySelectorAll("table.load tr.line")].find((tr) => tr.textContent.includes("14-OHI-26"));
      row.querySelector("button.load-edit-btn").click();
    })()`);
    await sleep(150);
    await evaluate(`(() => {
      [...document.querySelectorAll("#sheet button")].find((b) => b.textContent === "Hisobdan chiqarish").click();
      document.querySelector("#sheet form").requestSubmit();
    })()`);
    await sleep(600);
    const excluded = await evaluate(`({
      inTable: [...document.querySelectorAll("table.load tr.line")].some((tr) => tr.textContent.includes("14-OHI-26")),
      exText: document.querySelector(".load-excluded")?.textContent || "",
    })`);
    if (excluded.inTable || !excluded.exText.includes("14-OHI-26")) out.push("exclude failed: " + JSON.stringify(excluded));
    await evaluate(`[...document.querySelectorAll(".load-excluded button")].find((b) => b.textContent === "Qaytarish").click()`);
    await sleep(600);
    const restored = await evaluate(`(() => {
      const row = [...document.querySelectorAll("table.load tr.line")].find((tr) => tr.textContent.includes("14-OHI-26"));
      return { plan: row?.querySelector("button.plan-edit")?.textContent || "", hasEx: !!document.querySelector(".load-excluded") };
    })()`);
    if (restored.plan !== "30" || restored.hasEx) out.push("restore failed: " + JSON.stringify(restored));
    return out;
  },
};
// the new-semester flow archives every student and moves the semester: it runs after all the others
{ const last = FLOWS["zz new semester"]; delete FLOWS["zz new semester"]; FLOWS["zz new semester"] = last; }
for (const [name, fn] of Object.entries(FLOWS)) {
  try { report("flow", name, await fn()); } catch (err) { report("flow", name, [String(err)]); }
}

for (const check of Object.keys(EXPECTED)) if (!expectedSeen.has(check)) console.log(`note: "${check}" passes now: remove it from EXPECTED`);
ws.close();
if (failures.length) {
  console.log(`\n${failures.length} failure(s):\n  ` + failures.join("\n  "));
  if (appLog.includes("level=ERROR")) console.log("\nserver log:\n" + appLog);
  process.exit(1);
}
console.log(`e2e ok: ${ROUTES.length} routes × ${SIZES.length} sizes × 2 themes, timetable at ${TIMETABLE_WIDTHS.length} widths, ${Object.keys(FLOWS).length} flow(s)` + (shots ? `; screenshots in ${shots}` : ""));
process.exit(0);
