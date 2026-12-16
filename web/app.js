"use strict";
// pure logic lives in web/lib (tested by node --test); the page binds it to today and the clock
const { TZ, WEEKDAYS, MONTHS, PARA_TIMES, shiftDay, dowOf, weekday, longDay, shortDate, monthTitle, capital, inputDay, periodKey, periodTitle } = Dates;
const { COURSE, HOURS_PER_PARA, canonSubject, fmtRoom, fmtType, isSirtqi, normTitle, sameWork, plainName, typedName, workSteps, defaultSteps, stepsFor, itemKind, MENTOR_GROUPS, isNbItem, itemNote, GRADED_BY_OTHERS, SKIPPED } = Rules;
const { cancelKey, entriesFor, paraOver, courseGaps, nextEntry, entryInfo, sameClass, nextOfClass } = Timetable;
const { PARA_SLACK, needPct, total, lineKey, sessionWindows, groupByPeriod } = Load;
const { ustamaFigure } = Ustama;
const { reportDue, isOpenLessonItem, openLessonStages } = OpenLessons;
const { planStage } = Plans;
const { fmtNum, pct, hrs, h1, pct1, signed, noteLessons, cleanText } = Format;
const { resolve: resolveQuestions, pick: pickQuestions } = Questions;
function dayText(iso) { return Dates.dayText(iso, today()); }
function relDay(iso) { return Dates.relDay(iso, today()); }
function parseDay(text) { return Dates.parseDay(text, today()); }
// this semester's debts only: an earlier semester's are kept, but are not what needs doing now
const inSemesterNow = (iso) => !semesterNow.start || iso >= semesterNow.start;
function thisSemester(r) {
  const items = r.items.filter((x) => inSemesterNow(x.date)), retaken = items.filter((x) => x.retake_at).length;
  return { ...r, items, missed: items.length, retaken, owed: items.length - retaken, older: r.items.length - items.length };
}
const lessonContext = (sessions, data, cancelled, semester = semesterNow) => Timetable.lessonContext(sessions, data, cancelled, semester);
const computeLoad = (data, sessions, coursePlan, cancelled) => Load.computeLoad(data, sessions, coursePlan, cancelled, semesterNow, today(), nowTime());
const loadPace = (data, sessions, coursePlan, cancelled, semester, plans) => Load.loadPace(data, sessions, coursePlan, cancelled, semester, today(), nowTime(), plans);
const ustamaOpen = (data, marks, month, progress) => Ustama.ustamaOpen(data, marks, month, progress, today());
// the bonus items are due by the 20th: "bugun", "ertaga" or "3 kundan keyin", and the date itself ("20-dekabr")
const dueWhen = (days) => days <= 0 ? "bugun" : days === 1 ? "ertaga" : days + " kundan keyin";
const dueDate = () => shortDate(Ustama.ustamaDue(today()));
// a site open lesson counts as held once its para has ended
const openLessonOver = (t, now) => (o) => paraOver({ date: o.date, para: Number(o.para) }, t, now);
// the "Ochiq dars" bonus item as the site's open lessons carry it: which stages the site shows done (auto) and,
// with the teacher's ticks (bits), which are done; null for other items
function openLessonAuto(data, title, steps, bits, month) {
  if (!isOpenLessonItem(title) || !steps.length) return null;
  const t = today();
  return openLessonStages(steps, bits, data && data.open_lessons, month, t, openLessonOver(t, nowTime()));
}
// the month's ticks as the rules read them: what the site settles (open lesson, article, LMS) is ticked
const siteMarks = (data, marks, progress, month) => Ustama.effectiveMarks(data, marks, progress, month, today(), openLessonOver(today(), nowTime()));
const planHeld = (p) => Plans.planHeld(p, today(), nowTime());
const planTaught = (p) => Plans.planTaught(p, today(), nowTime());
const coveredTopics = (info, sessions) => Plans.coveredTopics([...planCache.plans.values()], info, sessions, today(), nowTime());
const suggestTopic = (info, sessions) => Plans.suggestTopic([...planCache.plans.values()], planCache.topics, info, sessions || planCache.sessions, today(), nowTime());

const view = document.getElementById("view");
const msgBox = document.getElementById("msg");
const confirmBox = document.getElementById("confirm");
const sheetBox = document.getElementById("sheet");

const SITE = "https://digital.oxu.uz";

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/* ------------------------------------------------------------ icons */
// Lucide icons (ISC, web/icons/LICENSE-Lucide.txt), copied from lucide-static 1.91.0: one set, no others.
// Each is the inner markup of a 24×24 stroke icon; icon() puts it in an <svg>.
const ICONS = {
  check: `<path d="M20 6 9 17l-5-5" />`,
  x: `<path d="M18 6 6 18" /><path d="m6 6 12 12" />`,
  undo: `<path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" />`,
  "st-todo": `<circle cx="12" cy="12" r="10" />`,
  "st-active": `<circle cx="12" cy="12" r="1" /><circle cx="12" cy="12" r="10" />`,
  "st-done": `<circle cx="12" cy="12" r="10" /><path d="m16 9-5.5 5.5L8 12" />`,
  "st-missed": `<circle cx="12" cy="12" r="10" /><path d="m15 9-6 6" /><path d="m9 9 6 6" />`,
  "st-unknown": `<path d="M10.1 2.182a10 10 0 0 1 3.8 0" /><path d="M13.9 21.818a10 10 0 0 1-3.8 0" /><path d="M17.609 3.721a10 10 0 0 1 2.69 2.7" /><path d="M2.182 13.9a10 10 0 0 1 0-3.8" /><path d="M20.279 17.609a10 10 0 0 1-2.7 2.69" /><path d="M21.818 10.1a10 10 0 0 1 0 3.8" /><path d="M3.721 6.391a10 10 0 0 1 2.7-2.69" /><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7" />`,
  back: `<path d="m15 18-6-6 6-6" />`,
  forward: `<path d="m9 18 6-6-6-6" />`,
  plus: `<path d="M5 12h14" /><path d="M12 5v14" />`,
  calendar: `<path d="M8 2v3" /><path d="M16 2v3" /><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" />`,
  search: `<path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" />`,
  alert: `<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" />`,
  clock: `<circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />`,
  up: `<path d="m18 15-6-6-6 6" />`,
  down: `<path d="m6 9 6 6 6-6" />`,
  dot: `<circle cx="12" cy="12" r="1" />`,
  plan: `<rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4" /><path d="M12 16h4" /><path d="M8 11h.01" /><path d="M8 16h.01" />`,
  pin: `<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" /><circle cx="12" cy="10" r="3" />`,
  chart: `<path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" />`,
  users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path d="M16 3.128a4 4 0 0 1 0 7.744" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="4" />`,
  award: `<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526" /><circle cx="12" cy="8" r="6" />`,
  book: `<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />`,
  bell: `<path d="M10.268 21a2 2 0 0 0 3.464 0" /><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />`,
  sync: `<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" /><path d="M16 16h5v5" />`,
  edit: `<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" />`,
  sun: `<circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />`,
  moon: `<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />`,
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "icon icon-" + name })) svg.setAttribute(k, v);
  svg.innerHTML = ICONS[name];   // a constant above, never data
  return svg;
}

/* ------------------------------------------------------------ formatting */
function today() { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); }
function timeText(ts) { return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ts * 1000)); }
function nowTime() { return timeText(Date.now() / 1000); }
function paraText(p) { return p ? (COURSE.slotOf[p] || p) + "-para" : ""; }
// a course lesson's attendance: taken, still being taken, or left unfinished after the para ended
const sessionEntry = (s) => ({ kind: "course", date: s.date, para: COURSE.slotOf[s.para] || s.para, appPara: s.para, session: s });
// a student's attendance thresholds, as the code has used them: at risk below 75% once there are 4 lessons
// (Talabalar, Bugun), a warning below 85% (the meters and the lesson trend); a debt is a lesson missed and not
// yet retaken, and it waits too long after 14 days (Qarzlar)
const RISK_RATE = 75, WATCH_RATE = 85, RISK_LESSONS = 4, DEBT_DAYS = 14;
const rateTone = (rate) => (rate < RISK_RATE ? "bad" : rate < WATCH_RATE ? "warn" : "ok");
// a student's one badge: archived, at risk, owing, attendance under watch, else fine
function studentBadge(x) {
  if (!x.active) return badge("Arxiv");
  if (x.lessons >= RISK_LESSONS && x.rate < RISK_RATE) return badge("Xavf", "bad", "alert");
  if (x.owed > 0) return badge(x.owed + " ta qarz", "warn");
  if (x.lessons >= RISK_LESSONS && x.rate < WATCH_RATE) return badge("Kuzatuvda", "warn");
  return badge("Me'yorda", "ok");
}
// one set of marks for a student in a lesson, on every page: came, missed, missed and retaken
const MARKS = { came: ["Keldi", "ok", "check"], missed: ["Kelmadi", "bad", "x"], retaken: ["Topshirdi", "ok", "undo"] };
const markOf = (r) => (r.present ? "came" : r.retake_at ? "retaken" : "missed");
const attMark = (key) => badge(...MARKS[key]);
const cellLabel = (td, text) => { td.dataset.label = text; return td; };
function sessionChip(s) {
  return s.finished_at ? badge("Olingan", "ok", "check") : paraOver(sessionEntry(s), today(), nowTime()) ? badge("Tugatilmagan", "warn") : badge("Olinmoqda", "neutral");
}
function span(s) { return s.finished_at ? timeText(s.started_at) + "–" + timeText(s.finished_at) : timeText(s.started_at); }
function retakeText(x) { return dayText(x.retake_at) + (x.retake_time ? " " + x.retake_time : "") + (x.retake_room ? ", " + x.retake_room : ""); }

/* ------------------------------------------------------------ small components */
// How old the site's data on a page is. Nothing while it is under two hours old; a quiet line under a
// day; a red one after that, when the session has most likely died. A sync that failed in part says so.
const AGE_SOON = 2 * 3600, AGE_OLD = 24 * 3600;
function ageLine(data, section, note) {
  if (!data) return null;
  const at = (data.fetched && data.fetched[section]) || 0, age = at ? Date.now() / 1000 - at : Infinity;
  const partial = (data.warnings || []).map((w) => w.split(":")[0]);
  if (age < AGE_SOON && !partial.length) return null;
  const old = age >= AGE_OLD;
  const text = !at ? "Bu ma'lumot hali o'qilmagan." : age < AGE_SOON ? "" : age < AGE_OLD ? "Ma'lumot " + Math.floor(age / 3600) + " soat oldingi."
    : "Ma'lumot " + Math.floor(age / 86400) + " kun oldingi" + " (" + stamp(at) + ").";
  return h("p", { class: "age-line" + (old ? " old" : ""), role: "status" }, icon(old ? "alert" : "clock"),
    text ? h("span", { text: text + (old && note ? " " + note : "") }) : null,
    partial.length ? h("span", { class: "muted", text: "Qisman yangilangan: " + partial.join(", ") + " o'qilmadi." }) : null,
    h("a", { href: "#/sozlamalar", text: "Sinxronlash" }));
}
const withAge = (data, section, note, head) => [head, ageLine(data, section, note)];

// the one badge (web/UI-RULES.md 1): a status in one of four tones; no tone is neutral
const TONES = new Set(["ok", "warn", "bad", "neutral"]);
function badge(text, tone, iconName) {
  if (tone && !TONES.has(tone)) throw new Error("badge tone: " + tone);
  return h("span", { class: "badge" + (tone && tone !== "neutral" ? " " + tone : "") }, iconName ? icon(iconName) : null, text);
}
function meter(value, tone) {          // value 0..100; optional tone: "ok" | "mid" | "low"
  const fill = h("i");
  if (value !== null && value !== undefined) fill.style.setProperty("--v", Math.max(0, Math.min(100, value)));
  return h("span", { class: "meter" + (tone ? " " + tone : ""), "aria-hidden": "true" }, fill);
}
function tile(label, value, note) { return h("div", { class: "tile" }, h("span", { class: "label", text: label }), h("b", { text: String(value) }), note ? h("span", { class: "note", text: note }) : null); }
function pageHead(title, sub, ...actions) {
  return h("header", { class: "page-head" }, h("div", {}, h("h1", { text: title }), sub ? h("p", { class: "sub" }, sub) : null), actions.length ? h("div", { class: "head-actions" }, actions) : null);
}
function emptyState(iconName, title, desc, action, tone = "muted") {
  return h("div", { class: "card empty" },
    h("span", { class: "stat-ico empty-ico tone-" + tone, "aria-hidden": "true" }, icon(iconName)),
    h("p", { class: "empty-title", text: title }),
    desc ? h("p", { class: "empty-desc", text: desc }) : null,
    action || null);
}
function greetingUz() {
  const hr = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date()));
  return hr >= 5 && hr < 12 ? "Xayrli tong" : hr < 18 ? "Xayrli kun" : hr < 22 ? "Xayrli kech" : "Xayrli tun";
}
function studentAvatar(name, size = "md") {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : String(name || "?").slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < String(name).length; i++) hash = (hash * 31 + String(name).charCodeAt(i)) | 0;
  const idx = (Math.abs(hash) % 6) + 1;
  return h("span", { class: "avatar avatar-" + size + " av-" + idx, "aria-hidden": "true", text: letters });
}
function miniColumns(items, opts = {}) {
  const box = h("div", { class: "mini-cols" + (opts.refPct !== undefined ? " has-ref" : "") });
  for (const x of items) {
    const fill = h("i", { class: "mcol-fill" + (x.tone ? " tone-" + x.tone : "") });
    fill.style.setProperty("--h", Math.max(0, Math.min(100, x.pct || 0)));
    const sub = x.subPct ? h("s", { class: "mcol-sub" }) : null;
    if (sub) sub.style.setProperty("--sh", Math.max(0, Math.min(100 - (x.pct || 0), x.subPct)));
    const ref = opts.refPct !== undefined ? h("span", { class: "mcol-ref", "aria-hidden": "true" }) : null;
    if (ref) ref.style.setProperty("--ref", Math.max(0, Math.min(100, opts.refPct)));
    const bar = h("span", { class: "mcol-track", "aria-hidden": "true" }, fill, sub, ref);
    const kids = [
      x.value !== undefined && x.value !== "" ? h("span", { class: "mcol-val mono", text: String(x.value) }) : null,
      bar,
      h("span", { class: "mcol-label", text: x.label }),
    ].filter(Boolean);
    box.append(x.href
      ? h("a", { class: "mcol" + (x.active ? " is-active" : ""), href: x.href, title: x.title || null, "aria-label": x.ariaLabel || x.title || x.label }, kids)
      : h("div", { class: "mcol" + (x.active ? " is-active" : ""), title: x.title || null }, kids));
  }
  requestAnimationFrame(() => { box.scrollLeft = box.scrollWidth; });   // on a phone the chart scrolls; the newest column shows first
  return box;
}
function themeThumb(mode) {
  const pane = (cls) => h("span", { class: "tt-pane " + cls },
    h("i", { class: "tt-side" }),
    h("span", { class: "tt-win" },
      h("i", { class: "tt-ctx" }),
      h("span", { class: "tt-body" }, h("i", { class: "tt-spot" }), h("span", { class: "tt-cards" }, h("i"), h("i")))));
  return h("span", { class: "theme-thumb is-" + mode, "aria-hidden": "true" },
    mode === "auto" ? [pane("is-light"), pane("is-dark")] : pane("is-" + mode));
}
function back(href, text) { return h("a", { class: "back", href }, icon("back"), text); }
// the browser draws type=date in its own locale, so people type dd.mm.yyyy and the calendar stays one click away
let dateFieldSeq = 0;
function dateField(name, value) {
  const errId = "df-err-" + (++dateFieldSeq);
  const native = h("input", { type: "date", name, value, class: "date-native", tabindex: "-1", "aria-hidden": "true", "aria-label": "Sana" });
  const text = h("input", { type: "text", inputmode: "numeric", value: inputDay(value), placeholder: "kk.oo.yyyy", maxlength: "10", autocomplete: "off", required: true });
  const errEl = h("small", { id: errId, class: "field-err", role: "alert", hidden: true });
  let sent = value;   // the date listeners last heard about; typing only tells them once the field is left
  const setErr = (showErr) => {
    if (showErr) {
      errEl.textContent = "Sanani kk.oo.yyyy ko'rinishida yozing, masalan 15.11.2026";
      errEl.hidden = false;
      text.setAttribute("aria-invalid", "true");
      text.setAttribute("aria-describedby", errId);
    } else {
      errEl.hidden = true;
      errEl.textContent = "";
      text.removeAttribute("aria-invalid");
      text.removeAttribute("aria-describedby");
    }
  };
  const read = () => {
    const iso = parseDay(text.value);
    text.setCustomValidity(iso ? "" : "Sanani kk.oo.yyyy ko'rinishida yozing");   // blocks submit even before the field is left
    if (iso) native.value = iso;
    return iso;
  };
  text.addEventListener("input", () => { if (read()) setErr(false); });
  text.addEventListener("blur", () => {
    const iso = read();
    setErr(!iso);
    if (!iso) return;
    text.value = inputDay(iso);
    if (iso !== sent) { sent = iso; native.dispatchEvent(new Event("change")); }
  });
  native.addEventListener("change", () => { if (native.value) { sent = native.value; text.value = inputDay(native.value); read(); setErr(false); } });
  const wrap = h("div", { class: "date-field-wrap" },
    h("div", { class: "date-field" }, text, native,
      h("button", { type: "button", class: "date-pick", "aria-label": "Kalendarni ochish", onclick: () => { try { native.showPicker(); } catch (err) { text.focus(); } } }, icon("calendar"))),
    errEl);
  wrap.input = native;
  return wrap;
}
function field(label, control, cls) { return h("label", { class: "field" + (cls ? " " + cls : "") }, h("span", { text: label }), control); }
function linkRow(href, cells, cls) {   // a table row that opens a page; the first link stays the keyboard target
  return h("tr", { class: "link" + (cls ? " " + cls : ""), onclick: (e) => { if (!e.target.closest("a, button, input, .q-box")) location.hash = href; } }, cells);
}

/* ------------------------------------------------------------ data */
// A session that ended while the page was open: one password prompt over the page, shared by every
// request that found it so; what was being typed stays where it is. Resolves once logged in again.
let relogin = null;
function reloginPrompt() {
  if (relogin) return relogin;
  const box = document.getElementById("relogin"), form = box.querySelector("form"), input = form.elements.password, err = box.querySelector(".login-error");
  relogin = new Promise((resolve) => {
    err.textContent = ""; input.value = "";
    const submit = async (e) => {
      e.preventDefault();
      let r = null;
      try {
        r = await fetch("/api/login", { method: "POST", headers: { "X-Requested-With": "attendance", "Content-Type": "application/json" }, body: JSON.stringify({ password: input.value }) });
      } catch (x) { /* shown below */ }
      if (r && r.ok) { form.removeEventListener("submit", submit); box.close(); relogin = null; resolve(); return; }
      err.textContent = r ? ((await r.json().catch(() => ({}))).error || "Xato: " + r.status) : "Server bilan aloqa yo'q";
      input.select();
    };
    form.addEventListener("submit", submit);
    box.showModal();
    input.focus();
  });
  return relogin;
}
document.getElementById("relogin").addEventListener("cancel", (e) => e.preventDefault());   // only the password closes it

// /api/oxu is tens of KB and only changes when a sync runs or the owner ID changes.
// Keeping the last response in memory makes switching tabs instant; mutations and a newer
// last_sync from /api/oxu/status invalidate it automatically.
let oxuCache = null;

async function api(method, url, body) {
  if (method !== "GET") dayMemo = null;
  if (method === "GET" && url === "/api/oxu") {
    if (oxuCache && oxuCache.value) return oxuCache.value;
    if (oxuCache && oxuCache.pending) return oxuCache.pending;
    const entry = {};
    entry.pending = rawApi(method, url, body, false).then(
      (data) => { if (oxuCache === entry) oxuCache = { value: data }; return data; },
      (err) => { if (oxuCache === entry) oxuCache = null; throw err; }
    );
    oxuCache = entry;
    return entry.pending;
  }
  return rawApi(method, url, body, false);
}

async function rawApi(method, url, body, retried) {
  const opts = { method, headers: { Accept: "application/json" }, cache: "no-store" };
  if (method !== "GET") { opts.headers["X-Requested-With"] = "attendance"; opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body || {}); }
  let r;
  try { r = await fetch(url, opts); } catch (err) { throw new Error("Server bilan aloqa yo'q, internetni tekshiring"); }
  if (r.status === 401 && !retried) { await reloginPrompt(); return rawApi(method, url, body, true); }
  if (r.status === 401) throw new Error("Kirish kerak");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(data.error || "Xato: " + r.status); err.code = data.code || ""; err.field = data.field || ""; throw err; }
  if (method !== "GET" && (url === "/api/oxu/sync" || url === "/api/oxu/owner")) oxuCache = null;
  if (method === "GET" && url === "/api/oxu/status" && oxuCache && oxuCache.value && data.last_sync !== oxuCache.value.synced_at) oxuCache = null;
  return data;
}
let toastTimer, announceFrame;
function announce(text, assertive) {
  const el = document.getElementById(assertive ? "sr-alert" : "sr-announce");
  if (!el) return;
  el.textContent = "";
  cancelAnimationFrame(announceFrame);
  if (!text) return;
  announceFrame = requestAnimationFrame(() => { el.textContent = String(text); });
}
// While a sheet is open an error is shown in it, above its buttons: a toast at the bottom of the page
// can sit behind the dialog's backdrop. field names the control to mark and focus, when the server knows it.
function sheetError(text, field) {
  const box = document.getElementById("sheet-error");
  box.textContent = text; box.hidden = !text;
  sheetBox.querySelectorAll("[aria-invalid]").forEach((x) => { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); });
  const el = text && field ? sheetBox.querySelector('[name="' + field + '"]') : null;
  if (el) { el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", "sheet-error"); el.focus(); }
}
function say(text, ok, hold, field) {   // hold: a progress note that stays until the next message
  if (sheetBox.open && !ok) { msgBox.hidden = true; announce(text, true); return sheetError(text, field); }
  clearTimeout(toastTimer);
  msgBox.textContent = text; msgBox.className = "toast" + (ok ? " ok" : ""); msgBox.hidden = !text;
  msgBox.setAttribute("role", ok ? "status" : "alert");   // a result is polite, an error interrupts
  if (text) announce(text, !ok);
  if (ok && !hold) toastTimer = setTimeout(() => { msgBox.hidden = true; }, 2500);
}
msgBox.addEventListener("click", () => say(""));
// a done thing that can still be taken back: the toast carries the button for ten seconds
function sayUndo(text, undo) {
  say(text, true, true);
  msgBox.append(" ", h("button", { type: "button", class: "quiet toast-undo", text: "Qaytarish", onclick: async (e) => {
    e.stopPropagation();
    if (await act(undo)) say("Qaytarildi", true);
  } }));
  toastTimer = setTimeout(() => { msgBox.hidden = true; }, 10000);
}
async function act(fn) {
  try { if (!msgBox.classList.contains("ok")) say(""); if (sheetBox.open) sheetError(""); return await fn(); } catch (err) { say(err.message, false, false, err.field); return null; }   // a success toast outlives the next navigation
}
function ask(message, okText, danger) {
  const opener = document.activeElement;
  return new Promise((resolve) => {
    confirmBox.querySelector("#confirm-text").textContent = message;
    const ok = confirmBox.querySelector("[value=ok]");
    ok.textContent = okText || "Ha";
    ok.className = danger ? "danger-solid" : "primary";
    confirmBox.returnValue = "";
    confirmBox.addEventListener("close", () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      resolve(confirmBox.returnValue === "ok");
    }, { once: true });
    confirmBox.showModal();
  });
}
let sheetOpener = null;
function openSheet(title, body) {
  if (!sheetBox.open) sheetOpener = document.activeElement;
  sheetError("");
  sheetBox.querySelector("#sheet-title").textContent = title;
  sheetBox.querySelector("#sheet-body").replaceChildren(body);
  if (!sheetBox.open) sheetBox.showModal();
}
sheetBox?.addEventListener("close", () => {
  const opener = sheetOpener;
  sheetOpener = null;
  if (opener?.isConnected && !document.querySelector("dialog[open]")) opener.focus({ preventScroll: true });
});
document.getElementById("sheet-close")?.addEventListener("click", () => sheetBox.close());
for (const dlg of [sheetBox, confirmBox, document.getElementById("palette")]) {
  dlg?.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
}
function syncSubnavBadge(kind, count) {
  const el = document.querySelector('[data-subnav-badge="' + kind + '"]');
  if (!el) return;
  el.textContent = String(count);
  el.hidden = !count;
}
async function refreshBadge() {
  const badge = document.getElementById("owed-badge");
  if (!semesterNow.loaded) await loadSemester();   // the badge counts this semester's debts only
  try {
    const { owed } = thisSemester(await api("GET", "/api/retakes"));
    badge.textContent = String(owed);
    badge.hidden = !owed;
    navName("group", COURSE.group, owed, "qarz");
    syncSubnavBadge("owed", owed);
  } catch (err) { badge.hidden = true; }
  refreshNotes();
  try {
    const { state, last_sync: last, has_cookie: hasCookie, owner } = await api("GET", "/api/oxu/status");
    const qbtn = document.getElementById("quick-sync");
    const canQuick = !!(owner && hasCookie && state !== "expired");
    const lastText = last ? (new Date(last * 1000).toLocaleDateString("en-CA", { timeZone: TZ }) === today() ? "bugun " + timeText(last) : stamp(last)) : "";
    if (qbtn) qbtn.hidden = !canQuick;
    const tbSync = document.getElementById("topbar-sync"), tbSyncText = document.getElementById("topbar-sync-text");
    if (tbSync && tbSyncText) {
      const syncMap = {
        ok: ["ok", "Sinxron faol"],
        error: ["warn", "Sinxronlashda xato"],
        expired: ["bad", "Sessiya tugadi"],
        wrong_account: ["bad", "Boshqa hisob"],
        none: ["", "Avto-sinxron o'chiq"],
      };
      const [tbKind, tbLabel] = syncMap[state] || ["", ""];
      tbSyncText.textContent = state === "ok" && lastText ? "Sinxron: " + lastText : tbLabel || lastText;
      tbSync.title = lastText ? "Oxirgi sinxron: " + lastText : "Sinxronlash sozlamalari";
      tbSync.className = "sync-pill" + (tbKind ? " is-" + tbKind : "");
      tbSync.hidden = !(tbLabel || last);
    }
  } catch (err) { /* keep the last state */ }
}
document.getElementById("quick-sync")?.addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  if (btn.disabled) return;
  btn.disabled = true; btn.classList.add("spinning");
  say("Sinxronlanmoqda…", true, true);
  const res = await act(() => api("POST", "/api/oxu/sync", {}));
  btn.disabled = false; btn.classList.remove("spinning");
  if (res) { say(res.warnings.length ? "Qisman yangilandi. " + res.warnings.join("; ") : "Ma'lumotlar yangilandi", !res.warnings.length); route(); refreshBadge(); }
});

/* ------------------------------------------------------------ sidebar navigation */
const PAGE_TITLES = { home: "Bugun", inbox: "Kutayotgan", schedule: "Jadval", load: "Yuklama", kpi: "Ilmiy KPI", lms: "LMS", subjects: "O'tiladigan fanlar", months: "Ustama", group: COURSE.group, notes: "Bildirishnomalar", settings: "Sozlamalar" };
document.getElementById("course-name").textContent = COURSE.group;   // the nav link for the course is named by its group
// On the rail and the phone bar a nav link shows only its icon (and a count), so its name is spoken from aria-label, count included.
function navName(nav, name, count, what) {
  const a = document.querySelector('.side-nav a[data-nav="' + nav + '"]');
  if (a) a.setAttribute("aria-label", count ? name + ", " + count + " ta " + what : name);
}
navName("group", COURSE.group);
function crumbTitle(hash, nav) {
  if (/^#\/(?:reja|jadval\/royxat)$/.test(hash)) return "Jadval / Ro'yxat";
  if (/^#\/(?:guruh\/talabalar|talabalar)$/.test(hash)) return COURSE.group + " / Talabalar";
  if (/^#\/(?:guruh\/qarzlar|qarzlar)$/.test(hash)) return COURSE.group + " / Qarzlar";
  if (/^#\/guruh\/mavzular$/.test(hash)) return COURSE.group + " / Mavzular";
  if (/^#\/dars\/\d+$/.test(hash)) return COURSE.group + " / Davomat";
  if (/^#\/talaba\/\d+$/.test(hash)) return COURSE.group + " / Talaba";
  return PAGE_TITLES[nav] || "Sahifa";
}

/* ------------------------------------------------------------ routes */
// New addresses first; the old ones stay as aliases, so bookmarks, notifications and links inside the app keep working.
const routes = [
  [/^#?\/?$/, homeView, "home"],
  [/^#\/kutayotgan$/, inboxView, "inbox"],
  [/^#\/jadval$/, scheduleView, "schedule"],
  [/^#\/(?:reja|jadval\/royxat)$/, plansView, "schedule"],
  [/^#\/yuklama$/, loadView, "load"],
  [/^#\/ilmiy-kpi$/, kpiView, "kpi"],
  [/^#\/lms$/, lmsView, "lms"],
  [/^#\/fanlar$/, subjectsView, "subjects"],
  [/^#\/hujjatlar$/, documentsView, "docs"],
  [/^#\/(?:ustama|oylik-kpi)$/, monthsView, "months"],
  [/^#\/(?:guruh|darslar)$/, lessonsView, "group"],
  [/^#\/dars\/(\d+)$/, lessonView, "group"],
  [/^#\/(?:guruh\/talabalar|talabalar)$/, studentsView, "group"],
  [/^#\/talaba\/(\d+)$/, studentView, "group"],
  [/^#\/(?:guruh\/qarzlar|qarzlar)$/, retakesView, "group"],
  [/^#\/guruh\/mavzular$/, topicsView, "group"],
  [/^#\/(?:sozlamalar|kabinet)$/, cabinetView, "settings"],
  [/^#\/bildirishnomalar$/, notesView, "notes"],
];
// Pages that share one nav section render underline tabs directly below <h1>.
const SUBNAVS = [
  { items: [["Setka", "#/jadval", /^#\/jadval$/], ["Ro'yxat", "#/reja", /^#\/(?:reja|jadval\/royxat)$/]] },
  { items: [["Darslar", "#/guruh", /^#\/(?:guruh|darslar)$/], ["Talabalar", "#/guruh/talabalar", /^#\/(?:guruh\/talabalar|talabalar)$/], ["Qarzlar", "#/guruh/qarzlar", /^#\/(?:guruh\/qarzlar|qarzlar)$/], ["Mavzular", "#/guruh/mavzular", /^#\/guruh\/mavzular$/]] },
];
function subnav(hash) {
  const set = SUBNAVS.find((g) => g.items.some((i) => i[2].test(hash)));
  if (!set) return null;
  const owed = document.getElementById("owed-badge");
  const notes = document.getElementById("note-badge");
  return h("nav", { class: "subnav", "aria-label": "Sahifa bo'limlari" },
    set.items.map(([text, href, re]) => {
      const badge = text === "Qarzlar"
        ? h("span", { class: "subnav-n", "data-subnav-badge": "owed", hidden: !owed || owed.hidden, text: owed ? owed.textContent : "" })
        : text === "Bildirishnomalar"
          ? h("span", { class: "subnav-n", "data-subnav-badge": "notes", hidden: !notes || notes.hidden, text: notes ? notes.textContent : "" })
          : null;
      return h("a", { href, "aria-current": re.test(hash) ? "page" : null }, text, badge);
    }));
}
/* The phone bar keeps four sections and puts the rest under one "Yana" menu. Its buttons stand in for the
   bar's own search, sync and theme buttons, which the phone bar has no room for. */
const moreBtn = document.getElementById("more-btn"), moreMenu = document.getElementById("more-menu");
function setMore(open, focusBack) {
  moreMenu.hidden = !open;
  moreBtn.setAttribute("aria-expanded", String(open));
  if (open) {
    moreMenu.querySelectorAll("[data-proxy]").forEach((b) => { b.hidden = !!document.getElementById(b.dataset.proxy)?.hidden; });
    const dark = document.documentElement.dataset.theme === "dark";
    document.getElementById("more-theme").textContent = dark ? "Kunduzgi rejim" : "Tungi rejim";
  } else if (focusBack) moreBtn.focus();
}
moreBtn.addEventListener("click", () => setMore(moreMenu.hidden));
moreMenu.addEventListener("click", (e) => {
  const item = e.target.closest("a, button");
  if (!item) return;
  setMore(false);
  if (item.dataset.proxy) document.getElementById(item.dataset.proxy)?.click();
});
document.addEventListener("click", (e) => { if (!moreMenu.hidden && !e.target.closest(".more")) setMore(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !moreMenu.hidden) setMore(false, true); });
window.addEventListener("hashchange", () => setMore(false));
const navProgress = document.getElementById("nav-progress");
async function inboxBadge() {
  try {
    const { urgent } = await dayModel(), badge = document.getElementById("inbox-badge");
    badge.textContent = String(urgent.length); badge.hidden = !urgent.length;
    navName("inbox", "Kutayotgan", urgent.length, "shoshilinch");
  } catch (err) { /* the page itself says what went wrong */ }
}
async function route() {
  const hash = location.hash || "#/";
  for (const [re, fn, nav] of routes) {
    const m = re.exec(hash);
    if (!m) continue;
    document.body.dataset.nav = nav;
    document.querySelectorAll(".side-nav a, .side-sys a, .context-bar a[data-nav], .more-menu a[data-nav]").forEach((a) => {
      if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    moreBtn.classList.toggle("is-current", !!document.querySelector('.more-menu a[aria-current="page"]'));
    const ctxPage = document.getElementById("ctx-page");
    if (ctxPage) ctxPage.textContent = crumbTitle(hash, nav);
    document.title = (PAGE_TITLES[nav] ? PAGE_TITLES[nav] + " · " : "") + "ustoz";
    refreshBadge();
    inboxBadge();
    const arg = m[1] ? Number(m[1]) : null;
    const here = () => { const r = routeOf(location.hash); return !!r && r[0] === fn && r[1] === arg; };
    const loading = setTimeout(() => {
      if (!here()) return;
      if (navProgress) navProgress.classList.add("active");
      if (!view.children.length) view.replaceChildren(skeleton(nav));
    }, 100);
    try {
      if (!subjectStyles.loaded) await loadStyles();
      if (!semesterNow.loaded) await loadSemester();
      const res = await act(() => fn(arg));
      clearTimeout(loading);
      if (res === null && here()) show(emptyState("alert", "Ma'lumotni yuklab bo'lmadi", "Tarmoq yoki server bilan aloqani tekshirib qayta urinib ko'ring.", h("button", { type: "button", class: "primary", text: "Qayta urinish", onclick: route }), "bad"));
    } finally {
      clearTimeout(loading);
      if (navProgress && here()) navProgress.classList.remove("active");
    }
    return;
  }
  document.body.dataset.nav = "";
  document.title = "Sahifa topilmadi · ustoz";
  show(pageHead("Sahifa topilmadi"), emptyState("search", "Sahifa topilmadi", "Bunday manzil mavjud emas.", h("a", { class: "button primary", href: "#/", text: "Bosh sahifa" }), "primary"));
}
function skeleton(nav) {
  if (nav === "home") {
    return h("div", { class: "skeleton", role: "status", "aria-label": "Yuklanmoqda" },
      h("i", { class: "s-title" }), h("i", { class: "s-sub" }),
      h("div", { class: "s-lead" },
        h("div", { class: "stack" }, h("i", { class: "s-block" }), h("div", { class: "s-row" }, h("i"), h("i"), h("i"))),
        h("i", { class: "s-rail" })));
  }
  if (nav === "schedule") {
    return h("div", { class: "skeleton", role: "status", "aria-label": "Yuklanmoqda" },
      h("i", { class: "s-title" }), h("i", { class: "s-sub" }),
      h("div", { class: "s-grid" }, Array.from({ length: 12 }, () => h("i"))));
  }
  return h("div", { class: "skeleton", role: "status", "aria-label": "Yuklanmoqda" }, h("i", { class: "s-title" }), h("i", { class: "s-sub" }), h("div", { class: "s-row" }, h("i"), h("i"), h("i")), h("i", { class: "s-block" }));
}
// The view a hash belongs to, as [function, argument], or null.
function routeOf(hash) {
  for (const [re, fn] of routes) { const m = re.exec(hash || "#/"); if (m) return [fn, m[1] ? Number(m[1]) : null]; }
  return null;
}
// A view's own show: it paints only while the page is still that view, and only for the newest run of
// it. A view that finishes late (a sync of a minute, a slow request) never covers the page the owner
// went to meanwhile, and an older run never covers a newer one.
let paintGen = 0;
function painter(fn, arg) {
  const gen = ++paintGen;
  const live = () => { const r = routeOf(location.hash); return gen === paintGen && !!r && r[0] === fn && (arg === undefined || r[1] === arg); };
  const paint = (...nodes) => { if (live()) show(...nodes); };
  paint.live = live;
  return paint;
}

// what identifies an element across a redraw of the same page
const placeKey = (el) => el.dataset.key || el.tagName + "|" + (el.getAttribute("aria-label") || (el.tagName === "DETAILS" ? el.querySelector("summary")?.textContent : el.textContent) || "").trim().slice(0, 80);
let shownHash = null;
// Replaces the page. Drawn again on the same page (after a save), it keeps the scroll position, the open
// sections and the focus; a new page starts at the top (the hashchange handler).
function show(...nodes) {
  const here = location.hash || "#/", same = shownHash === here;
  const keep = same ? { y: window.scrollY, open: new Set([...view.querySelectorAll("details[open]")].map(placeKey)),
    focus: view.contains(document.activeElement) && document.activeElement !== view ? placeKey(document.activeElement) : null } : null;
  const flat = nodes.flat(Infinity).filter(Boolean);
  const nav = subnav(here);
  if (nav) {
    const idx = flat.findIndex((n) => n.classList?.contains("page-head"));
    if (idx >= 0) flat.splice(idx, 1, h("div", { class: "page-header" }, flat[idx], nav));
    else flat.unshift(nav);
  }
  view.replaceChildren(...flat);
  shownHash = here;
  if (!keep) {
    const h1 = view.querySelector("h1");
    if (h1 && h1.textContent.trim()) announce(h1.textContent.trim());
    if (!document.querySelector("dialog[open]")) view.focus({ preventScroll: true });
    return;
  }
  for (const d of view.querySelectorAll("details")) if (keep.open.has(placeKey(d))) d.open = true;
  if (keep.focus) {
    const el = [...view.querySelectorAll("button, a, input, select, textarea, summary")].find((x) => placeKey(x) === keep.focus);
    if (el) el.focus({ preventScroll: true });
  }
  window.scrollTo(0, keep.y);
}

/* ------------------------------------------------------------ lessons (home) */
async function lessonsView() {
  const show = painter(lessonsView, null);   // paints only while this is still the page
  const t = today();
  const [{ sessions: allSessions }, { para: freePara }, allDebts] = await Promise.all([api("GET", "/api/sessions"), api("GET", "/api/free-para?date=" + t), api("GET", "/api/retakes"), loadPlans()]);
  planCache.sessions = allSessions;
  // this semester's lessons lead; earlier ones stay one click away
  const sessions = allSessions.filter((s) => inSemesterNow(s.date)), older = allSessions.filter((s) => !inSemesterNow(s.date));
  const debts = thisSemester(allDebts);
  const start = async (date, para) => {
    const topic = (planCache.plans.get(planKey(date, COURSE.slotOf[para] || para, COURSE.subject, COURSE.group)) || {}).topic || "";
    const res = await act(() => api("POST", "/api/sessions", { date, para, room: COURSE.room, topic }));
    if (res) location.hash = "#/dars/" + res.id;
  };
  const finished = sessions.filter((s) => s.finished_at);
  const seats = finished.reduce((n, s) => n + s.total, 0);
  const came = finished.reduce((n, s) => n + s.came, 0);
  const todays = sessions.filter((s) => s.date === t).sort((a, b) => a.para - b.para);
  const stale = sessions.filter((s) => !s.finished_at && s.date !== t);
  const open = todays.find((s) => !s.finished_at);

  // another date: a sheet, so the page keeps one primary action
  const otherDate = () => {
    const paraSel = h("select", { name: "para" }, [1, 2].map((p) => h("option", { value: String(p), text: paraText(p) })));
    const dateBox = dateField("date", t), dateIn = dateBox.input;
    dateIn.addEventListener("change", async () => {     // offer the para of that day that is still free
      try { const { para } = await api("GET", "/api/free-para?date=" + encodeURIComponent(dateIn.value)); if (para) paraSel.value = String(para); } catch (err) { /* keep the choice */ }
    });
    const form = h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); sheetBox.close(); start(dateIn.value, Number(paraSel.value)); } },
      h("div", { class: "pair" }, field("Sana", dateBox), field("Para", paraSel)),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Davomatni boshlash" })));
    openSheet("Boshqa sana", form);
  };
  // an unfinished lesson of today is the next thing to do; starting another one waits beside it
  const actions = [
    open ? h("a", { class: "button primary", href: "#/dars/" + open.id, text: paraText(open.para) + " davomatini tugatish" }) : null,
    freePara ? h("button", { type: "button", class: open ? null : "primary", text: paraText(freePara) + " davomatini boshlash", onclick: () => start(t, freePara) }) : null,
    h("button", { type: "button", class: "quiet", text: "Boshqa sana", onclick: otherDate })];
  const staleNote = stale.length ? h("section", { class: "notice-line warn", role: "status" }, icon("alert"),
    h("p", {}, h("b", { text: "Tugatilmagan davomat: " }), stale.map((s, i) => [i ? ", " : "", h("a", { href: "#/dars/" + s.id, text: dayText(s.date) + ", " + paraText(s.para) })]))) : null;

  // a lesson without a topic is a gap in the record: the plan's topic is offered, otherwise it is flagged
  const topicCell = (s) => {
    if (s.topic) return h("td", { class: "topic", text: s.topic });
    const planned = (planOf(sessionEntry(s)) || {}).topic;
    return planned ? h("td", { class: "topic muted", title: "Rejadagi mavzu, davomatda hali yozilmagan" }, planned, " ", badge("reja"))
      : h("td", { class: "topic" + (s.finished_at ? " warn-text" : " muted"), text: "Mavzu yozilmagan" });
  };
  const tableOf = (list) => {
  const groups = [];
  for (const s of list) {
    const key = s.date.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) groups.push(g = { key, items: [] });
    g.items.push(s);
  }
  return list.length ? h("div", { class: "card flush" }, h("table", { class: "lessons cards-sm" },
    h("caption", { class: "sr-only", text: "Darslar ro'yxati" }),
    h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Sana" }), h("th", { scope: "col", text: "Para" }), h("th", { scope: "col", text: "Mavzu" }), h("th", { scope: "col", class: "num" }, "Keldi", h("span", { class: "unit", text: "talaba" })))),
    groups.map((g) => h("tbody", {},
      h("tr", { class: "group" }, h("th", { colspan: "4", scope: "colgroup", text: monthTitle(g.key) })),
      g.items.map((s) => linkRow("#/dars/" + s.id, [
        h("td", { class: "nowrap" }, h("span", { class: "date-cell" }, h("a", { class: "strong", href: "#/dars/" + s.id, text: dayText(s.date) }), h("span", { class: "muted", text: relDay(s.date) || weekday(s.date).slice(0, 3) }))),
        h("td", { class: "nowrap muted mono", text: paraText(s.para) }),
        topicCell(s),
        cellLabel(h("td", { class: "num nowrap" }, s.finished_at ? h("b", { class: "came delta " + (s.total && rateTone(100 * s.came / s.total) !== "ok" ? rateTone(100 * s.came / s.total) : "neutral"), title: (s.total - s.came) + " ta talaba kelmadi", text: s.came + "/" + s.total }) : sessionChip(s)), "Keldi, talaba")]))))))
    : emptyState("calendar", "Hali davomat olinmagan", "Yuqoridagi tugma bilan birinchi dars davomatini boshlang.", null, "primary");
  };
  const table = [tableOf(sessions),
    older.length ? h("details", { class: "fold-line older", "data-key": "older-lessons" }, h("summary", { text: "Oldingi semestrlar (" + older.length + " ta dars)" }), tableOf(older)) : null];

  const recentAtt = finished.slice(0, 12).reverse();
  const avgCame = finished.length ? fmtNum(came / finished.length) : "0", avgSeats = finished.length ? fmtNum(seats / finished.length) : "0";
  const attTrend = recentAtt.length >= 2 ? h("section", { class: "card att-trend", "aria-label": "Davomat dinamikasi" },
    h("div", { class: "att-trend-head" },
      h("div", {}, h("span", { class: "fact-label", text: "So'nggi darslar davomati" }),
        h("div", { class: "att-trend-vals" },
          h("b", { class: "att-trend-avg", text: seats ? pct1(100 * came / seats) : "–" }),
          h("span", { class: "muted small", text: "o'rtacha " + avgCame + " / " + avgSeats + " talaba" }))),
      h("span", { class: "fact-note", text: recentAtt.length + " ta dars · " + RISK_RATE + "% xavf chegarasi" })),
    miniColumns(recentAtt.map((s) => {
      const r = s.total ? 100 * s.came / s.total : 0;
      return {
        label: s.date.slice(8, 10) + "/" + s.date.slice(5, 7),
        value: s.came + "/" + s.total,
        pct: r,
        tone: rateTone(r),
        href: "#/dars/" + s.id,
        title: dayText(s.date) + ": " + s.came + "/" + s.total + " (" + Math.round(r) + "%)",
        ariaLabel: dayText(s.date) + " darsi davomati: " + s.came + " / " + s.total + " talaba",
      };
    }), { refPct: RISK_RATE })) : null;

  const lead = [sessions.length + " ta dars", seats && !attTrend ? pct(100 * came / seats) + " davomat" : null, sessions.length > finished.length ? sessions.length - finished.length + " tasi tugatilmagan" : null].filter(Boolean).join(" · ");
  show(pageHead("Darslar", COURSE.subject + " · " + lead, actions), staleNote, attTrend, table);
}

/* ------------------------------------------------------------ one lesson */

async function lessonView(id) {
  const show = painter(lessonView, id);   // paints only while this is still the page
  const [s] = await Promise.all([api("GET", "/api/sessions/" + id), loadPlans()]);
  const entry = sessionEntry(s), plan = planOf(entry);
  const rateNow = h("span", { class: "muted small" });
  const big = h("b", { class: "big-count" });
  const bar = meter(0, "ok");
  const absentList = h("div", { class: "absent-list" });
  const status = h("div", { role: "status", "aria-live": "polite", class: "roll-count" }, big, bar, rateNow);
  const togglers = new Map();
  let rosterMode = "all";
  const fAll = h("button", { type: "button", class: "seg", "aria-pressed": "true", onclick: () => { rosterMode = "all"; paintFilter(); narrow(); } });
  const fAbs = h("button", { type: "button", class: "seg", "aria-pressed": "false", onclick: () => { rosterMode = "absent"; paintFilter(); narrow(); } });
  const fPre = h("button", { type: "button", class: "seg", "aria-pressed": "false", onclick: () => { rosterMode = "present"; paintFilter(); narrow(); } });
  const paintFilter = () => {
    fAll.setAttribute("aria-pressed", String(rosterMode === "all"));
    fAbs.setAttribute("aria-pressed", String(rosterMode === "absent"));
    fPre.setAttribute("aria-pressed", String(rosterMode === "present"));
  };
  const updateCount = () => {
    const total = s.students.length, came = s.students.filter((x) => x.present).length;
    const away = s.students.filter((x) => !x.present);
    const pctNow = total ? 100 * came / total : 0;
    rateNow.textContent = (total ? Math.round(pctNow) + "% · " : "") + (s.finished_at ? "davomat saqlangan" : "ro'yxat ochiq");
    big.replaceChildren(String(came), h("span", { class: "muted", text: " / " + total + " keldi" }));
    bar.querySelector("i").style.setProperty("--v", pctNow);
    fAll.replaceChildren("Hammasi", h("span", { class: "seg-n", text: String(total) }));
    fAbs.replaceChildren("Kelmadi", h("span", { class: "seg-n", text: String(away.length) }));
    fPre.replaceChildren("Keldi", h("span", { class: "seg-n", text: String(came) }));
    absentList.replaceChildren(...(away.length
      ? [h("p", { class: "label", text: "Kelmadi:" }),
        h("div", { class: "absent-pills" }, away.map((x) => h("button", { type: "button", class: "absent-pill", title: x.name + ": keldi deb qaytarish", "aria-label": x.name + ": keldi deb qaytarish", onclick: () => togglers.get(x.id)?.() }, h("span", { text: x.name }), icon("undo"))))]
      : [h("p", { class: "all-clear small" }, icon("check"), "Hamma talaba keldi")]));
  };

  const paints = [];
  const grades = [];
  const finder = [];
  const rows = s.students.map((st, i) => {
    const btn = h("button", { type: "button", class: "state" });
    const grade = h("input", { class: "grade", type: "text", inputmode: "decimal", value: st.grade ?? "", placeholder: "–", "aria-label": st.name + " bahosi", autocomplete: "off" });
    grades.push(grade);
    grade.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); (grades[i + 1] || grade).focus(); } });
    grade.addEventListener("change", async () => {
      const res = await act(() => api("PUT", "/api/sessions/" + id + "/students/" + st.id, { grade: grade.value.trim() }));
      if (res) { st.grade = grade.value.trim() === "" ? null : Number(grade.value.replace(",", ".")); grade.classList.add("saved"); setTimeout(() => grade.classList.remove("saved"), 900); }
      else grade.value = st.grade ?? "";
    });
    let busy = false;   // one change per student at a time: quick clicks cannot reach the server out of order
    const toggle = async () => {
      if (busy) return;
      busy = true;
      try {
        const was = { present: st.present, retake_at: st.retake_at }, next = !st.present;
        if (next && st.retake_at && !(await ask(st.name + " qarzni topshirgan. «Keldi» qilinsa, topshirish yozuvi o'chadi.", "Keldi qilish", true))) return;
        st.present = next ? 1 : 0; if (next) st.retake_at = null; paint(); updateCount(); narrow();
        const ok = await act(() => api("PUT", "/api/sessions/" + id + "/students/" + st.id, { present: next }));
        if (!ok) { Object.assign(st, was); paint(); updateCount(); narrow(); } else refreshBadge();
      } finally { busy = false; }
    };
    togglers.set(st.id, toggle);
    btn.addEventListener("click", toggle);
    const tr = h("tr", { class: "tap", onclick: (e) => { if (!e.target.closest("button, input")) toggle(); } },
      h("td", { class: "n muted", text: String(i + 1) }),
      h("td", {}, h("span", { class: "person-cell" }, studentAvatar(st.name, "sm"), h("span", { class: "strong", text: st.name }))),
      h("td", { class: "w-state" }, btn),
      h("td", { class: "w-grade" }, grade));
    const paint = () => {
      btn.setAttribute("aria-pressed", String(!!st.present));
      const [word, tone, ic] = MARKS[markOf(st)];
      btn.setAttribute("aria-label", st.name + ": " + (st.present ? "keldi" : st.retake_at ? "kelmadi, qarzni topshirgan" : "kelmadi"));
      btn.className = "state " + tone;
      btn.replaceChildren(icon(ic), word);
      tr.classList.toggle("absent", !st.present);
    };
    paints.push(paint);
    paint();
    finder.push({ name: plainName(st.name), st, tr, toggle });
    return tr;
  });

  // typing narrows the roster, Enter marks the first match and leaves the box ready for the next name
  const noMatch = h("tr", { hidden: true }, h("td", { colspan: "4", class: "muted roster-none" }));
  const found = h("p", { class: "sr-only", role: "status" });
  const find = h("input", { id: "roster-find", type: "search", autocomplete: "off", spellcheck: "false", placeholder: "Ismni yozing, Enter bilan belgilang", "aria-label": "Talabani topish" });
  const narrow = () => {
    const q = plainName(find.value);
    const hits = finder.filter((x) => (!q || x.name.includes(q)) && (rosterMode === "all" || (rosterMode === "absent" ? !x.st.present : !!x.st.present)));
    finder.forEach((x) => { x.tr.hidden = !hits.includes(x); x.tr.classList.remove("hit"); });
    if (q && hits.length) hits[0].tr.classList.add("hit");
    noMatch.hidden = (!q && rosterMode === "all") || hits.length > 0;
    noMatch.firstChild.textContent = q ? "«" + find.value.trim() + "» topilmadi. Familiyaning boshini yozib ko'ring." : rosterMode === "absent" ? "Kelmagan talaba yo'q." : "Kelgan talaba yo'q.";
    found.textContent = q ? hits.length + " ta talaba topildi" : "";
    return hits;
  };
  updateCount();
  find.addEventListener("input", narrow);
  find.addEventListener("keydown", async (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      view.querySelector("table.roster tbody tr.tap:not([hidden]) button.state")?.focus();
      return;
    }
    if (e.key === "Escape" && find.value) { e.preventDefault(); e.stopPropagation(); find.value = ""; narrow(); return; }
    if (e.key !== "Enter") return;
    e.preventDefault();
    const hit = find.value.trim() ? narrow()[0] : null;
    if (!hit) return;
    await hit.toggle();
    find.value = ""; narrow(); find.focus();
  });

  // grades are rare: the column is drawn only when someone has one, or when the teacher asks for it
  let grading = s.students.some((x) => x.grade !== null && x.grade !== undefined);
  const gradeBtn = h("button", { type: "button", class: "quiet", onclick: () => { grading = !grading; paintGrading(); if (grading && grades[0]) grades[0].focus(); } });
  const paintGrading = () => {
    gradeBtn.setAttribute("aria-pressed", String(grading)); gradeBtn.textContent = grading ? "Baholarni yashirish" : "Baho qo'yish";
    view.querySelector(".roster-cols")?.classList.toggle("grading", grading);
  };
  paintGrading();
  const topic = h("input", { name: "topic", value: s.topic || (plan && plan.topic) || "", maxlength: "200", autocomplete: "off", placeholder: "Masalan: Sikllar" });
  let savedTopic = topic.value;
  const saveTopic = async (notify) => {
    const cur = topic.value;
    if (!notify && cur.trim() === savedTopic.trim()) return;
    if (await act(() => api("PATCH", "/api/sessions/" + id, { topic: cur }))) {
      savedTopic = cur;
      if (notify) say("Mavzu saqlandi", true);
    }
  };
  const finishBtn = h("button", { type: "button", class: "primary", text: s.finished_at ? "Saqlash" : "Davomatni tugatish", onclick: async () => {
      finishBtn.disabled = true;
      const ok = await act(() => api("POST", "/api/sessions/" + id + "/finish", { topic: topic.value }));
      finishBtn.disabled = false;
      if (ok) { location.hash = "#/darslar"; say(s.finished_at ? "Saqlandi" : "Davomat olindi", true); }
    } });
  topic.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); saveTopic(true); } });
  topic.addEventListener("blur", () => { saveTopic(false); });
  const allPresent = async () => {
    const absent = s.students.filter((st) => !st.present), passed = absent.filter((st) => st.retake_at).length;
    if (absent.length && !(await ask(absent.length + " ta talaba «kelmadi» turibdi" + (passed ? ", " + passed + " tasining topshirish yozuvi bor" : "") + ". Hammasi «keldi» qilinsa, bu belgilar o'chadi.", "Hammasi keldi", true))) return;
    if (!(await act(() => api("POST", "/api/sessions/" + id + "/all-present")))) return;
    s.students.forEach((st) => { st.present = 1; st.retake_at = null; });
    paints.forEach((p) => p()); updateCount(); refreshBadge();
  };

  const rollbar = h("section", { class: "card rollbar", "aria-label": "Davomat holati" },
    h("div", { class: "rollbar-row" }, status, h("div", { class: "rollbar-act" },
      s.students.length ? [h("button", { type: "button", class: "quiet", text: "Hammasi keldi", onclick: allPresent }), gradeBtn] : null, finishBtn)),
    h("div", { class: "rollbar-second" }, field("Mavzu", topic, "rollbar-topic"), absentList));
  const hint = s.students.length ? h("p", { class: "shortcut-hint" }, h("kbd", { class: "kbd-sm", text: "Ctrl+Enter" }), " saqlash · ", h("kbd", { class: "kbd-sm", text: "↑ ↓" }), " ro'yxat · ism yozing va ", h("kbd", { class: "kbd-sm", text: "Enter" })) : null;
  const extras = h("div", { class: "lesson-extras" },
    h("section", { class: "card stack plan-card", "aria-labelledby": "plan-h" },
      h("div", { class: "plan-card-head" }, h("h2", { id: "plan-h", text: "Dars rejasi" }), plan && plan.outcome ? badge(OUTCOMES[plan.outcome], plan.outcome === "done" ? "ok" : "warn") : planChip(plan)),
      plan && plan.items.length ? h("ul", { class: "plain plan-list" }, plan.items.map((x) => h("li", { class: x.done ? "done" : null }, icon(x.done ? "check" : "dot"), h("span", { text: x.text })))) : null,
      h("button", { type: "button", class: "wide", text: !plan ? "Reja tuzish" : "Rejani ochish", onclick: () => openPlan(entry, () => lessonView(id)) })),
    h("details", { class: "card fold" }, h("summary", { text: "Dars sozlamalari" }),
      h("form", { class: "stack", onsubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          if (await act(() => api("PATCH", "/api/sessions/" + id, { date: fd.get("date"), para: Number(fd.get("para")) }))) lessonView(id);
        } },
        h("div", { class: "pair" }, field("Sana", dateField("date", s.date)),
          field("Para", h("select", { name: "para" }, [1, 2].map((p) => h("option", { value: String(p), selected: s.para === p, text: paraText(p) }))))),
        h("button", { type: "submit", class: "wide", text: "Sanani saqlash" })),
      h("button", { type: "button", class: "danger wide", text: "Davomatni o'chirish", onclick: async () => {
        if (!(await ask(dayText(s.date) + ", " + paraText(s.para) + " davomati o'chirilsinmi? Baholar va qayta topshirishlar ham ketadi.", "O'chirish", true))) return;
        if (!(await act(() => api("DELETE", "/api/sessions/" + id)))) return;
        location.hash = "#/darslar";
        sayUndo(dayText(s.date) + " davomati o'chirildi.", async () => {
          await api("POST", "/api/sessions/" + id + "/restore");
          refreshBadge();
          location.hash = "#/dars/" + id;
          return true;
        });
      } })));

  // the lesson as the classroom knows it: what and who, then when and where
  const slotTimes = PARA_TIMES[COURSE.slotOf[s.para] || s.para];
  const when = s.finished_at ? "olindi " + span(s) : "boshlandi " + timeText(s.started_at);
  // a big group in two columns on a wide screen, so the whole list fits without scrolling
  const half = s.students.length > 16 ? Math.ceil(rows.length / 2) : rows.length;
  const rosterTable = (list, extra, i) => h("table", { class: "roster" },
    h("caption", { class: "sr-only", text: i ? "Talabalar, davomi" : "Talabalar: qatorni bosib keldi yoki kelmadi qiling" }),
    h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "n", text: "#" }), h("th", { scope: "col", text: "Talaba" }), h("th", { scope: "col", class: "w-state", text: "Holat" }), h("th", { scope: "col", class: "w-grade", text: "Baho" }))),
    h("tbody", {}, list, extra));
  show(back("#/darslar", "Darslar"),
    pageHead(COURSE.subject + " · " + COURSE.group,
      [capital(longDay(s.date)), paraText(s.para), slotTimes ? slotTimes.join("–") : null, s.room || null, when].filter(Boolean).join(" · "), sessionChip(s)),
    h("div", { class: "lesson", onkeydown: (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finishBtn.click(); return; }
        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.matches?.("button.state")) {
          e.preventDefault();
          const all = [...view.querySelectorAll("table.roster tbody tr.tap:not([hidden]) button.state")], i = all.indexOf(e.target);
          (all[i + (e.key === "ArrowDown" ? 1 : -1)] || e.target).focus();
        }
      } },
      rollbar,
      h("div", { class: "lesson-main" }, s.students.length ? h("div", { class: "roster-find" },
          h("div", { class: "roster-bar" },
            h("div", { class: "searchbox roster-search" }, icon("search"), find),
            h("div", { class: "seg-row", role: "group", "aria-label": "Ro'yxat filtri" }, fAll, fAbs, fPre)),
          found) : null,
        s.students.length ? h("div", { class: "card flush roster-cols" + (half < rows.length ? " two" : "") + (grading ? " grading" : "") },
          rosterTable(rows.slice(0, half), noMatch, 0), half < rows.length ? rosterTable(rows.slice(half), null, 1) : null)
        : emptyState("users", "Ro'yxatda talaba yo'q", "Davomat olish uchun avval guruh talabalarini qo'shing.", h("a", { class: "button primary", href: "#/guruh/talabalar", text: "Talabalarni qo'shing" }), "primary"),
        (s.missing || []).length ? h("p", { class: "roster-missing" }, (s.missing.length === 1 ? s.missing[0].name + " bu dars ro'yxatida yo'q. " : s.missing.length + " ta faol talaba bu dars ro'yxatida yo'q. "),
          h("button", { type: "button", class: "quiet", text: "Ro'yxatga qo'shish", onclick: () => addLate(id, s.missing) })) : null,
        hint),
      extras));
}

// students added (or back from the archive) after the lesson started: put them on its list
function addLate(id, missing) {
  const add = async (st, present, btn) => {
    btn.disabled = true;
    if (await act(() => api("POST", "/api/sessions/" + id + "/students", { student_id: st.id, present }))) {
      btn.closest("li").remove();
      if (!sheetBox.querySelector(".late li")) sheetBox.close();
      lessonView(id);
      if (!present) refreshBadge();
    } else btn.disabled = false;
  };
  openSheet("Ro'yxatga qo'shish", h("div", { class: "stack" },
    h("p", { class: "sub", text: "Dars boshlangandan keyin qo'shilgan talabalar. Kelganini yoki kelmaganini belgilang." }),
    h("ul", { class: "plain late" }, missing.map((st) => h("li", {}, h("span", { class: "strong", text: st.name }),
      h("span", { class: "late-acts" },
        h("button", { type: "button", class: "small", text: "Keldi", onclick: (e) => add(st, true, e.currentTarget) }),
        h("button", { type: "button", class: "small", text: "Kelmadi", onclick: (e) => add(st, false, e.currentTarget) }))))),
    h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }))));
}

/* ------------------------------------------------------------ students */
const sf = { key: "owed", dir: -1, q: "", filter: "all" };
const STUDENT_COLS = [["name", "Ism"], ["lessons", "Darslar", "ta"], ["came", "Keldi", "ta"], ["missed", "Qoldirdi", "NB"], ["retaken", "Topshirdi", "NB"], ["owed", "Qarz", "NB"], ["rate", "Davomat", "%"], ["points", "Ball"], ["average", "O'rtacha"]];

async function studentsView() {
  const show = painter(studentsView, null);   // paints only while this is still the page
  const { students } = await api("GET", "/api/students");
  const active = students.filter((s) => s.active).length;
  const owedCount = students.filter((s) => s.active && s.owed > 0).length;
  const riskCount = students.filter((s) => s.active && s.lessons >= RISK_LESSONS && s.rate < RISK_RATE).length;
  const archCount = students.length - active;
  if (sf.filter === "archived" && !archCount) sf.filter = "all";
  const tbody = h("tbody");
  const head = h("tr");
  const nothing = emptyState("search", "Bu tanlovda talaba topilmadi", "Qidiruv so'zini yoki yuqoridagi filtrni o'zgartirib ko'ring.");
  nothing.hidden = true;
  const table = h("div", { class: "card flush" }, h("table", { class: "students cards-sm" }, h("caption", { class: "sr-only", text: "Talabalar ro'yxati" }), h("thead", {}, head), tbody));

  // the grade columns appear once anyone has a grade: two columns of dashes say nothing
  const graded = students.some((s) => s.graded || s.average !== null);
  const cols = STUDENT_COLS.filter(([key]) => graded || (key !== "points" && key !== "average"));
  if (!graded && (sf.key === "points" || sf.key === "average")) sf.key = "owed";
  const filterBar = h("div", { class: "seg-row", role: "group", "aria-label": "Talabalar filtri" });
  const paintFilters = () => {
    const opts = [["all", "Hammasi", students.length], ["owed", "Qarzli", owedCount], ["risk", "Xavfli (<" + RISK_RATE + "%)", riskCount],
      archCount ? ["archived", "Arxiv", archCount] : null].filter(Boolean);
    filterBar.replaceChildren(...opts.map(([key, text, n]) => h("button", { type: "button", class: "seg", "aria-pressed": String(sf.filter === key),
      onclick: () => { sf.filter = key; paintFilters(); render(); } }, text, h("span", { class: "seg-n", text: String(n) }))));
  };
  const render = () => {
    const q = sf.q.trim().toLowerCase();
    const cmp = (a, b) => {
      if (sf.key === "name") return sf.dir * a.name.localeCompare(b.name);
      const x = a[sf.key], y = b[sf.key];
      if (x === y) return a.name.localeCompare(b.name);
      if (x === null) return 1;            // no value yet always goes last
      if (y === null) return -1;
      return sf.dir * (x - y);
    };
    const matchFilter = (s) => sf.filter === "owed" ? s.active && s.owed > 0
      : sf.filter === "risk" ? s.active && s.lessons >= RISK_LESSONS && s.rate < RISK_RATE
      : sf.filter === "archived" ? !s.active : true;
    const list = students.filter((s) => matchFilter(s) && (!q || s.name.toLowerCase().includes(q))).sort((a, b) => b.active - a.active || cmp(a, b));
    head.replaceChildren(...cols.map(([key, text, unit], i) => h("th", { scope: "col", class: (i ? "num" : "") + (key === "rate" ? " w-rate" : ""), "aria-sort": sf.key === key ? (sf.dir > 0 ? "ascending" : "descending") : null },
      h("button", { type: "button", class: "sort", onclick: () => { if (sf.key === key) sf.dir = -sf.dir; else { sf.key = key; sf.dir = key === "name" ? 1 : -1; } render(); } },
        text, unit ? h("span", { class: "unit", text: unit }) : null, sf.key === key ? icon(sf.dir > 0 ? "up" : "down") : null))));
    tbody.replaceChildren(...list.map((s) => {
      const num = (v, lab) => cellLabel(h("td", { class: "num" + (v ? "" : " muted"), text: String(v) }), lab);
      return linkRow("#/talaba/" + s.id, [
        h("td", {}, h("span", { class: "person-cell" }, studentAvatar(s.name, "sm"), h("a", { class: "strong", href: "#/talaba/" + s.id, text: s.name }), studentBadge(s))),
        num(s.lessons, "Darslar, ta"), num(s.came, "Keldi, ta"), num(s.missed, "Qoldirdi, NB"), num(s.retaken, "Topshirdi, NB"),
        cellLabel(h("td", { class: "num" + (s.owed ? " strong" : " muted"), text: String(s.owed) }), "Qarz, NB"),
        cellLabel(h("td", { class: "num w-rate" }, h("span", { class: "rate" }, meter(s.rate, s.lessons ? METER_TONE[rateTone(s.rate)] : null), h("b", { text: String(Math.round(s.rate)) }))), "Davomat, %"),
        graded ? cellLabel(h("td", { class: "num" + (s.graded ? "" : " muted"), text: s.graded ? fmtNum(s.points) : "–" }), "Ball") : null,
        graded ? cellLabel(h("td", { class: "num" + (s.average === null ? " muted" : ""), text: s.average === null ? "–" : fmtNum(s.average) }), "O'rtacha") : null].filter(Boolean), s.active ? null : "off");
    }));
    table.hidden = !list.length;
    nothing.hidden = list.length > 0;
  };

  const addStudents = () => {
    const area = h("textarea", { name: "names", rows: "8", spellcheck: "false", placeholder: "Abdullayev Jasur\nKarimova Madina" });
    openSheet("Talaba qo'shish", h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault();
        const names = area.value.split("\n").map((x) => x.trim()).filter(Boolean);
        if (!names.length) return say("Kamida bitta ism yozing", false, false, "names");
        const res = await act(() => api("POST", "/api/students", { names }));
        if (res) { sheetBox.close(); say(res.added + " ta talaba qo'shildi" + (res.added < names.length ? " (takrorlanganlari o'tkazib yuborildi)" : ""), true); studentsView(); }
      } },
      field("Har qatorda bitta ism", area),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Qo'shish" }))));
  };

  const search = h("input", { type: "search", value: sf.q, placeholder: "Ism bo'yicha qidirish", autocomplete: "off", "aria-label": "Ism bo'yicha qidirish" });
  search.addEventListener("input", () => { sf.q = search.value; render(); });
  paintFilters();
  render();
  show(pageHead("Talabalar", COURSE.group + " · " + active + " ta faol" + (students.length > active ? ", " + (students.length - active) + " ta arxivda" : ""),
      h("button", { type: "button", class: "primary", onclick: addStudents }, icon("plus"), "Talaba qo'shish")),
    students.length ? h("div", { class: "toolbar" }, h("div", { class: "searchbox" }, icon("search"), search), filterBar) : null,
    students.length ? [table, nothing] : emptyState("users", "Talabalar ro'yxati bo'sh", "«Talaba qo'shish» tugmasi bilan guruh ro'yxatini kiriting.", h("button", { type: "button", class: "primary", onclick: addStudents }, icon("plus"), "Talaba qo'shish"), "primary"));
}

function openQuestionsSheet(x, customMap, onSaved) {
  const pool = resolveQuestions(x.topic, x.session_id, customMap);
  const oralIn = h("textarea", { name: "oral", rows: "5", spellcheck: "false", placeholder: "Har qatorda bitta og'zaki savol" });
  oralIn.value = pool.oral.join("\n");
  const tasksIn = h("textarea", { name: "tasks", rows: "4", spellcheck: "false", placeholder: "Har qatorda bitta amaliy masala" });
  tasksIn.value = pool.tasks.join("\n");
  const lines = (el) => el.value.split("\n").map((s) => s.trim()).filter(Boolean);
  const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      if (await act(() => api("PUT", "/api/retake-questions", { key: pool.key, oral: lines(oralIn), tasks: lines(tasksIn) }))) {
        sheetBox.close();
        say("Savollar saqlandi", true);
        if (onSaved) onSaved();
      }
    } },
    h("p", { class: "sub", text: "Har bir topshirilmagan qarz yonida 2 ta og'zaki savol va 2 ta masala ko'rinadi. «Boshqa» tugmasi qolganlariga almashtiradi." }),
    field("Og'zaki savollar (har qatorda bitta)", oralIn),
    field("Amaliy masalalar (har qatorda bitta)", tasksIn),
    h("div", { class: "dialog-actions" },
      pool.custom ? h("button", { type: "button", class: "quiet push-left", text: "Standartga qaytarish", onclick: async () => {
        if (await act(() => api("PUT", "/api/retake-questions", { key: pool.key, oral: [], tasks: [] }))) {
          sheetBox.close();
          say("Standart savollar tiklandi", true);
          if (onSaved) onSaved();
        }
      } }) : null,
      h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }),
      h("button", { type: "submit", class: "primary", text: "Saqlash" })));
  openSheet((x.topic ? x.topic : "Mavzu yozilmagan") + " · savollar", form);
}

function debtQuestionsBox(x, customMap, onEdited, opts = {}) {
  const pool = resolveQuestions(x.topic, x.session_id, customMap);
  const seed = (Number(x.session_id) || 0) * 31 + (Number(x.student_id) || 0) * 7;
  let offset = 0;
  const box = h("div", { class: "q-box", onclick: (e) => e.stopPropagation() });
  const paint = () => {
    const shown = pickQuestions(pool, seed, offset, 2, 2);
    const meta = pool.custom ? "Shaxsiy savollar" : pool.empty ? "Mavzu yozilmagan · umumiy" : shown.oral.length + "/" + shown.totalOral + " og'zaki · " + shown.tasks.length + "/" + shown.totalTasks + " masala";
    box.replaceChildren(
      h("ul", { class: "plain q-list" },
        shown.oral.map((t) => h("li", { class: "q-item" }, h("span", { class: "q-tag q-oral", text: "Og'zaki" }), h("span", { class: "q-text", text: t }))),
        shown.tasks.map((t) => h("li", { class: "q-item" }, h("span", { class: "q-tag q-task", text: "Masala" }), h("span", { class: "q-text", text: t })))),
      h("div", { class: "q-foot" },
        h("span", { class: "q-meta", text: meta }),
        h("span", { class: "q-acts" },
          shown.hasMore ? h("button", { type: "button", class: "q-act", "data-act": "shuffle", title: "Boshqa savollarni ko'rsatish", onclick: () => { offset++; paint(); } }, icon("sync"), "Boshqa") : null,
          !opts.readOnly ? h("button", { type: "button", class: "q-act", "data-act": "edit", title: "Mavzu savollarini tahrirlash", onclick: () => openQuestionsSheet(x, customMap, onEdited) }, icon("edit"), "Tahrirlash") : null)));
  };
  paint();
  return box;
}

function openRetakeSheet(x, rooms, onDone, customQuestions) {
  const roomIn = h("input", { name: "room", list: "rooms", value: rooms[0] || "", maxlength: "60", required: true, autocomplete: "off" });
  const quickRooms = rooms.length > 1 ? h("div", { class: "quick-chips" }, rooms.slice(0, 5).map((rm) => h("button", { type: "button", class: "quick-chip", text: rm, onclick: () => { roomIn.value = rm; roomIn.focus(); } }))) : null;
  const f = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const ok = await act(() => api("PUT", "/api/retakes/" + x.session_id + "/" + x.student_id, { done: true, date: fd.get("date"), time: fd.get("time"), room: fd.get("room") }));
      if (ok) { sheetBox.close(); say(x.name + ": qabul qilindi", true); onDone(); refreshBadge(); }
    } },
    h("p", { class: "muted", text: dayText(x.date) + ", " + paraText(x.para) + (x.topic ? ": " + x.topic : "") }),
    h("details", { class: "q-sheet-fold" }, h("summary", { text: "Og'zaki savollar va masalalar" }), debtQuestionsBox(x, customQuestions || {}, null, { readOnly: true })),
    h("div", { class: "pair" }, field("Topshirgan kuni", dateField("date", today())),
      field("Vaqti", h("input", { name: "time", type: "text", inputmode: "numeric", value: nowTime(), placeholder: "14:30", maxlength: "5", pattern: "([01]\\d|2[0-3]):[0-5]\\d", title: "Vaqtni 24 soatlik ko'rinishda yozing, masalan 14:30", autocomplete: "off", required: true }))),
    field("Joyi", roomIn), quickRooms,
    h("datalist", { id: "rooms" }, rooms.map((v) => h("option", { value: v }))),
    h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Qabul qilish" })));
  openSheet(x.name, f);
}

async function studentView(id) {
  const show = painter(studentView, id);   // paints only while this is still the page
  const [s, { rooms }, { questions: customQ }] = await Promise.all([api("GET", "/api/students/" + id), api("GET", "/api/rooms"), api("GET", "/api/retake-questions")]);
  const nameInput = h("input", { name: "name", value: s.name, maxlength: "120", required: true });
  // a column of dashes says nothing: grades and retake dates appear once there is one
  const graded = s.history.some((r) => r.grade !== null), hasRetakeCol = s.history.some((r) => !r.present);
  const colCount = 4 + (graded ? 1 : 0) + (hasRetakeCol ? 1 : 0);

  const profileHero = h("section", { class: "card profile-hero", "aria-label": "Talaba ko'rsatkichlari" },
    h("div", { class: "profile-id" },
      studentAvatar(s.name, "lg"),
      h("div", { class: "profile-meta" },
        h("div", { class: "profile-badges" }, studentBadge(s)),
        s.lessons ? null : h("p", { class: "sub", text: "Hali darslar belgilanmagan" }))),
    h("div", { class: "profile-stats" },
      h("div", { class: "profile-nums" },
        tile("Davomat", s.lessons ? pct(s.rate) : "–", s.lessons ? s.came + "/" + s.lessons + " dars" : null),
        tile("Qoldirdi", s.missed), tile("Topshirdi", s.retaken), tile("Qolgan qarz", s.owed),
        s.graded ? tile("O'rtacha baho", fmtNum(s.average), "Jami: " + fmtNum(s.points)) : null)));

  show(back("#/talabalar", "Talabalar"),
    pageHead(s.name, s.active ? "Faol talaba" : "Arxivda"),
    profileHero,
    h("div", { class: "split" },
      h("div", {}, s.history.length ? h("div", { class: "card flush" }, h("table", { class: "att-history cards-sm" },
        h("caption", { class: "sr-only", text: "Talaba davomat tarixi" }),
        h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Sana" }), h("th", { scope: "col", text: "Para" }), h("th", { scope: "col", text: "Mavzu" }), h("th", { scope: "col", text: "Holat" }),
          graded ? h("th", { scope: "col", class: "num", text: "Baho" }) : null, hasRetakeCol ? h("th", { scope: "col", class: "right", text: "Qayta topshirish" }) : null)),
        h("tbody", {}, s.history.map((r) => {
          const isOwed = !r.present && !r.retake_at;
          const row = linkRow("#/dars/" + r.session_id, [
            h("td", { class: "nowrap" }, h("a", { class: "strong", href: "#/dars/" + r.session_id, text: dayText(r.date) })),
            h("td", { class: "nowrap muted mono", text: paraText(r.para) }),
            h("td", { class: "clip" + (r.topic ? "" : " muted"), text: r.topic || "Mavzu yozilmagan" }),
            cellLabel(h("td", {}, attMark(markOf(r))), "Holat"),
            graded ? cellLabel(h("td", { class: "num" + (r.grade === null ? " muted" : ""), text: r.grade === null ? "–" : fmtNum(r.grade) }), "Baho") : null,
            hasRetakeCol ? h("td", { class: "right nowrap" }, r.present ? null
              : r.retake_at ? h("span", { class: "muted", text: retakeText(r) })
              : h("button", { type: "button", class: "small", text: "Qabul qilish", onclick: () => openRetakeSheet({ session_id: r.session_id, student_id: id, name: s.name, date: r.date, para: r.para, topic: r.topic }, rooms, () => studentView(id), customQ) })) : null].filter(Boolean),
            isOwed ? "has-subrow" : null);
          return isOwed
            ? [row, h("tr", { class: "q-subrow" }, h("td", { colspan: String(colCount) }, debtQuestionsBox({ session_id: r.session_id, student_id: id, topic: r.topic }, customQ, () => studentView(id))))]
            : row;
        }))))
        : emptyState("calendar", "Hali darsda qatnashmagan", "Talaba biror darsda qatnashganidan so'ng davomat tarixi shu yerda chiqadi.", null, "muted")),
      h("aside", { class: "rail sticky" },
        h("section", { class: "card", "aria-labelledby": "edit-h" }, h("h2", { id: "edit-h", text: "Tahrirlash" }),
          h("form", { class: "stack", onsubmit: async (e) => {
              e.preventDefault();
              if (await act(() => api("PATCH", "/api/students/" + id, { name: nameInput.value }))) { say("Saqlandi", true); studentView(id); }
            } },
            field("Ism", nameInput), h("button", { type: "submit", class: "wide", text: "Ismni saqlash" })),
          h("div", { class: "danger-zone" },
            h("button", { type: "button", class: (s.active ? "danger " : "") + "wide", text: s.active ? "Arxivga olish" : "Arxivdan qaytarish", onclick: async () => {
              if (s.active && !(await ask(s.name + " arxivga olinsinmi? Yangi darslarda ro'yxatda chiqmaydi, eski davomati saqlanadi.", "Arxivga olish", true))) return;
              if (await act(() => api("PATCH", "/api/students/" + id, { active: !s.active }))) studentView(id);
            } }),
            s.active ? null : h("button", { type: "button", class: "danger wide gap", text: "Butunlay o'chirish", onclick: () => eraseSheet(s) }))))));
}

// an archived student for good: what goes is listed, and the full name has to be typed
function eraseSheet(s) {
  const nameIn = h("input", { name: "name", maxlength: "120", required: true, autocomplete: "off", autocapitalize: "words", spellcheck: "false" });
  const ok = h("button", { type: "submit", class: "danger-solid", text: "Butunlay o'chirish", disabled: true });
  const matches = () => typedName(nameIn.value) === typedName(s.name);
  nameIn.addEventListener("input", () => { ok.disabled = !matches(); });
  const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      if (ok.disabled) return;
      ok.disabled = true;   // one request, however many times it is pressed
      if (!(await act(() => api("DELETE", "/api/students/" + s.id, { name: nameIn.value })))) { ok.disabled = !matches(); return; }
      sheetBox.close();
      location.hash = "#/talabalar";
      say(s.name + " butunlay o'chirildi", true);
      refreshBadge();
    } },
    h("p", { text: "Bu amalni ilovadan qaytarib bo'lmaydi. Talaba bilan birga o'chadi:" }),
    h("ul", {},
      h("li", { text: "Davomat: " + s.lessons + " ta dars" }),
      h("li", { text: "Baholar: " + s.graded + " ta" }),
      h("li", { text: "Qarzlar (NB): " + s.missed + " ta, shundan " + s.owed + " tasi topshirilmagan" }),
      h("li", { text: "Izohlar (bo'lsa)" })),
    h("p", { class: "muted", text: "Oldin barcha yozuvlarining nusxasi serverdagi zaxira papkasiga saqlanadi." }),
    h("p", {}, "Tasdiqlash uchun to'liq ismini yozing: ", h("b", { text: s.name })),
    field("Talabaning to'liq ismi", nameIn),
    h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Bekor qilish", onclick: () => sheetBox.close() }), ok));
  openSheet("Talabani butunlay o'chirish", form);
  nameIn.focus();
}

/* ------------------------------------------------------------ retakes (debts) */
const rf = { status: "owed", day: "", student: "", older: false, showQ: true };
async function retakesView() {
  const show = painter(retakesView, null);   // paints only while this is still the page
  const [all, { rooms }, { questions: customQ }] = await Promise.all([api("GET", "/api/retakes"), api("GET", "/api/rooms"), api("GET", "/api/retake-questions")]);
  const current = thisSemester(all), r = rf.older ? all : current;
  const days = [...new Set(r.items.map((x) => x.date))].sort().reverse();
  const items = r.items.filter((x) =>
    (rf.status === "all" || (rf.status === "owed" ? !x.retake_at : x.retake_at)) &&
    (!rf.day || x.date === rf.day) && (!rf.student || x.student_id === Number(rf.student)));
  // what is still owed reads oldest first: the longest-waiting debt is the one to settle
  if (rf.status === "owed") items.sort((a, b) => a.date.localeCompare(b.date) || a.para - b.para || a.name.localeCompare(b.name));
  const ageOf = (d) => Math.round((Date.parse(today()) - Date.parse(d)) / 864e5);

  const accept = (x) => openRetakeSheet(x, rooms, retakesView, customQ);

  const seg = (key, text, n) => h("button", { type: "button", class: "seg", "aria-pressed": String(rf.status === key), onclick: () => { rf.status = key; retakesView(); } }, text, h("span", { class: "seg-n", text: String(n) }));
  const qToggle = h("button", { type: "button", class: "seg q-toggle", "aria-pressed": String(rf.showQ), onclick: () => { rf.showQ = !rf.showQ; retakesView(); } }, "Savollar");
  const daySel = h("select", { "aria-label": "Qoldirilgan sana", onchange: (e) => { rf.day = e.target.value; retakesView(); } },
    h("option", { value: "", text: "Hamma sanalar" }), days.map((d) => h("option", { value: d, selected: d === rf.day, text: dayText(d) + " " + weekday(d).slice(0, 3) })));

  const rows = items.map((x) => {
    const withQ = !x.retake_at && rf.showQ;
    const rowCls = [x.active ? null : "off", withQ ? "has-q" : null].filter(Boolean).join(" ") || null;
    return h("tr", { class: rowCls },
      h("td", {}, h("span", { class: "person-cell" }, studentAvatar(x.name, "sm"), h("a", { class: "strong person", href: "#/talaba/" + x.student_id, text: x.name }))),
      cellLabel(h("td", { class: "nowrap" }, h("span", { class: "date-cell" }, h("a", { href: "#/dars/" + x.session_id, text: dayText(x.date) }), h("span", { class: "muted", text: paraText(x.para) })),
        h("span", { class: "debt-state", title: x.retake_at ? null : "Qoldirilganiga " + ageOf(x.date) + " kun bo'ldi" }, x.retake_at ? attMark("retaken") : badge(ageOf(x.date) + " kun", ageOf(x.date) > DEBT_DAYS ? "bad" : "warn", ageOf(x.date) > DEBT_DAYS ? "alert" : null))), "Dars"),
      withQ
        ? h("td", { class: "debt-topic" },
            h("div", { class: "debt-topic-title" + (x.topic ? "" : " muted"), text: x.topic || "Mavzu yozilmagan" }),
            debtQuestionsBox(x, customQ, retakesView))
        : h("td", { class: "clip muted", text: x.topic || "–" }),
      x.retake_at
        ? h("td", { class: "right nowrap" }, h("span", { class: "muted", text: retakeText(x) + "  " }),
            h("button", { type: "button", class: "quiet", text: "Bekor qilish", "aria-label": x.name + ": qabulni bekor qilish", onclick: async () => {
              if (!(await ask(x.name + ", " + dayText(x.date) + " " + paraText(x.para) + ": qabul bekor qilinsinmi?", "Qabulni bekor qilish", true))) return;
              if (await act(() => api("PUT", "/api/retakes/" + x.session_id + "/" + x.student_id, { done: false }))) { retakesView(); refreshBadge(); }
            } }))
        : h("td", { class: "right" }, h("button", { type: "button", class: "small", text: "Qabul qilish", onclick: () => accept(x) })));
  });

  const rowEls = items.map((x, i) => [plainName(x.name), rows[i]]);
  const shareBtn = h("button", { type: "button", text: "Talabalar uchun havola", onclick: () => shareSheet() });
  const headSub = COURSE.group + " · qoldirilgan darslar va qayta topshirish";
  // search by name narrows the rows in place, without drawing the page again
  const noDebt = h("tr", { class: "q-none", hidden: true }, h("td", { colspan: "4", class: "muted roster-none", text: "Bu ism bo'yicha qarz topilmadi." }));
  const debtFound = h("p", { class: "sr-only", role: "status" });
  const find = h("input", { type: "search", placeholder: "Talabani topish", "aria-label": "Talabani topish", autocomplete: "off", spellcheck: "false" });
  const narrow = () => {
    const q = plainName(find.value);
    let shown = 0;
    rowEls.forEach(([name, tr]) => { const ok = !q || name.includes(q); tr.hidden = !ok; if (ok) shown++; });
    noDebt.hidden = !q || shown > 0;
    debtFound.textContent = q ? shown + " ta qarz topildi" : "";
  };
  find.addEventListener("input", narrow);
  show(pageHead("Qarzlar", headSub, shareBtn),
    h("div", { class: "stack" },
      h("div", { class: "toolbar" }, h("div", { class: "searchbox toolbar-find" }, icon("search"), find),
        h("div", { class: "seg-row", role: "group", "aria-label": "Holat" }, seg("owed", "Qolgan", r.owed), seg("done", "Topshirilgan", r.retaken), seg("all", "Hammasi", r.missed)),
        qToggle,
        current.older ? h("button", { type: "button", class: "seg older-toggle", "aria-pressed": String(rf.older), title: "Oldingi semestrlarning qarzlari ham", text: "Oldingi semestrlar (" + current.older + ")", onclick: () => { rf.older = !rf.older; retakesView(); } }) : null, daySel),
      debtFound,
      rows.length ? h("div", { class: "card flush" }, h("table", { class: "debts cards-sm" },
        h("caption", { class: "sr-only", text: "Qarzlar ro'yxati" }),
        h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Talaba" }), h("th", { scope: "col", text: "Dars" }), h("th", { scope: "col", text: rf.showQ && rf.status !== "done" ? "Mavzu va savollar" : "Mavzu" }), h("th", { scope: "col", class: "right", text: "Qayta topshirish" }))),
        h("tbody", {}, rows, noDebt)))
        : emptyState("check", rf.status === "owed" ? "Qarzlar yo'q" : "Bu tanlovda yozuv yo'q", rf.status === "owed" ? "Tanlangan mezon bo'yicha topshirilmagan qarz topilmadi." : "Boshqa filtrni tanlab ko'ring.", null, rf.status === "owed" ? "ok" : "muted")));
}

// the students' read-only copy of this page, behind a secret link the owner hands out
async function shareSheet() {
  const { share } = await api("GET", "/api/retake-share");
  const make = async () => {
    const res = await act(() => api("POST", "/api/retake-share", { title: COURSE.subject + " · " + COURSE.group, paras: COURSE.slotOf }));
    if (res) { say(share ? "Yangi havola tayyor, eskisi endi ochilmaydi" : "Havola tayyor", true); shareSheet(); }
  };
  if (!share) {
    return openSheet("Talabalar uchun havola", h("div", { class: "stack" },
      h("p", { text: "Talabalar havola orqali kimda nechta qarz borligini, qaysi kunlar va qaysi mavzular ekanini ko'radi. O'zgartira olmaydi." }),
      h("p", { class: "sub", text: "Ismlar qisqa ko'rinadi (Karimov A.). Havolani faqat guruhga bering: uni bilgan har kim sahifani ochadi." }),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "button", class: "primary", text: "Havola yaratish", onclick: make }))));
  }
  const url = location.origin + "/q/" + share.token;
  const input = h("input", { type: "text", readonly: true, value: url, "aria-label": "Havola", onfocus: (e) => e.target.select() });
  const copy = h("button", { type: "button", class: "primary", text: "Nusxa olish", onclick: async () => {
    try { await navigator.clipboard.writeText(url); say("Havola nusxalandi", true); } catch (err) { input.select(); say("Havolani belgilab, Ctrl+C bosing"); }
  } });
  openSheet("Talabalar uchun havola", h("div", { class: "stack" },
    h("p", { class: "sub", text: "Shu havolani guruh chatiga yuboring. Sahifa har ochilganda hozirgi holatni ko'rsatadi; ismlar qisqa." }),
    h("div", { class: "sync-row" }, input, copy),
    h("p", {}, h("a", { href: url, target: "_blank", rel: "noopener", text: "Talaba ko'radigan sahifani ochish" })),
    h("div", { class: "dialog-actions" },
      h("button", { type: "button", class: "quiet", text: "O'chirish", onclick: async () => {
        if (!(await ask("Havola o'chirilsinmi? Talabalar sahifani ocha olmay qoladi.", "O'chirish", true))) return;
        if (await act(() => api("DELETE", "/api/retake-share"))) { say("Havola o'chirildi", true); sheetBox.close(); }
      } }),
      h("button", { type: "button", text: "Yangi havola", title: "Eski havola ishlamay qoladi", onclick: async () => {
        if (await ask("Yangi havola yaratilsinmi? Eskisi endi ochilmaydi.", "Yangi havola")) make();
      } }))));
  input.select();
}

/* ------------------------------------------------------------ timetable */
const jw = { offset: 0 };    // weeks from the current one

// the timetable cell is narrow: its status shows the short form, so the room is never cut off
const SHORT_STATE = { "Davomatni boshlash": "Boshlash" };
function state(text, iconName, cls) {
  const short = SHORT_STATE[text];
  return h("span", { class: "state-line" + (cls ? " " + cls : "") }, iconName ? icon(iconName) : null,
    short ? [h("span", { class: "full", text }), h("span", { class: "short", "aria-hidden": "true", text: short })] : text);
}

// a card (web/UI-RULES.md 2, 4): the subject's colour only as its left edge; the name, then group, type and
// room once in one grey line, then one badge for the attendance
function cardLines(subject, type, group, room, status) {
  const title = cleanText(subject);
  const meta = cleanText([group, type, room].filter(Boolean).join(" · "));   // the group first: on a narrow card it is what must survive
  // the timetable shows the short name; the day list on a phone has the room for the whole name
  return [h("b", { title }, h("span", { class: "name-full", text: title }), h("span", { class: "name-short", text: shortSubject(subject) })), h("small", { class: "slot-meta", text: meta, title: meta }),
    status ? h("span", { class: "slot-foot" }, status) : null];
}
// the card's one badge: taken ok, over and not taken bad, under way warn, still to come neutral
function slotBadge(text, tone, st, iconName) {
  const b = badge(text, tone, iconName);
  b.dataset.st = st;
  return b;
}
const comingBadge = (e) => {
  const st = planStage(planOf(e)), times = PARA_TIMES[e.para], now = nowTime();
  if (e.date === today() && times && times[0] <= now && now <= times[1]) return slotBadge("Hozir", "neutral", "coming");
  return slotBadge(st === "ready" ? "Reja tayyor" : st === "planned" ? "Reja bor" : "Kelgusi", "neutral", "coming");
};
async function setCancelled(e, cancelled) {
  const subject = e.kind === "site" ? canonSubject(e.lesson.subject) : e.subject || COURSE.subject;
  if (!(await act(() => api("PUT", "/api/cancelled", { date: e.date, para: e.para, subject, cancelled })))) return;
  scheduleView();
  if (cancelled) {
    sayUndo(shortDate(e.date) + ", " + e.para + "-para jadvaldan olindi.", async () => {
      if (!(await act(() => api("PUT", "/api/cancelled", { date: e.date, para: e.para, subject, cancelled: false })))) return false;
      scheduleView();
      return true;
    });
  } else {
    say("Dars jadvalga qaytarildi", true);
  }
}
// "the lesson did not happen": takes it off the timetable and out of the teaching load
function withCancel(card, e) {
  const name = e.kind === "site" ? e.lesson.subject : COURSE.subject;
  return h("div", { class: "slot-wrap" }, card, h("button", { type: "button", class: "slot-x", title: "Dars bo'lmadi", "aria-label": name + ", " + shortDate(e.date) + ", " + e.para + "-para: dars bo'lmadi", onclick: async () => {
    if (await ask(shortDate(e.date) + ", " + e.para + "-para: dars bo'lmadimi? Jadvaldan olinadi va yuklamaga kirmaydi.", "Dars bo'lmadi", true)) setCancelled(e, true);
  } }, icon("x")));
}

async function startCourse(e) {
  const t = today(), label = shortDate(e.date) + ", " + e.para + "-para";
  if (e.date !== t && !(await ask(label + " uchun davomat boshlansinmi? Hamma «keldi» bo'lib turadi.", "Boshlash"))) return;
  const res = await act(() => api("POST", "/api/sessions", { date: e.date, para: e.appPara, room: COURSE.room, topic: (planOf(e) || {}).topic || "" }));
  if (res) location.hash = "#/dars/" + res.id;
}
function courseCard(e, color) {
  const t = today(), s = e.session, over = paraOver(e, t, nowTime());
  const lines = (status) => cardLines(COURSE.subject, COURSE.type, COURSE.group, COURSE.room, status);
  if (s) return h("a", { class: "slot " + color + (s.finished_at ? " taken" : over ? " is-missing" : ""), href: "#/dars/" + s.id },
    lines(s.finished_at ? slotBadge(s.came + "/" + s.total, "ok", "taken", "check") : over ? slotBadge("Tugatilmagan", "bad", "missing") : slotBadge("Olinmoqda", "warn", "active")));
  const label = shortDate(e.date) + ", " + e.para + "-para";
  if (e.date > t) return h("button", { type: "button", class: "slot " + color, "aria-label": COURSE.subject + ", " + label + ": dars rejasi", onclick: () => openPlan(e, route) }, lines(comingBadge(e)));
  return h("button", { type: "button", class: "slot " + color + (over ? " is-missing" : ""), "aria-label": COURSE.subject + ", " + label + ": davomatni boshlash", onclick: () => startCourse(e) },
    lines(over ? slotBadge("Olinmagan", "bad", "missing") : comingBadge(e)));
}
// how far through the para the clock is, drawn across today's cell
function nowLine(p, now) {
  const mins = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
  const [from, to] = PARA_TIMES[p].map(mins);
  const line = h("i", { class: "now-line", title: "Hozir " + now });
  line.style.setProperty("--p", Math.round(100 * (mins(now) - from) / (to - from)));
  return line;
}
// a lesson still to come opens its plan; one that is over opens the site, where its attendance is taken
function siteCard(l, ctx, color, e) {
  const st = Timetable.siteStatus(l, ctx, today(), nowTime());
  const taken = st === "taken", coming = e && st === "coming";
  // "Noma'lum": the lesson ended after the site's list was last read, so the app cannot know
  // an independent-study para stays on the timetable as what it is: no attendance is taken in it (web/UI-RULES.md 2)
  const status = st === "independent" ? slotBadge("Mustaqil ta'lim", "neutral", "independent") : coming ? comingBadge(e) : taken ? slotBadge("Olingan", "ok", "taken", "check") : st === "missing" ? slotBadge("Olinmagan", "bad", "missing")
    : st === "unknown" ? slotBadge("Noma'lum", "neutral", "unknown") : e ? comingBadge(e) : null;
  const lines = cardLines(l.subject, fmtType(l.type), l.group, fmtRoom(l.room), status);
  const cls = "slot " + color + (taken ? " taken" : st === "missing" ? " is-missing" : "");
  if (coming) return h("button", { type: "button", class: cls, "aria-label": l.subject + ", " + shortDate(l.date) + ", " + l.para + "-para: dars rejasi", onclick: () => openPlan(e, route) }, lines);
  return l.url ? h("a", { class: cls, href: SITE + l.url, target: "_blank", rel: "noopener", title: "digital.oxu.uz da ochish" }, lines) : h("div", { class: cls }, lines);
}

// One colour per subject, the same on every page and every week. A subject keeps the colour it was
// first given (saved on the server), so a new subject in the load never reshuffles the others; the
// owner can change it, and a short name for the timetable, by clicking the subject under the timetable.
const COLORS = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
const COLOR_NAMES = { c1: "Ko'k", c2: "To'q sariq", c3: "Yashil", c4: "Zaytun", c5: "Pushti", c6: "Firuza", c7: "Oltin", c8: "Qizil" };
const FIRST_COLORS = { [COURSE.subject]: "c1", "Tibbiyotda axborot texnologiyalar": "c2" };   // the owner's own picks, used when a subject is first seen
const subjectStyles = { loaded: false, map: {} };
async function loadStyles() {
  try { subjectStyles.map = (await api("GET", "/api/subject-styles")).styles; subjectStyles.loaded = true; } catch (err) { /* colours fall back to name order */ }
}
function subjectColors(data) {
  const all = [...((data && data.lessons) || []), ...((data && data.unsaved) || []), ...((data && data.load && data.load.items) || [])];
  const subjects = [COURSE.subject, ...[...new Set(all.map((l) => canonSubject(l.subject)))].sort((a, b) => a.localeCompare(b))];
  const map = subjectStyles.map, fresh = {};
  const used = (c) => Object.values(map).filter((x) => x.color === c).length + Object.values(fresh).filter((x) => x.color === c).length;
  const give = (name, color) => { fresh[name] = { color, short: "" }; };
  if (!Object.keys(map).length) {
    // the first time: keep every colour as it was shown until now (name order), and give the owner's
    // picks by swapping with whichever subject had that colour
    subjects.forEach((name, i) => give(name, COLORS[i % 8]));
    for (const [name, color] of Object.entries(FIRST_COLORS)) {
      if (!fresh[name]) continue;
      const other = Object.keys(fresh).find((n) => n !== name && fresh[n].color === color);
      if (other) fresh[other].color = fresh[name].color;
      fresh[name].color = color;
    }
  }
  for (const name of subjects) if (!map[name] && !fresh[name] && FIRST_COLORS[name] && !used(FIRST_COLORS[name])) give(name, FIRST_COLORS[name]);
  for (const name of subjects) if (!map[name] && !fresh[name]) give(name, COLORS.reduce((best, c) => (used(c) < used(best) ? c : best), COLORS[0]));   // the least used colour, in palette order
  if (Object.keys(fresh).length && subjectStyles.loaded) {
    Object.assign(map, fresh);
    api("PUT", "/api/subject-styles", { styles: fresh }).catch(() => {});   // fixed from now on
  }
  return (name) => (map[canonSubject(name)] || fresh[canonSubject(name)] || { color: "c1" }).color;
}
// the timetable's name for a subject: the owner's short name, else whole words up to about 24 letters
function shortSubject(name) {
  const style = subjectStyles.map[canonSubject(name)];
  if (style && style.short) return cleanText(style.short);
  const words = canonSubject(name).split(/\s+/), out = [];
  for (const w of words) { if (out.length && (out.join(" ") + " " + w).length > 24) break; out.push(w); }
  while (out.length > 1 && /^(va|bilan|uchun|hamda)$/i.test(out[out.length - 1])) out.pop();
  return cleanText(out.join(" ") + (out.length < words.length ? "…" : ""));
}
function editSubject(name, after) {
  const subj = canonSubject(name), cur = subjectStyles.map[subj] || { color: "c1", short: "" };
  let color = cur.color;
  const swatches = h("div", { class: "swatches", role: "radiogroup", "aria-label": "Rang" });
  const draw = () => swatches.replaceChildren(...COLORS.map((c) => h("button", { type: "button", class: "swatch " + c, role: "radio", "aria-checked": String(c === color), "aria-label": COLOR_NAMES[c], title: COLOR_NAMES[c] + (Object.entries(subjectStyles.map).some(([n, x]) => n !== subj && x.color === c) ? ": boshqa fanda ham bor" : ""), onclick: () => { color = c; draw(); } }, h("i"))));
  draw();
  const short = h("input", { name: "short", value: cur.short, maxlength: "40", autocomplete: "off", placeholder: shortSubject(subj) });
  openSheet(cleanText(subj), h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      const style = { color, short: short.value.trim() };
      if (!(await act(() => api("PUT", "/api/subject-styles", { styles: { [subj]: style } })))) return;
      subjectStyles.map[subj] = style; sheetBox.close(); say("Saqlandi", true); if (after) after();
    } },
    h("div", { class: "field" }, h("span", { text: "Rang" }), swatches),
    field("Jadvaldagi qisqa nomi", short),
    h("p", { class: "sub", text: "Bo'sh qolsa, nomning boshi bitta qatorga sig'guncha olinadi. Boshqa sahifalarda to'liq nomi turadi." }),
    h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Saqlash" }))));
}

// the semester the course lessons are generated in; loaded once, and again when Kabinet saves it
const semesterNow = { loaded: false, start: "", weeks: 0, end: "" };
async function loadSemester() {
  try {
    const { start, weeks } = await api("GET", "/api/semester");
    Object.assign(semesterNow, { loaded: true, start, weeks, end: Pace.semester(start, weeks, start).end });
  } catch (err) { /* without it the course lessons are not bounded */ }
}

// the site lists a lesson as "unsaved" from the morning of its day; it is only missing once its para has ended
const lessonOver = (l) => paraOver({ date: l.date, para: Number(l.para) }, today(), nowTime());
function nextBand(e, t, now, action) {
  const times = PARA_TIMES[e.para], isNow = e.date === t && times && times[0] <= now && now <= times[1];
  return h("section", { class: "card next", "aria-label": "Keyingi dars" },
    h("span", { class: "label", text: isNow ? "Hozirgi dars" : "Keyingi dars" }),
    h("b", { text: cleanText(e.kind === "site" ? e.lesson.subject : COURSE.subject + " · " + COURSE.type + " · " + COURSE.group) }),
    h("span", { class: "muted", text: cleanText([capital(relDay(e.date) || longDay(e.date)), e.para + "-para", times ? times.join("–") : "", e.kind === "site" ? fmtRoom(e.lesson.room) : COURSE.room].filter(Boolean).join(" · ")) }),
    action || null);
}

/* ------------------------------------------------------------ lesson plans */
// The teacher's own preparation for each lesson: a topic, a few points, and whether they are ready.
// Date, timetable para, subject and group name the lesson: two lessons on one para keep a plan each.
const planCache = { plans: new Map(), topics: {}, sessions: [] };
const planKey = (date, para, subject, group) => date + "|" + Number(para) + "|" + subject + "|" + (group || "");
async function loadPlans() {
  const { plans, topics } = await api("GET", "/api/plans");
  planCache.plans = new Map(plans.map((p) => [planKey(p.date, p.para, p.subject, p.group), p]));
  planCache.topics = topics;
  return planCache;
}
const planOf = (e) => { const i = entryInfo(e); return planCache.plans.get(planKey(e.date, e.para, i.subject, i.group)) || null; };
const STAGES = { none: "Reja yo'q", planned: "Reja bor", ready: "Tayyor" };
const OUTCOMES = { done: "O'tildi", partial: "Qisman o'tildi", moved: "Keyingi darsga qoldi" };
function planState(p) {
  const st = planStage(p);
  return state(STAGES[st], st === "ready" ? "check" : null, st === "ready" ? "ok" : st === "planned" ? "active" : null);
}
// on a timetable card only a plan that exists is worth a line; "Reja yo'q" on every card is noise
function planStateIfAny(p) { return planStage(p) === "none" ? null : planState(p); }
function planChip(p) {
  const st = planStage(p);
  return badge(STAGES[st], st === "ready" ? "ok" : null, st === "ready" ? "check" : null);
}

/* ------------------------------------------------------------ clashes */
// Two lessons on one para cannot both be taught: the timetable has to change, so it is shown loudly.
const clashMap = (list) => new Map(Timetable.clashes(list).flatMap((c) => c.entries.map((e) => [Timetable.clashKey(e), c])));
const clashNames = (c) => c.entries.map((e) => { const i = entryInfo(e); return cleanText([i.name, i.type, i.group].filter(Boolean).join(" · ")); });
const clashWhen = (c) => capital(longDay(c.date)) + ", " + c.para + "-para" + (PARA_TIMES[c.para] ? " (" + PARA_TIMES[c.para].join("–") + ")" : "");
function clashBadge(c) {
  const b = badge("To'qnashuv", "warn", "alert");
  b.classList.add("clash-badge");
  b.title = "Bir vaqtda " + c.entries.length + " ta dars: " + clashNames(c).join(" va ");
  return b;
}
// the clashes among the given entries, each one spelled out; null when there are none
// in full on Jadval; elsewhere (href given) one line that links there, so a clash is said once
function clashNotice(list, title, href) {
  const found = Timetable.clashes(list);
  if (!found.length) return null;
  if (href) return h("section", { class: "notice-line warn", role: "alert" }, icon("alert"),
    h("p", {}, h("b", { text: "To'qnashuv: " }), h("span", { text: found.length + " marta ikki dars bir vaqtda · " }), h("a", { href, text: "Jadvalda ko'rish" })));
  const rule = "Bir vaqtda ikki guruhga kira olmaysiz. Jadvalni o'quv bo'limi bilan aniqlang; o'tilmaydigan darsni jadvalda «Dars bo'lmadi» deb belgilang.";
  const one = (c) => [h("b", { text: clashWhen(c) }), " ", h("span", { text: clashNames(c).join(" va ") })];
  return h("section", { class: "notice-line warn", role: "alert", title: rule },
    icon("alert"),
    found.length === 1 ? h("p", {}, h("b", { text: "To'qnashuv: " }), one(found[0]))
      : h("details", {}, h("summary", {}, h("b", { text: title || found.length + " ta to'qnashuv" })), h("ul", { class: "plain" }, found.map((c) => h("li", {}, one(c))))));
}

async function classContext() {   // the timetable as the other pages see it, for finding the next lesson of a class
  const [{ sessions }, { data }, { items }] = await Promise.all([api("GET", "/api/sessions"), api("GET", "/api/oxu"), api("GET", "/api/cancelled")]);
  return lessonContext(sessions, data, new Set(items.map((c) => cancelKey(c.date, c.para, c.subject))));
}
const savePlan = (e, p) => {
  const info = entryInfo(e);
  return api("PUT", "/api/plans", { date: e.date, para: e.para, subject: info.subject, group: info.group, topic: p.topic, items: p.items, ready: p.ready, outcome: p.outcome });
};
// points not reached go to the next lesson of the same class, after what is already planned there
async function carryOver(e, p) {
  const left = p.items.filter((x) => !x.done);
  if (!left.length) return "";
  const next = nextOfClass(e, await classContext());
  if (!next) return "Keyingi dars jadvalda topilmadi, bandlar shu darsda qoldi.";
  const there = planOf(next) || { topic: "", items: [], ready: false, outcome: "" };
  const have = new Set(there.items.map((x) => x.text.toLowerCase()));
  const add = left.filter((x) => !have.has(x.text.toLowerCase())).map((x) => ({ text: x.text, done: false }));
  if (!add.length && there.topic) return "";
  await savePlan(next, { ...there, topic: there.topic || p.topic, items: [...add, ...there.items].slice(0, 20), ready: add.length ? false : there.ready });
  return add.length + " ta band " + shortDate(next.date) + ", " + next.para + "-para ga o'tkazildi.";
}

// the plan of one lesson, in a sheet: before the lesson the points and "ready", after it the outcome
function openPlan(e, after, sessions) {
  const info = entryInfo(e), t = today(), over = paraOver(e, t, nowTime());
  const saved = planOf(e);
  const p = saved ? { ...saved, items: saved.items.map((x) => ({ ...x })) } : { topic: "", items: [], ready: false, outcome: "" };
  const listId = "plan-topics";
  const syllabus = planCache.topics[info.subject] || [];
  const topic = h("input", { name: "topic", value: p.topic, maxlength: "200", autocomplete: "off", list: syllabus.length ? listId : null, placeholder: "Masalan: Sikllar" });
  const idea = !p.topic ? suggestTopic(info, sessions) : "";
  const hint = idea ? h("button", { type: "button", class: "quiet hint-topic", onclick: () => { topic.value = idea; hint.remove(); itemIn.focus(); } }, "Kurs rejasi bo'yicha keyingisi: ", h("b", { text: idea })) : null;

  const list = h("ul", { class: "plain plan-items" });
  const drawItems = () => list.replaceChildren(...p.items.map((x, i) => {
    const text = h("input", { value: x.text, maxlength: "200", autocomplete: "off", "aria-label": (i + 1) + "-band" });
    text.addEventListener("input", () => { x.text = text.value; });
    const tick = over ? h("label", { class: "check-hit" }, h("input", { type: "checkbox", checked: x.done, "aria-label": x.text + ": o'tildi", onchange: (ev) => { x.done = ev.target.checked; } })) : h("span", { class: "plan-n", text: (i + 1) + "." });
    return h("li", {}, tick, text, h("button", { type: "button", class: "icon-btn", "aria-label": x.text + " bandini o'chirish", onclick: () => { p.items.splice(i, 1); drawItems(); itemIn.focus(); } }, icon("x")));
  }));
  const itemIn = h("input", { maxlength: "200", autocomplete: "off", placeholder: p.items.length ? "Yana band, Enter" : "Nima o'tasiz? Har birini Enter bilan qo'shing", "aria-label": "Yangi band" });
  const addItem = () => {
    const v = itemIn.value.trim();
    if (!v) return false;
    if (p.items.length >= 20) { say("Bandlar 20 tadan oshmasin"); return true; }
    p.items.push({ text: v, done: false }); itemIn.value = ""; itemIn.placeholder = "Yana band, Enter"; drawItems(); return true;
  };
  itemIn.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); addItem(); } });
  drawItems();

  const seg = (options, value, set) => {
    const row = h("div", { class: "seg-row", role: "group" });
    const draw = (v) => row.replaceChildren(...options.map(([k, label]) => h("button", { type: "button", class: "seg", "aria-pressed": String(v === k), onclick: () => { set(v === k && over ? "" : k); draw(v === k && over ? "" : k); } }, label)));
    draw(value);
    return row;
  };
  const readyRow = seg([[false, "Reja bor"], [true, "Tayyor"]], p.ready, (v) => { p.ready = !!v; });
  const outcomeRow = over ? seg(Object.entries(OUTCOMES), p.outcome, (v) => { p.outcome = v; }) : null;

  const save = async () => {
    addItem();
    p.topic = topic.value.trim();
    p.items = p.items.map((x) => ({ text: x.text.trim(), done: x.done })).filter((x) => x.text);
    if (p.outcome === "done") p.items.forEach((x) => { x.done = true; });
    if (!(await act(() => savePlan(e, p)))) return;
    let note = "";
    if (p.outcome === "partial" || p.outcome === "moved") note = (await act(() => carryOver(e, p))) || "";
    sheetBox.close();
    say(["Reja saqlandi.", note].filter(Boolean).join(" "), true);
    await loadPlans();
    if (after) after();
  };
  const form = h("form", { class: "stack plan-form", onsubmit: (ev) => { ev.preventDefault(); save(); } },
    h("p", { class: "sub", text: [info.type, info.group, info.room].filter(Boolean).join(" · ") }),
    field("Mavzu", topic), hint,
    syllabus.length ? h("datalist", { id: listId }, syllabus.map((x) => h("option", { value: x }))) : null,
    h("div", { class: "field" }, h("span", { text: over ? "Bandlar: o'tilganini belgilang" : "Nima o'taman" }), list, itemIn),
    over ? h("div", { class: "field" }, h("span", { text: "Dars natijasi" }), outcomeRow,
      h("small", { class: "muted", text: "«Qisman» yoki «keyingi darsga qoldi»da belgilanmagan bandlar keyingi darsga o'tadi." }))
      : h("div", { class: "field" }, h("span", { text: "Tayyorlik" }), readyRow),
    h("div", { class: "dialog-actions" },
      info.url ? h("a", { class: "button quiet push-left", href: SITE + info.url, target: "_blank", rel: "noopener", text: "Saytda ochish" }) : null,
      h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }),
      h("button", { type: "submit", class: "primary", title: "Ctrl+Enter", text: "Saqlash" })));
  // Ctrl+Enter saves from anywhere in the sheet, also when the focus is on a toggle or nowhere
  const onKey = (ev) => { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); save(); } };
  sheetBox.addEventListener("keydown", onKey);
  sheetBox.addEventListener("close", () => sheetBox.removeEventListener("keydown", onKey), { once: true });
  openSheet(capital(relDay(e.date) || shortDate(e.date)) + ", " + e.para + "-para · " + cleanText(info.name), form);
  (p.topic ? itemIn : topic).focus();
}

// the plans page: plans are the teacher's own (the site has none) and only the next lessons need one:
// today's that are still ahead and the next lesson day's. Past lessons and later days are not shown.
const PLAN_DAYS = 7;   // how far ahead the next lesson day is looked for (a weekend or a holiday in between)
const rp = { day: null };   // the day picked in the week strip; null follows the next lesson day
const topicGroup = new Map();
async function topicsView() { return plansView("topics"); }
async function plansView(mode) {
  const topicsOnly = mode === "topics", self = topicsOnly ? topicsView : plansView;
  const show = painter(self, null);   // paints only while this is still the page
  const [{ sessions }, { data }, { items: cancelledList }] = await Promise.all([api("GET", "/api/sessions"), api("GET", "/api/oxu"), api("GET", "/api/cancelled"), loadPlans()]);
  const t = today(), now = nowTime();
  const cancelled = new Set(cancelledList.map((c) => cancelKey(c.date, c.para, c.subject)));
  const ctx = lessonContext(sessions, data, cancelled);
  planCache.sessions = sessions;
  const redraw = () => self(mode);
  const byTime = (a, b) => a.date.localeCompare(b.date) || a.para - b.para;
  const ahead = entriesFor([...Array(PLAN_DAYS).keys()].map((i) => shiftDay(t, i)), ctx).filter((e) => !paraOver(e, t, now)).sort(byTime);
  const nextDay = (ahead.find((e) => e.date > t) || {}).date;   // tomorrow, or the next day after it that has lessons
  const coming = ahead.filter((e) => e.date === t || e.date === nextDay);
  // today while it still has lessons, else the next day that has them; a lesson that is over leaves
  const lead = coming.length ? coming[0].date : null;
  const lessonDays = [...new Set(coming.map((e) => e.date))];
  if (rp.day && !lessonDays.includes(rp.day)) rp.day = null;
  const shown = rp.day || lead;
  const current = coming.filter((e) => e.date === shown);
  const readyOf = (list) => list.filter((e) => planStage(planOf(e)) === "ready").length;
  const ready = readyOf(current);

  const dayTitle = (d) => (relDay(d) ? capital(relDay(d)) + ", " : d === shiftDay(t, 1) ? "Ertaga, " : "") + longDay(d);

  // which lesson of its kind each one is this semester: "5-amaliy", "3-ma'ruza"; every para counts, a cancelled one does not
  const start = (data && data.load && data.load.start) || ctx.firstDay || t;
  const lastDay = nextDay || t;
  const span = [];
  for (let d = start; d <= lastDay && span.length < 240; d = shiftDay(d, 1)) span.push(d);
  const all = entriesFor(span, ctx).sort(byTime);
  const kindKey = (e) => { const i = entryInfo(e); return i.subject + "|" + i.group + "|" + i.type; };
  const entryKey = (e) => e.date + "|" + e.para + "|" + e.kind;
  const counts = new Map(), number = new Map();
  for (const e of all) { const k = kindKey(e), n = (counts.get(k) || 0) + 1; counts.set(k, n); number.set(entryKey(e), n); }
  const planned = new Map();   // the load's paras per class, when the site gives them
  for (const item of (data && data.load && data.load.items) || []) planned.set(canonSubject(item.subject) + "|" + item.group + "|" + fmtType(item.type), Number(item.hours) / HOURS_PER_PARA);
  const ordinal = (e) => {
    const n = number.get(entryKey(e)), info = entryInfo(e);
    if (!n || !info.type) return null;
    const of = planned.get(kindKey(e));
    return h("span", { class: "ordinal", title: of ? "Semestrda " + of + " ta " + info.type.toLowerCase() : null, text: n + "-" + info.type.toLowerCase() });
  };

  const colorOf = subjectColors(data);
  const clashAt = clashMap(coming);
  // the syllabus's next topic is offered once per class: on its first lesson still without a plan
  const offered = new Set(), offer = new Map();
  for (const e of coming) {
    const info = entryInfo(e), k = info.subject + "|" + info.group;
    if (offered.has(k) || planOf(e)) { offered.add(k); continue; }
    offered.add(k);
    const idea = suggestTopic(info, sessions);
    if (idea) offer.set(e.date + "|" + e.para + "|" + k, idea);
  }
  const acceptTopic = async (e, topic) => {
    if (await act(() => savePlan(e, { topic, items: [], ready: false, outcome: "" }))) { say("Mavzu: " + topic, true); await loadPlans(); redraw(); }
  };
  // ↑/↓ walk the lesson action buttons, so the week can be planned cleanly without nested interactive roles
  const walk = (ev) => {
    const btns = [...document.querySelectorAll(".plans .plan-act button")];
    const i = btns.indexOf(ev.currentTarget);
    if (i < 0) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); const to = btns[i + (ev.key === "ArrowDown" ? 1 : -1)]; if (to) to.focus(); }
  };
  const row = (e, action) => {
    const p = planOf(e), info = entryInfo(e), n = p ? p.items.length : 0, clash = clashAt.get(Timetable.clashKey(e));
    const open = () => openPlan(e, redraw, sessions);
    const idea = !p ? offer.get(e.date + "|" + e.para + "|" + info.subject + "|" + info.group) : "";
    const topicLine = p && p.topic
      ? h("div", { class: "plan-topic" }, h("span", { class: "plan-topic-text", text: cleanText(p.topic) }), n ? h("span", { class: "plan-items-n", text: n + " ta band" }) : null)
      : idea
        ? h("div", { class: "plan-topic" }, h("button", { type: "button", class: "quiet suggest", title: "Kurs rejasi bo'yicha keyingi mavzu. Bosing: mavzu sifatida yoziladi", onclick: () => acceptTopic(e, idea) }, icon("plus"), h("span", { class: "muted", text: "Keyingi mavzu: " }), h("b", { text: cleanText(idea) })))
        : null;
    const status = !p
      ? h("button", { type: "button", class: "plan-go", "aria-label": cleanText(info.name) + ": rejalash", onclick: open, onkeydown: walk }, icon("plan"), "Rejalash")
      : h("button", { type: "button", class: "plan-chip-btn", "aria-label": cleanText(info.name) + ": rejani ochish", onclick: open, onkeydown: walk }, planChip(p));
    return h("li", { class: "plan-row " + colorOf(info.name) + (clash ? " clash" : "") + (planStage(p) === "ready" ? " is-ready" : ""),
      onclick: (ev) => { if (!ev.target.closest("button, a")) open(); } },
      h("div", { class: "plan-time" }, h("b", { class: "mono", text: e.para + "-para" }), PARA_TIMES[e.para] ? h("small", { class: "mono", text: PARA_TIMES[e.para][0] + "–" + PARA_TIMES[e.para][1] }) : null),
      h("div", { class: "plan-body" },
        h("div", { class: "plan-title" }, h("b", { text: cleanText(info.name) }), clash ? clashBadge(clash) : null),
        h("div", { class: "plan-meta" }, info.group ? h("span", { class: "plan-group", text: cleanText(info.group) }) : null, ordinal(e)),
        topicLine),
      h("div", { class: "plan-room" }, info.room ? h("span", { class: "room-tag", title: "Xona: " + cleanText(info.room) }, icon("pin"), cleanText(info.room)) : null),
      h("div", { class: "plan-act" }, action || status));
  };
  // every class taught this semester, with how far its topic list has got
  const days = [];
  for (let d = start; d <= t && days.length < 200; d = shiftDay(d, 1)) days.push(d);
  const classes = new Map();
  for (const e of [...entriesFor(days, ctx), ...coming]) {
    const info = entryInfo(e), key = info.subject + "|" + info.group;
    if (!classes.has(key)) classes.set(key, { info, days: new Set() });
    if (paraOver(e, t, now)) classes.get(key).days.add(e.date);   // a double para is usually one topic: days are counted
  }
  const editTopics = (info) => {
    const area = h("textarea", { rows: "12", spellcheck: "false", placeholder: "Kirish\nO'zgaruvchilar va turlar\nShart operatorlari" });
    area.value = (planCache.topics[info.subject] || []).join("\n");
    openSheet(cleanText(info.subject) + ": semestr mavzulari", h("form", { class: "stack", onsubmit: async (ev) => {
        ev.preventDefault();
        const topics = area.value.split("\n").map((x) => x.trim()).filter(Boolean);
        if (await act(() => api("PUT", "/api/course-topics", { subject: info.subject, topics }))) { sheetBox.close(); say("Mavzular saqlandi", true); redraw(); }
      } },
      field("Har qatorda bitta mavzu, o'tiladigan tartibda", area),
      h("p", { class: "sub", text: "Mavzu «o'tildi» deb belgilangan rejalardan" + (info.subject === COURSE.subject ? " va davomatda yozilgan mavzulardan" : "") + " hisoblanadi. Bir xil guruhdagi barcha fanlar uchun bitta ro'yxat." }),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Saqlash" }))));
    area.focus();
  };
  // one row per subject: the topic list belongs to the subject, its groups only differ in how far they are
  const bySubject = new Map();
  for (const c of classes.values()) {
    if (!bySubject.has(c.info.subject)) bySubject.set(c.info.subject, []);
    bySubject.get(c.info.subject).push(c);
  }
  const withoutList = [];
  const topicCards = [...bySubject.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([subject, group]) => {
    const list = planCache.topics[subject] || [];
    if (!list.length) { withoutList.push(group[0].info); return null; }
    const shown = group.map((c) => ({ ...c, name: c.info.group.replace(/_yopildi.*/i, "") }));
    const lag = shown.map((c) => {
      const done = coveredTopics(c.info, sessions);
      return { c, done, taught: list.filter((x) => done.has(normTitle(x))).length, held: c.days.size };
    }).map((x) => ({ ...x, behind: x.held - x.taught }));
    const chosenName = topicGroup.get(subject);
    const cur = lag.find((x) => x.c.name === chosenName) || lag[0];
    const info = group[0].info;
    const statusText = cur.behind > 0 ? "~" + cur.behind + " dars orqada" : cur.held ? "Reja bo'yicha" : "Hali dars bo'lmagan";
    const pctDone = list.length ? Math.round(100 * cur.taught / list.length) : 0;
    const nextIdx = list.findIndex((t) => !cur.done.has(normTitle(t)));
    return h("section", { class: "card topic-card " + colorOf(info.name), "aria-label": cleanText(info.name) + " mavzulari" },
      h("div", { class: "topic-card-head" },
        h("div", { class: "topic-card-title-wrap" },
          h("h2", { class: "topic-card-title", text: cleanText(info.name) }),
          shown.length === 1
            ? h("p", { class: "muted small", text: cur.c.name })
            : h("div", { class: "seg-row topic-group-tabs", role: "group", "aria-label": cleanText(info.name) + " guruhlari" }, lag.map((x) =>
              h("button", { type: "button", class: "seg", "aria-pressed": String(x.c.name === cur.c.name), onclick: () => { topicGroup.set(subject, x.c.name); redraw(); } },
                x.c.name, h("span", { class: "seg-n", text: x.taught + "/" + list.length }))))),
        h("div", { class: "topic-card-right" },
          h("span", { class: "topic-pace" + (cur.behind > 0 ? " warn-text" : ""), text: statusText }),
          h("button", { type: "button", class: "small", text: "Mavzularni tahrirlash", onclick: () => editTopics(info) }))),
      h("div", { class: "topic-prog" },
        meter(pctDone, cur.behind > 0 ? "mid" : "ok"),
        h("b", { class: "mono", text: cur.taught + " / " + list.length + " (" + pctDone + "%)" })),
      h("ol", { class: "plain syllabus-grid" }, list.map((topic, idx) => {
        const isDone = cur.done.has(normTitle(topic)), isNext = !isDone && idx === nextIdx;
        const num = String(idx + 1).padStart(2, "0") + ".";
        return h("li", { class: "syl-item" + (isDone ? " is-done" : isNext ? " is-next" : " is-todo") },
          isDone ? icon("check") : isNext ? icon("forward") : h("span", { class: "syl-dot", "aria-hidden": "true" }),
          h("span", { class: "syl-num mono", text: num }),
          h("span", { class: "syl-txt", text: cleanText(topic) }),
          isNext ? h("span", { class: "syl-next-tag" }, badge("Keyingi")) : null);
      })));
  }).filter(Boolean);

  const asRows = (list) => list.map((e) => ({ date: e.date, para: e.para, row: row(e) }));
  const dayTable = (list) => h("div", { class: "card flush" },
    h("ul", { class: "plain plans", "aria-labelledby": "next-h" },
      asRows(list).sort((a, b) => a.para - b.para).map((x) => x.row)));
  // the week as a strip of days: how many lessons, how many ready, a clash; the picked day opens below
  const strip = lessonDays.length > 1 ? h("div", { class: "day-strip", role: "group", "aria-label": "Kunlar" }, lessonDays.map((d) => {
    const list = coming.filter((e) => e.date === d), r = readyOf(list), clash = Timetable.clashes(list).length;
    const pick = () => { rp.day = d === lead ? null : d; plansView(); };
    const dbar = h("span", { class: "day-bar", "aria-hidden": "true" }, h("i"));
    dbar.firstChild.style.setProperty("--v", list.length ? Math.round(100 * r / list.length) : 0);
    return h("button", { type: "button", class: "day-pick" + (clash ? " clash" : r === list.length ? " done" : ""), title: clash ? clash + " ta to'qnashuv" : null, "aria-pressed": String(d === shown), onclick: pick },
      h("b", { text: (relDay(d) ? capital(relDay(d)) : capital(weekday(d))) }),
      h("small", { text: shortDate(d) }),
      dbar,
      h("span", { class: "day-pick-n" }, clash ? icon("alert") : r === list.length ? icon("check") : null, r + " / " + list.length + " tayyor"));
  })) : null;
  const weekReady = readyOf(coming);
  const headSub = !coming.length ? "Bugun va keyingi kunlarda dars yo'q"
    : h("p", { class: "week-sum" }, h("span", {}, h("b", { text: String(coming.length) }), " ta dars, " + lessonDays.map((d) => d === t ? "bugun" : d === shiftDay(t, 1) ? "ertaga" : weekday(d)).join(" va ")),
      h("span", { class: weekReady === coming.length ? "pos" : null }, h("b", { text: weekReady + " / " + coming.length }), " tayyor"));
  const dayHead = current.length ? h("div", { class: "day-head" },
    h("h2", { id: "next-h", class: "section-title", text: capital(dayTitle(shown)) }),
    h("div", { class: "day-head-meta" },
      h("span", { class: "muted", text: current.length + " ta dars" }),
      badge(ready === current.length ? "Hammasiga tayyor" : ready ? ready + " / " + current.length + " tayyor" : "Hali tayyor emas",
        ready === current.length ? "ok" : null, ready === current.length ? "check" : null))) : null;
  const courseSection = h("section", { "aria-labelledby": "course-h", class: "stack" }, h("h2", { id: "course-h", class: "section-title", text: "Kurs rejasi" }),
      h("p", { class: "sub", text: "O'tilgan mavzular semestr ro'yxatiga qarab. «Orqada» taxminiy: bir dars kuni bir mavzu deb hisoblanadi." }),
      topicCards.length ? h("div", { class: "topic-cards" }, topicCards) : null,
      withoutList.length ? h("div", { class: "card no-list-card" },
        h("span", { class: "muted", text: "Mavzular ro'yxati kiritilmagan:" }),
        h("div", { class: "no-list-row" }, withoutList.map((info) => h("button", { type: "button", class: "small", title: cleanText(info.subject) + ": mavzular ro'yxatini kiritish", onclick: () => editTopics(info) }, icon("plus"), cleanText(info.name))))) : null,
      !topicCards.length && !withoutList.length ? emptyState("book", "Bu semestrda dars topilmadi", "Semestr yoki jadval ma'lumotlari yangilanganda mavzular ro'yxati shu yerda ko'rinadi.", null, "muted") : null);
  if (topicsOnly) courseSection.querySelectorAll(":scope > h2, :scope > .sub").forEach((x) => x.remove());
  if (topicsOnly) return show(withAge(data, "lessons", "Shundan keyin o'tgan darslar holati noma'lum.", pageHead("Mavzular", "O'tilgan mavzular semestr ro'yxatiga qarab. «Orqada» taxminiy: bir dars kuni bir mavzu deb hisoblanadi.")), courseSection);
  show(withAge(data, "lessons", "Shundan keyin o'tgan darslar holati noma'lum.", pageHead("Dars rejasi", headSub)),
    clashNotice(coming, "", "#/jadval"),
    h("section", { "aria-labelledby": "next-h", class: "stack" }, strip, dayHead,
      current.length ? dayTable(current) : emptyState("plan", "Bugun va keyingi kunlarda dars yo'q", "Jadval yangilansa, rejalashtiriladigan darslar shu yerda chiqadi.", null, "primary")));
}

async function scheduleView() {
  const show = painter(scheduleView, null);   // paints only while this is still the page
  const [{ sessions }, { data, synced_at }, { items: cancelledList }] = await Promise.all([api("GET", "/api/sessions"), api("GET", "/api/oxu"), api("GET", "/api/cancelled"), loadPlans()]);
  planCache.sessions = sessions;
  const cancelled = new Set(cancelledList.map((c) => cancelKey(c.date, c.para, c.subject)));
  const t = today(), now = nowTime();
  const ctx = lessonContext(sessions, data, cancelled);
  const { unsavedList, unsaved } = ctx;
  const colorOf = subjectColors(data);
  const thisMonday = shiftDay(t, -((dowOf(t) + 6) % 7));
  const monday = shiftDay(thisMonday, jw.offset * 7);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => shiftDay(monday, i));

  const weekEntries = (list) => entriesFor(list, ctx);
  const entries = weekEntries(days);
  const shownDays = days.filter((d, i) => i < 5 || entries.some((e) => e.date === d));   // weekends only when there is a lesson
  const paras = entries.length ? entries.map((e) => e.para) : [3, 4];
  const rows = [];
  for (let p = Math.min(...paras); p <= Math.max(...paras); p++) rows.push(p);

  const nowPara = (p) => PARA_TIMES[p] && PARA_TIMES[p][0] <= now && now <= PARA_TIMES[p][1];
  const nextUp = nextEntry(ctx, t, now);
  const next = nextUp && !days.includes(nextUp.date) ? nextBand(nextUp, t, now) : null;   // in this week the grid itself marks it
  const mark = (node, e) => {
    if (!nextUp || e.date !== nextUp.date || e.para !== nextUp.para || e.kind !== nextUp.kind) return node;
    const slot = node.matches(".slot") ? node : node.querySelector(".slot");
    slot.classList.add("up"); slot.title = "Keyingi dars";
    return node;
  };

  const move = (n, label) => async () => {   // the buttons are redrawn, so the keyboard focus is put back
    jw.offset = n === 0 ? 0 : jw.offset + n;
    await scheduleView();
    const again = document.querySelector('[aria-label="' + label + '"]');
    if (again) again.focus({ preventScroll: true });
  };
  const range = shortDate(monday) + " – " + shortDate(shownDays[shownDays.length - 1]);
  // lessons and hours are counted without independent-study paras: their hours count nowhere
  const counted = Timetable.attendanceEntries(entries), count = counted.length;
  const isMissing = (e) => paraOver(e, t, now) && (e.kind === "course" ? !(e.session && e.session.finished_at) : !!(unsaved && unsaved.has(e.date + "|" + e.para)));
  const held = counted.filter((e) => paraOver(e, t, now)).length, missingNow = entries.filter(isMissing).length;
  const semester = await api("GET", "/api/semester"), weekNo = Pace.semester(semester.start, semester.weeks, monday).week;
  const unknownNow = entries.filter((e) => e.kind === "site" && Timetable.siteStatus(e.lesson, ctx, t, now) === "unknown").length;
  const clashAt = clashMap(entries), clashCount = Timetable.clashes(entries).length;
  const summary = h("p", { class: "week-sum" },
    h("span", {}, h("b", { text: String(count) }), " ta dars"), h("span", {}, h("b", { text: String(count * HOURS_PER_PARA) }), " soat"),
    h("span", {}, h("b", { text: String(held) }), " ta o'tildi"),
    unknownNow ? h("span", { class: "muted", title: "Sinxronlangandan keyin o'tgan darslar: davomati saytda olinganmi, noma'lum" }, h("b", { text: String(unknownNow) }), " ta noma'lum") : null);
  const card = (e) => mark(e.kind === "site" ? withCancel(siteCard(e.lesson, ctx, colorOf(e.lesson.subject), e), e) : e.session ? courseCard(e, colorOf(COURSE.subject)) : withCancel(courseCard(e, colorOf(COURSE.subject)), e), e);
  const dayTotal = (d) => { const n = counted.filter((e) => e.date === d).length; return h("td", { class: d === t ? "today" : null, text: n ? n + " dars · " + n * HOURS_PER_PARA + " soat" : "–" }); };
  const table = h("div", { class: "card flush" }, h("table", { class: "timetable" },
    h("caption", { class: "sr-only", text: "Haftalik dars jadvali" }),
    h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "para-col", text: "Para" }),
      shownDays.map((d) => {
        const dayNum = String(Number(d.slice(8, 10)));
        const mon = shortDate(d).split("-")[1] || "";
        return h("th", { scope: "col", class: d === t ? "today" : d < t ? "past" : null },
          h("span", { class: "cal-head-row" },
            h("span", { class: "cal-dow", text: capital(weekday(d).slice(0, 4)) }),
            h("span", { class: "cal-num" + (d === t ? " is-today" : ""), text: dayNum })),
          h("small", { class: "cal-mon", text: d === t ? "Bugun · " + mon : mon }));
      }))),
    h("tfoot", {}, h("tr", {}, h("th", { scope: "row", class: "para-col", text: "Jami" }), shownDays.map(dayTotal))),
    h("tbody", {}, rows.map((p) => h("tr", { class: entries.some((e) => e.para === p) ? null : "quiet" },
      h("th", { scope: "row", class: "para-col" }, h("span", { text: p + "-para" }), PARA_TIMES[p] ? h("small", { text: PARA_TIMES[p].join("–") }) : null),
      shownDays.map((d) => h("td", { class: (d === t ? "today" : d < t ? "past" : "") + (d === t && nowPara(p) ? " now" : "") + (clashAt.has(d + "|" + p) ? " clash" : "") },
        d === t && nowPara(p) ? nowLine(p, now) : null,
        clashAt.has(d + "|" + p) ? clashBadge(clashAt.get(d + "|" + p)) : null,
        entries.filter((e) => e.date === d && e.para === p).map(card))))))));
  // on a phone the week is a list of days instead of the grid: today open (else the first day with lessons)
  const openDay = days.includes(t) ? t : (shownDays.find((d) => entries.some((e) => e.date === d)) || "");
  const dayList = h("div", { class: "day-list" }, shownDays.map((d) => {
    const list = entries.filter((e) => e.date === d).sort((a, b) => a.para - b.para), n = Timetable.attendanceEntries(list).length;
    const clashed = [...new Set(list.map((e) => e.para))].some((p) => clashAt.has(d + "|" + p));   // said on the closed day too
    const head = [h("span", { class: "day-name", text: capital(weekday(d)) + ", " + shortDate(d) }), d === t ? badge("Bugun") : null, clashed ? badge("To'qnashuv", "warn", "alert") : null,
      h("span", { class: "day-count muted", text: n ? n + " dars · " + n * HOURS_PER_PARA + " soat" : list.length ? "soat hisoblanmaydi" : "dars yo'q" })];
    if (!list.length) return h("div", { class: "day quiet" + (d === t ? " today" : "") }, head);
    const paraRows = [...new Set(list.map((e) => e.para))].map((p) => h("div", { class: "day-para" + (clashAt.has(d + "|" + p) ? " clash" : "") },
      h("span", { class: "day-time" }, h("b", { text: p + "-para" }), PARA_TIMES[p] ? h("small", { text: PARA_TIMES[p].join("–") }) : null),
      h("div", { class: "day-cards" }, clashAt.has(d + "|" + p) ? clashBadge(clashAt.get(d + "|" + p)) : null, list.filter((e) => e.para === p).map(card))));
    return h("details", { class: "day" + (d === t ? " today" : ""), open: d === openDay }, h("summary", {}, head), paraRows);
  }));

  const noSite = !entries.some((e) => e.kind === "site");
  const inWeek = [...new Set(entries.map((e) => e.kind === "site" ? e.lesson.subject : COURSE.subject))].sort((a, b) => colorOf(a).localeCompare(colorOf(b)));   // the same order every week
  const legend = h("div", { class: "legend" }, inWeek.map((n) => h("button", { type: "button", class: "key " + colorOf(n), title: "Rang va qisqa nomni o'zgartirish", onclick: () => editSubject(n, scheduleView) }, h("i"), cleanText(n))),
    h("span", { class: "muted hint", text: "Rangni bosib fan rangini o'zgartiring · Kelgusi dars: reja" }));
  // this semester's gaps are what needs attention; older ones stay available below them
  const start = (data && data.load && data.load.start) || "";
  const live = (unsavedList || []).filter((l) => lessonOver(l) && !cancelled.has(cancelKey(l.date, l.para, l.subject)));
  const current = live.filter((l) => l.date >= start), older = live.filter((l) => l.date < start);
  const missingRow = (l) => h("tr", {},
    h("td", { class: "nowrap strong", text: dayText(l.date) }), h("td", { class: "nowrap muted", text: l.para + "-para" }), h("td", { class: "clip", text: cleanText(l.subject) }),
    h("td", { class: "nowrap muted", text: l.group }),
    h("td", { class: "right" }, l.url ? h("a", { href: SITE + l.url, target: "_blank", rel: "noopener", text: "Saytda ochish" }) : null));
  const pending = courseGaps(ctx, t, now), open = current.length + pending.length;
  const pendingRow = (e) => h("tr", {},
    h("td", { class: "nowrap strong", text: dayText(e.date) }), h("td", { class: "nowrap muted", text: e.para + "-para" }), h("td", { class: "clip", text: COURSE.subject }),
    h("td", { class: "nowrap muted", text: COURSE.group }),
    h("td", { class: "right" }, e.session ? h("a", { href: "#/dars/" + e.session.id, text: "Tugatish" }) : h("button", { type: "button", class: "quiet", text: "Davomatni boshlash", onclick: () => startCourse(e) })));
  const fold = () => { const i = icon("forward"); i.classList.add("fold-icon"); return i; };
  const missing = live.length || pending.length ? h("details", { class: "card flush missing" + (open ? "" : " calm") },
    h("summary", {}, open ? [icon("x"), h("b", { text: open + " ta darsda davomat olinmagan" }), older.length ? h("span", { class: "muted", text: "oldingi semestrlarda yana " + older.length + " ta" }) : null, fold()]
      : [icon("check"), h("b", { text: ctx.firstDay ? "Bu semestrda hamma davomat olingan" : "Saytdagi darslarda hamma davomat olingan" }), h("span", { class: "muted", text: "oldingi semestrlarda " + older.length + " ta olinmagan" }), fold()]),
    h("table", {}, h("caption", { class: "sr-only", text: "Davomati olinmagan darslar" }), h("tbody", {}, pending.map(pendingRow), current.map(missingRow),
      older.length ? h("tr", { class: "group" }, h("th", { colspan: "5", scope: "colgroup", text: "Oldingi semestrlar" })) : null, older.map(missingRow)))) : null;
  const weekCancelled = cancelledList.filter((c) => days.includes(c.date));
  const undo = weekCancelled.length ? h("details", { class: "fold-line undo" }, h("summary", { text: weekCancelled.length + " ta dars bo'lmagan deb belgilangan" }),
    h("ul", { class: "plain" }, weekCancelled.map((c) => h("li", {}, h("span", { text: shortDate(c.date) + ", " + c.para + "-para · " + cleanText(c.subject) }),
      h("button", { type: "button", class: "quiet", text: "Qaytarish", onclick: async () => { if (await act(() => api("PUT", "/api/cancelled", { date: c.date, para: c.para, subject: c.subject, cancelled: false }))) scheduleView(); } }))))) : null;

  show(withAge(data, "unsaved", "Shundan keyin o'tgan darslar holati noma'lum.", pageHead("Jadval", [range + (weekNo > 0 && monday <= Pace.semester(semester.start, semester.weeks, monday).end ? " · " + weekNo + "-hafta" : ""), summary],
      h("div", { class: "week-nav", role: "group", "aria-label": "Hafta navigatsiyasi" },
        h("button", { type: "button", "aria-label": "Oldingi hafta", title: "Oldingi hafta (←)", onclick: move(-1, "Oldingi hafta") }, icon("back")),
        h("button", { type: "button", text: "Bu hafta", disabled: jw.offset === 0, onclick: move(0, "Keyingi hafta") }),
        h("button", { type: "button", "aria-label": "Keyingi hafta", title: "Keyingi hafta (→)", onclick: move(1, "Keyingi hafta") }, icon("forward"))))),
    jw.offset === 0 ? next : null,
    clashNotice(entries, clashCount ? "Bu haftada " + clashCount + " ta to'qnashuv" : ""),
    open ? missing : null,
    data && !unsavedList ? h("p", { class: "sub" }, "Davomat olingan yoki olinmaganini ko'rish uchun ", h("a", { href: "#/sozlamalar", text: "Sozlamalarda qayta sinxronlang" }), ".") : null,
    table,
    dayList,
    legend,
    open ? null : missing,
    undo,
    noSite ? h("p", { class: "sub" }, !synced_at ? ["Universitet darslari hali yo'q. ", h("a", { href: "#/sozlamalar", text: "Sozlamalarda sinxronlang" }), "."]
      : ["Bu hafta uchun saytdan darslar yo'q. ", h("a", { href: "#/sozlamalar", text: "Sozlamalar" })]) : null);
}

/* ------------------------------------------------------------ teaching load */

// a pace difference in hours as a status tone (web/UI-RULES.md 2, 3): within one para of the calendar is
// on plan, up to three paras behind is a warning, more is a danger; ahead is good
const PACE_WARN = 3 * PARA_SLACK;
function paceTone(diff) {
  if (diff === null || diff === undefined) return "neutral";
  return diff > -PARA_SLACK ? "ok" : diff > -PACE_WARN ? "warn" : "bad";
}
// the same for the number in a Farq column: on plan reads as neutral, not as good
const deltaTone = (diff) => (diff === null || diff === undefined || Math.abs(diff) < PARA_SLACK ? "neutral" : diff > 0 ? "ok" : paceTone(diff));
const METER_TONE = { ok: "ok", warn: "mid", bad: "low", neutral: null };
// a track with what was held, and a mark where the calendar says it should be today
// soon: the part already in the timetable but not held yet, drawn striped after it
function paceBar(pct, need, cls, soon, tone) {
  const v = Math.max(0, Math.min(100, pct || 0)), q = Math.max(0, Math.min(100 - v, soon || 0));
  const bar = h("span", { class: "pace-bar" + (cls ? " " + cls : "") + " " + (tone || "neutral"), "aria-hidden": "true" }, h("i"), q ? h("s") : null, need === null || need === undefined ? null : h("u"));
  bar.style.setProperty("--v", v);
  if (q) bar.style.setProperty("--q", q);
  if (need !== null && need !== undefined) bar.style.setProperty("--need", Math.max(0, Math.min(100, need)));
  return bar;
}

const lf = { filter: "all", group: "period" };   // group: "period" | "subject"
async function loadView() {
  const show = painter(loadView, null);   // paints only while this is still the page
  const [{ data }, { sessions }, { hours: coursePlan }, { items: cancelledList }, semester, { plans: ownPlans }] = await Promise.all([api("GET", "/api/oxu"), api("GET", "/api/sessions"), api("GET", "/api/course-plan"), api("GET", "/api/cancelled"), api("GET", "/api/semester"), api("GET", "/api/load-plans")]);
  const cancelled = new Set(cancelledList.map((c) => cancelKey(c.date, c.para, c.subject)));
  const load = data && data.load;
  if (!load) return show(pageHead("Yuklama"), emptyState("chart", "Yuklama hali sinxronlanmagan", "Semestr rejasi, o'tilgan va qolgan soatlar har fan bo'yicha shu yerda ko'rinadi. " + COURSE.group + " kursi soatlari sinxronlashsiz ham hisoblanadi.", h("a", { class: "button primary", href: "#/sozlamalar", text: "Sozlamalarda sinxronlash" }), "primary"));

  const P = loadPace(data, sessions, coursePlan, cancelled, semester, ownPlans);
  const { lines, independent, coursePlanHours, frac, all, est } = P;
  const excludedLines = P.excludedLines || [];
  const sums = total(lines);
  const colorOf = subjectColors(data);
  const quiet = (v) => (v ? "" : " muted");
  const heldOf = (l) => (l.done || 0) + (l.noAtt || 0) + (l.unknown || 0);
  const settled = (l) => l.finished || l.closed || l.sub;   // settled, closed or substitute slot: row shows no lag diff
  const rowLineOf = (l) => l.line || lineKey({ subject: l.course ? COURSE.subject : l.subject, group: l.course ? COURSE.group : l.group, type: l.type });
  const isCustomized = (l) => l.course ? (coursePlan !== null && coursePlan !== COURSE.planHours) || l.own : l.own;

  function openLoadEdit(l) {
    const held = heldOf(l), rowLine = rowLineOf(l);
    let mode = l.mode || "";
    const infoLine = [cleanText(l.subject), "O'tilgan: " + hrs(held) + " soat (" + Math.round(held / HOURS_PER_PARA) + " ta dars)", !l.course ? "Saytda: " + hrs(l.sitePlan) + " soat" : null].filter(Boolean).join(" · ");
    const hoursInput = h("input", { id: "load-edit-hours", name: "hours", type: "text", inputmode: "numeric", value: String(l.plan), autocomplete: "off" });
    const hoursField = h("label", { class: "field" }, h("span", { text: "Reja (max soat)" }), hoursInput);
    const presetRow = h("div", { class: "load-presets" });
    const helpP = h("p", { class: "load-sheet-help" });
    const noteInput = h("input", { id: "load-edit-note", name: "note", type: "text", maxlength: "200", value: l.note || "", placeholder: "Masalan: 1 marta o'rniga kirdim" });
    const modeBtns = [];
    const MODES = [
      ["", "Oddiy", "Reja (max soat) saytdagi xatoni tuzatish uchun qo'lda belgilanadi."],
      ["sub", "O'rniga kirilgan", "Boshqa o'qituvchi o'rniga kirilgan dars: haqiqiy max soatni yozing — ortiqcha soatlar qarz bo'lmaydi va sur'atni tushirmaydi."],
      ["exclude", "Hisobdan chiqarish", "Qator jami O'tilgan, O'tishim kerak va Jami reja hisobidan chiqariladi; istalgan vaqt pastdan qaytarish mumkin."],
    ];
    const preset = (label, val) => h("button", { type: "button", class: "small quiet load-preset-btn", text: label, onclick: () => {
      hoursInput.value = String(val);
      hoursInput.focus();
      hoursInput.select();
    } });
    presetRow.append(
      preset("2 soat (1 dars)", HOURS_PER_PARA),
      held > 0 ? preset("O'tilganicha (" + hrs(held) + " s)", held) : null,
      preset(l.course ? "Standart (" + COURSE.planHours + " s)" : "Saytda (" + hrs(l.sitePlan) + " s)", l.course ? COURSE.planHours : l.sitePlan),
    );
    const paintMode = (next) => {
      if (next === "sub" && mode !== "sub") hoursInput.value = String(held > 0 ? held : HOURS_PER_PARA);
      mode = next;
      for (const [k, btn] of modeBtns) btn.setAttribute("aria-pressed", String(k === mode));
      const hideHours = mode === "exclude";
      hoursField.hidden = hideHours;
      presetRow.hidden = hideHours;
      hoursInput.required = !hideHours;
      const found = MODES.find((x) => x[0] === mode);
      helpP.textContent = found ? found[2] : "";
    };
    const modeRow = h("div", { class: "field" }, h("span", { text: "Yuklama holati" }),
      h("div", { class: "seg-row", role: "group", "aria-label": "Yuklama holati" },
        MODES.map(([k, label]) => {
          const btn = h("button", { type: "button", class: "seg", "aria-pressed": "false", text: label, onclick: () => paintMode(k) });
          modeBtns.push([k, btn]);
          return btn;
        })));
    paintMode(mode);

    const resetBtn = isCustomized(l) ? h("button", { type: "button", class: "quiet push-left", text: "Tiklash", onclick: async () => {
      const ok = l.course
        ? await act(async () => { await api("PUT", "/api/course-plan", { hours: "" }); return api("PUT", "/api/load-plans", { line: rowLine, hours: "", mode: "", note: "" }); })
        : await act(() => api("PUT", "/api/load-plans", { line: rowLine, hours: "", mode: "", note: "" }));
      if (!ok) return;
      dayMemo = null;
      sheetBox.close();
      say("Asl holatiga qaytarildi", true);
      loadView();
    } }) : null;

    const form = h("form", { class: "stack" },
      h("p", { class: "sub", text: infoLine }),
      modeRow,
      helpP,
      hoursField,
      presetRow,
      h("label", { class: "field" }, h("span", { text: "Izoh (ixtiyoriy)" }), noteInput),
      h("div", { class: "dialog-actions" },
        resetBtn,
        h("button", { type: "button", class: "quiet", text: "Bekor qilish", onclick: () => sheetBox.close() }),
        h("button", { type: "submit", class: "primary", text: "Saqlash" })));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = hoursInput.value.trim(), note = noteInput.value.trim();
      let saved = null;
      if (l.course) {
        saved = await act(async () => {
          if (mode === "exclude") {
            return api("PUT", "/api/load-plans", { line: rowLine, hours: 0, mode: "exclude", note });
          }
          await api("PUT", "/api/course-plan", { hours: val });
          if (mode === "sub" || note) {
            return api("PUT", "/api/load-plans", { line: rowLine, hours: val, mode, note });
          }
          return api("PUT", "/api/load-plans", { line: rowLine, hours: "", mode: "", note: "" });
        });
      } else {
        const baseHours = l.closed ? held : l.sitePlan;
        const resetSite = mode === "" && !note && val !== "" && Number(val) === baseHours;
        const payload = mode === "exclude" ? { line: rowLine, hours: 0, mode: "exclude", note }
          : resetSite ? { line: rowLine, hours: "", mode: "", note: "" }
          : { line: rowLine, hours: val, mode, note };
        saved = await act(() => api("PUT", "/api/load-plans", payload));
      }
      if (!saved) return;
      dayMemo = null;
      sheetBox.close();
      say(mode === "exclude" ? "Hisobdan chiqarildi" : mode === "sub" ? "O'rniga kirilgan sifatida saqlandi" : "Saqlandi", true);
      loadView();
    });
    openSheet(l.group + " · " + l.type, form);
    if (mode !== "exclude") { hoursInput.focus(); hoursInput.select(); }
  }

  // a row's cells (web/UI-RULES.md): plan, held, one bar for how far it got, and the difference in hours;
  // what is left and what is in the timetable live in the bar and its title, not in columns of their own
  const label = (td, text) => { td.dataset.label = text; return td; };
  const diffCell = (l, sum) => {
    const off = sum.diff === null || settled(l);
    return label(h("td", { class: "num" }, off ? h("span", { class: "muted", text: "–" })
      : h("span", { class: "delta " + deltaTone(sum.diff), text: Math.abs(sum.diff) < 0.05 ? "0" : signed(sum.diff) })), "Farq, soat");
  };
  const barTone = (l, sum) => (settled(l) ? (l.finished && !l.closed && !l.sub ? "ok" : "neutral") : paceTone(sum.diff));
  const rate = (l, sum) => {
    const queuedH = (l.queued || 0) * HOURS_PER_PARA, need = settled(l) ? null : needPct(sum);
    const tip = [pct1(sum.pct) + " o'tildi", queuedH ? "jadvalda yana " + hrs(queuedH) + " soat" : null, need === null ? null : "bugun kerak " + pct1(need)].filter(Boolean).join(" · ");
    return h("span", { class: "rate", title: tip },
      paceBar(sum.pct, need, null, sum.plan ? 100 * queuedH / sum.plan : 0, barTone(l, sum)),
      h("small", { class: "rate-note", text: tip }));   // read aloud on a desktop, shown on a phone (no hover there)
  };
  const planCell = (l) => {
    const showOrig = (l.own || l.sub || l.closed) && l.sitePlan !== undefined && l.sitePlan !== l.plan;
    return h("span", { class: "plan-cell", title: showOrig ? "Saytda " + hrs(l.sitePlan) + " soat, tuzatilgan " + hrs(l.plan) + " soat" : null },
      h("button", { type: "button", class: "plan-edit" + (l.own || l.sub ? " own" : ""), text: (l.course ? "~" : "") + hrs(l.plan),
        title: showOrig ? null : "Reja va holatni sozlash",
        "aria-label": l.group + " (" + l.type + ") reja soatini sozlash",
        onclick: (e) => { e.stopPropagation(); openLoadEdit(l); } }),
      showOrig ? h("small", { class: "plan-note" }, "saytda ", h("span", { class: "plan-orig num", text: hrs(l.sitePlan) }), h("span", { class: "sm-only", text: ", tuzatilgan" })) : null);
  };
  const numbers = (l, sum, planNode, actionNode) => [
    label(h("td", { class: "num" }, planNode ?? hrs(l.plan)), "Reja, soat"),
    label(h("td", { class: "num" + quiet(heldOf(l)), text: hrs(heldOf(l)) }), "O'tilgan, soat"),
    label(h("td", { class: "w-rate" }, rate(l, sum)), "Bajarilishi"),
    diffCell(l, sum),
    h("td", { class: "w-act" }, actionNode || null)];

  // one badge per row: a substitute or closed row says so (its numbers read differently), then the state
  // that asks for something, then a finished row; the hours behind each stay in the grey line below
  const rowBadge = (l) => l.sub ? badge("O'rniga")
    : l.closed ? badge("Yopilgan")
    : l.noAtt ? h("span", { title: hrs(l.noAtt) + " soat: dars o'tilgan, lekin saytda davomat saqlanmagan" }, badge("Davomatsiz", "warn"))
    : l.over ? h("span", { title: "Rejadan " + hrs(l.over) + " soat ko'p o'tilgan" }, badge("Ortiqcha", "warn"))
    : !l.course && l.left === 0 ? badge("Tugagan", "ok", "check")
    : null;
  // the rest of what is known about a row is grey text under its name
  const rowFacts = (l, byPeriod) => [
    l.noAtt ? hrs(l.noAtt) + " soat davomatsiz" : null,
    l.unknown ? hrs(l.unknown) + " soat noma'lum" : null,
    l.over ? "+" + hrs(l.over) + " soat ortiqcha" : null,
    l.course && !l.sub ? "taxminiy reja" : null,
    !byPeriod && l.sirtqi && !l.closed && !l.finished && !l.sub ? "sirtqi" + (l.window ? " · " + shortDate(l.window.first) + " – " + shortDate(l.window.last) : "") : null,
  ].filter(Boolean);

  const line = (l, byPeriod) => {
    const sirtqiTip = l.sirtqi ? (l.window ? "O'qish davri: " + shortDate(l.window.first) + " – " + shortDate(l.window.last) + ". Farq shu davr ish kunlari bo'yicha." : "Hali dars bo'lmagan: farq 0 dan hisoblanadi.") : null;
    const editBtn = h("button", { type: "button", class: "ctx-icon load-edit-btn", title: "Reja va holatni sozlash", "aria-label": l.group + " (" + l.type + ") yuklamasini sozlash", onclick: (e) => { e.stopPropagation(); openLoadEdit(l); } }, icon("edit"));
    const facts = rowFacts(l, byPeriod);
    const sub = byPeriod || facts.length
      ? h("small", { class: "who-sub" }, byPeriod ? [h("span", { class: "dot" }), cleanText(l.subject)] : null, facts.length ? (byPeriod ? " · " : "") + facts.join(" · ") : null)
      : null;
    return h("tr", { class: "line" + (byPeriod ? " " + colorOf(l.subject) : "") + (l.closed ? " off" : "") + (l.course ? " tap" : ""), onclick: l.course ? (e) => { if (!e.target.closest("input, button")) openLoadEdit(l); } : null },
      h("td", { class: "who", title: sirtqiTip },
        h("div", { class: "who-main" }, h("span", { class: "who-name", text: l.group }), rowBadge(l)),
        sub,
        l.note ? h("small", { class: "who-note", text: l.note }) : null),
      label(h("td", { class: "nowrap muted load-type", text: l.type }), "Turi"),
      numbers(l, Pace.summary([l], frac), planCell(l), editBtn));
  };

  const behindCount = lines.filter((l) => !settled(l) && l.plan && Pace.summary([l], frac).diff <= -PARA_SLACK).length;
  const noAttCount = lines.filter((l) => l.noAtt > 0).length;
  const editedCount = lines.filter((l) => l.own || l.sub).length;
  if ((lf.filter === "behind" && !behindCount) || (lf.filter === "noatt" && !noAttCount) || (lf.filter === "edited" && !editedCount)) lf.filter = "all";
  const matchLoad = (l) => lf.filter === "behind" ? (!settled(l) && l.plan && Pace.summary([l], frac).diff <= -PARA_SLACK)
    : lf.filter === "noatt" ? l.noAtt > 0
    : lf.filter === "edited" ? (l.own || l.sub) : true;
  const shownLines = lines.filter(matchLoad);
  const periodChip = (p) => {
    if (p.kind !== "session") return null;
    if (p.state === "active") return badge("Hozir", "neutral");
    if (p.state === "upcoming") return badge("Kutilmoqda");
    if (p.state === "done") return badge("Tugagan", "ok", "check");
    return null;
  };
  const groups = lf.group === "period"
    ? groupByPeriod(shownLines, semester, today()).map((p) => {
      const sumLine = { ...total(p.lines), finished: p.lines.every(settled) };
      const meta = p.first && p.last ? shortDate(p.first) + " – " + shortDate(p.last) : p.kind === "unscheduled" ? "Jadvalda hali yo'q" : "";
      const cls = "subject-row period-row" + (p.kind === "session" && p.state === "active" ? " is-active" : p.state === "done" ? " is-done" : "");
      return h("tbody", { class: "period-group" },
        h("tr", { class: cls },
          h("th", { scope: "rowgroup", colspan: "2" },
            h("span", { class: "period-head" },
              h("span", { text: p.title }),
              meta ? h("span", { class: "period-meta", text: meta }) : null,
              periodChip(p))),
          numbers(sumLine, Pace.summary(p.lines, frac))),
        p.lines.map((l) => line(l, true)));
    })
    : [...new Set(shownLines.map((l) => l.subject))].map((name) => {
      const mine = shownLines.filter((l) => l.subject === name);
      return h("tbody", { class: colorOf(name) },
        h("tr", { class: "subject-row" }, h("th", { scope: "rowgroup", colspan: "2" }, h("span", { class: "dot" }), cleanText(name)), numbers(total(mine), Pace.summary(mine, frac))),
        mine.map((l) => line(l, false)));
    });
  const loadToolbar = h("div", { class: "toolbar" },
    h("div", { class: "seg-row", role: "group", "aria-label": "Yuklama ko'rinishi" },
      [["period", "Davrlar"], ["subject", "Fanlar"]].map(([k, text]) =>
        h("button", { type: "button", class: "seg", "aria-pressed": String(lf.group === k), onclick: () => { lf.group = k; loadView(); } }, text))),
    behindCount || noAttCount || editedCount ? h("div", { class: "seg-row", role: "group", "aria-label": "Yuklama filtri" },
      [["all", "Barcha guruhlar", lines.length], behindCount ? ["behind", "Orqada qolgan", behindCount] : null, noAttCount ? ["noatt", "Davomatsiz", noAttCount] : null, editedCount ? ["edited", "Tuzatilgan", editedCount] : null].filter(Boolean)
        .map(([k, text, n]) => h("button", { type: "button", class: "seg", "aria-pressed": String(lf.filter === k), onclick: () => { lf.filter = k; loadView(); } }, text, h("span", { class: "seg-n", text: String(n) })))) : null);

  // ---- compute forecast and diagnostic notes first so hero deck can surface forecast cleanly
  const need = needPct(all), W = P.weekly;
  const queuedPct = all.plan ? 100 * sums.queued * HOURS_PER_PARA / all.plan : 0;
  const facts = [];
  let forecast = null;
  if (W.projected !== null && all.plan && P.daysLeft > 0) {
    const short = all.plan - W.projected;
    forecast = (short >= PARA_SLACK ? ["bad", "Shu sur'atda semestr oxirida " + est + h1(Math.min(all.plan, W.projected)) + " soat bo'ladi (" + est + h1(short) + " soat yetmaydi)."]
      : ["ok", "Shu sur'atda reja semestr oxirigacha to'liq bajariladi."]);
  }
  if (all.left > 0) {
    const queuedHours = sums.queued * HOURS_PER_PARA, open = all.left - queuedHours;
    facts.push(open >= PARA_SLACK ? ["", "Jadvalda yana " + sums.queued + " ta dars bor (" + hrs(queuedHours) + " soat). Qolgan " + est + h1(open) + " soat hali jadvalga qo'yilmagan."]
      : ["", "Jadvaldagi " + sums.queued + " ta dars (" + hrs(queuedHours) + " soat) qolgan rejani yopadi."]);
  }
  const worst = lines.filter((l) => !settled(l) && l.plan).map((l) => [l, Pace.summary([l], frac).diff]).sort((x, y) => x[1] - y[1])[0];
  if (worst && worst[1] <= -PARA_SLACK) facts.push(["bad", "Eng ko'p orqada: " + cleanText(worst[0].subject) + ", " + worst[0].group + " (" + worst[0].type + "), " + signed(worst[1]) + " soat."]);
  if (sums.noAtt) facts.push(["warn", h("span", {}, hrs(sums.noAtt) + " soat davomatsiz: dars o'tilgan, lekin saytda davomat saqlanmagan. ", h("a", { href: "#/jadval", text: "Jadvalda ko'rish" }))]);
  const factCard = facts.length ? h("details", { class: "fold-line", "data-key": "load-more" }, h("summary", { text: "Batafsil" }),
    h("ul", { class: "plain facts" }, facts.map(([kind, text]) => h("li", { class: kind || null }, h("i", { class: "fact-dot" }), typeof text === "string" ? h("span", { text }) : text)))) : null;

  // ---- top authoritative Solid Obsidian Command Deck: huge %, held/plan, remaining, and today's expected load
  const totalCustom = editedCount + excludedLines.length;
  const openLeft = Math.max(0, all.left - sums.queued * HOURS_PER_PARA);
  const typeSummary = P.types.map((x) => (x.type || "Boshqa") + " " + (x.est ? "~" : "") + h1(x.sum.plan)).join(" · ");
  const heroTone = all.diff === null ? "neutral" : paceTone(all.diff);
  const heroWord = all.diff === null ? "Boshlanmagan" : Math.abs(all.diff) < PARA_SLACK ? "Rejada" : all.diff > 0 ? "Oldinda" : "Orqada";
  const spotBadgeCls = "spot-badge " + ({ ok: "is-done", warn: "is-warn", bad: "is-bad" }[heroTone] || "is-next");

  const kpi = (label, val, unit, noteNode, tone) => h("div", { class: "load-kpi" + (tone && tone !== "neutral" ? " is-" + tone : "") },
    h("span", { class: "load-kpi-label", text: label }),
    h("p", { class: "load-kpi-num num" }, h("b", { class: "load-kpi-val", text: val }), unit ? h("span", { class: "load-kpi-unit", text: unit }) : null),
    noteNode ? h("span", { class: "load-kpi-note" }, noteNode) : null);

  // the deck says each figure once: the share held up top, the hours in the four cells below
  const heldNote = Math.round(all.held / HOURS_PER_PARA) + " ta dars";
  const leftNote = all.left > 0
    ? est + Math.ceil(all.left / HOURS_PER_PARA) + " ta dars · jadvalda " + hrs(sums.queued * HOURS_PER_PARA) + " soat" + (openLeft >= PARA_SLACK ? " · ochiq " + est + h1(openLeft) + " soat" : "")
    : "Reja to'liq bajarilgan";
  const todayNote = all.diff === null ? "Semestr hali boshlanmagan"
    : Math.abs(all.diff) < PARA_SLACK ? "Bugungi reja bilan teng"
    : h1(Math.abs(all.diff)) + " soat " + (all.diff < 0 ? "orqada" : "oldinda");

  const heroDeck = h("section", { class: "card load-hero-deck", "aria-label": "Umumiy yuklama" },
    h("div", { class: "load-hero-top" },
      h("div", { class: "load-hero-headline" },
        h("b", { class: "load-hero-pct num", text: pct1(all.pct) }),
        h("span", { class: "load-hero-of", text: "rejadan o'tildi" })),
      h("span", { class: spotBadgeCls, text: heroWord })),
    h("div", { class: "load-hero-progress" },
      paceBar(all.pct, need, "big", queuedPct, heroTone),
      h("div", { class: "load-hero-legend" },
        h("span", {}, h("i", { class: "k-done " + heroTone }), "O'tildi"),
        sums.queued ? h("span", {}, h("i", { class: "k-soon" }), "Jadvalda") : null,
        need === null ? null : h("span", {}, h("i", { class: "k-need" }), "Bugun kerak " + est + pct1(need)),
        forecast ? h("span", { class: "load-hero-forecast", text: forecast[1] }) : null)),
    h("div", { class: "load-kpis", "aria-label": "Yuklama ko'rsatkichlari" },
      kpi("O'tilgan", h1(all.held), "soat", heldNote),
      kpi("O'tishim kerak", all.left > 0 ? est + h1(all.left) : "0", "soat", leftNote, all.left === 0 && all.plan > 0 ? "ok" : null),
      kpi("Jami reja", est + h1(all.plan), "soat", (typeSummary || "Guruhlar rejasi") + (totalCustom ? " · " + totalCustom + " tuzatilgan" : "")),
      kpi("Bugungi reja", all.expected !== null ? est + h1(all.expected) : "–", all.expected !== null ? "soat" : null, todayNote, heroTone)));

  const breakdownCard = h("section", { class: "card load-breakdown", "aria-label": "Dars turlari va haftalik sur'at" },
    P.types.map(({ type, sum: x, est: e }) => {
      return h("div", { class: "load-br-cell" },
        h("div", { class: "type-bar-head" },
          h("b", { text: type || "Boshqa" }),
          h("span", { class: "num", text: h1(x.held) + " / " + (e ? "~" : "") + h1(x.plan) + " soat" })),
        meter(x.pct, METER_TONE[paceTone(x.diff)]),
        h("small", { class: "muted num", text: x.diff === null ? "Semestr hali boshlanmagan" : Math.abs(x.diff) < PARA_SLACK ? "Rejada" : h1(Math.abs(x.diff)) + " soat " + (x.diff < 0 ? "orqada" : "oldinda") }));
    }),
    h("div", { class: "load-br-cell" },
      h("div", { class: "type-bar-head" },
        h("b", { text: "Haftalik sur'at" }),
        h("span", { class: "num muted", text: P.daysLeft + " ish kuni qoldi" })),
      W.required !== null
        ? h("p", { class: "load-br-pace num" }, "Haftasiga ", h("b", { text: est + h1(W.required) + " soat" }), " kerak")
        : h("p", { class: "load-br-pace num", text: "Semestr yakunlangan" }),
      h("small", { class: "muted num", text: "Hozirgi tezlik: " + (W.current === null ? "–" : h1(W.current) + " soat/hafta") })));

  const excludedCard = excludedLines.length ? h("section", { class: "card flush load-excluded", "aria-labelledby": "excluded-h" },
    h("div", { class: "card-head" },
      h("h2", { id: "excluded-h", text: "Hisobdan chiqarilgan yuklamalar" }),
      h("span", { class: "muted small", text: excludedLines.length + " ta qator" })),
    h("ul", { class: "plain load-excluded-list" }, excludedLines.map((ex) => h("li", { class: "load-excluded-row" },
      h("div", { class: "load-excluded-info" },
        h("div", { class: "who-main" }, h("b", { text: ex.group }), h("span", { class: "muted", text: ex.type })),
        h("small", { class: "muted", text: cleanText(ex.subject) + " · saytda " + hrs(ex.sitePlan ?? ex.plan) + " soat · o'tilgan " + hrs(heldOf(ex)) + " soat" + (ex.note ? " · " + ex.note : "") })),
      h("button", { type: "button", class: "small", text: "Qaytarish", onclick: async () => {
        if (!await act(() => api("PUT", "/api/load-plans", { line: rowLineOf(ex), hours: "", mode: "", note: "" }))) return;
        dayMemo = null;
        say("Hisobga qaytarildi", true);
        loadView();
      } }))))) : null;

  const extra = Object.entries(independent);
  const subInfo = h("span", { class: "load-sub" },
    [load.semester, load.position].filter(Boolean).join(" · "),
    (load.semester || load.position) ? " · " : "",
    h("b", { class: "num", text: P.day + "/" + P.days + " ish kuni" }),
    P.week ? " · " + P.week + "/" + P.weeks + " hafta" : "",
    " (" + shortDate(semester.start) + " – " + shortDate(P.end) + ") · ",
    h("a", { href: "#/sozlamalar", text: "o'zgartirish" }));
  show(withAge(data, "unsaved", "Shundan keyin o'tgan darslar holati noma'lum.", pageHead("Yuklama", subInfo)),
    !load.start ? h("p", { class: "sub" }, "To'liq hisob uchun ", h("a", { href: "#/sozlamalar", text: "Sozlamalarda qayta sinxronlang" }), ": o'tilgan soatlar butun semestr jadvalidan olinadi.") : null,
    heroDeck,
    breakdownCard,
    loadToolbar,
    h("div", { class: "card flush" }, h("table", { class: "load cards-sm" },
      h("caption", { class: "sr-only", text: "Semestr yuklamasi jadvali" }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: lf.group === "period" ? "Davr va guruh" : "Fan va guruh" }), h("th", { scope: "col", text: "Turi" }),
        [["Reja", "Reja (max soat) — xato bo'lsa bosib tahrirlash mumkin"], ["O'tilgan"]].map(([x, tip]) => h("th", { scope: "col", class: "num", title: tip || null }, x, h("span", { class: "unit", text: "soat" }))),
        h("th", { scope: "col", class: "w-rate", title: "To'q qism o'tilgani, och qism jadvaldagi hali o'tilmagan darslar, tik chiziqcha bugungi kerakli nuqta", text: "Bajarilishi" }),
        h("th", { scope: "col", class: "num", title: "O'tilgan soat minus shu kungacha o'tilishi kerak bo'lgan soat. Tugagan, yopilgan va o'rniga kirilgan guruhlarda ko'rsatilmaydi." }, "Farq", h("span", { class: "unit", text: "soat" })),
        h("th", { scope: "col", class: "w-act" }, h("span", { class: "sr-only", text: "Sozlash" })))),
      groups)),
    excludedCard,
    extraLoadCard(data),
    h("div", { class: "notes" },
      factCard,
      extra.length ? h("p", {}, h("b", { text: "Mustaqil ta'lim: " + hrs(extra.reduce((n, [, v]) => n + v, 0)) + " soat" }), " (" + extra.map(([n, v]) => cleanText(n) + " " + hrs(v)).join(", ") + "). Jadvalga kirmaydi va hisobga qo'shilmagan.") : null,
      h("details", { class: "fold-line", "data-key": "how-load" }, h("summary", { text: "Qanday hisoblanadi?" }),
        h("dl", { class: "defs" }, [
          ["O'tilgan soat", "Dars jadvalidan hisoblanadi: 1 para = 2 soat. Sayt bu raqamni bermaydi."],
          ["Farq", "O'tilgan soat minus shu kungacha kerak bo'lgan soat. Kerakli soat = reja × (o'tgan ish kunlari ÷ semestr ish kunlari). Bu ilovaning hisobi, sayt raqami emas."],
          ["Ish kunlari", "Dushanba–shanba, yakshanbasiz. Semestr boshi va haftalar soni Sozlamalarda."],
          ["Davomatsiz / Noma'lum", "Dars o'tgan lekin davomat saqlanmagan yoki oxirgi sinxronlashdan keyin tugagan soatlar O'tilgan ichida, guruh nomi ostida alohida yoziladi."],
          ["Reja tuzatish va O'rniga", "Istalgan qatorning Reja soatini yoki qalamcha tugmasini bosib max soatni o'zgartiring, «O'rniga kirilgan» (2 soat) deb belgilang yoki hisobdan chiqaring. Tuzatilgan reja ostida saytdagi soat kichik yozuvda turadi."],
          ["Sirtqi guruhlar", "S1-KT-22, SM7-KT-22 kabi guruhlar o'z o'qish davri bo'yicha o'lchanadi: birinchi darsidan jadvaldagi oxirgi darsigacha, kamida 3 hafta."],
          ["Yopilgan guruhlar", "Rejasi o'tilgan soatga teng olingan, taqqoslashga kirmaydi. Tugagan va o'rniga kirilgan guruhlarda farq ko'rsatilmaydi."],
          [COURSE.group, "Saytdagi yuklamada yo'q: rejasi taxminiy (~), o'tilgani shu ilovadagi tugatilgan darslardan."],
          ["Bajarilishi chizig'i", "To'q qism o'tilgani, och qism jadvaldagi hali o'tilmagan darslar, tik chiziqcha bugungi kerakli nuqta. Ustiga olib borsangiz foizi chiqadi."],
          ["Ranglar", "Yashil: rejada yoki oldinda (farq 1 paradan kam yoki oldinda). Sariq: 1–3 para orqada. Qizil: 3 paradan ko'p orqada. Kulrang: tugagan, yopilgan yoki o'rniga kirilgan."],
        ].map(([term, text]) => [h("dt", { text: term }), h("dd", { text })])))));
}

// the year's additional load (Qo'shimcha yuklamalarim): what each kind of work may bring and what is approved
function extraLoadCard(data) {
  const x = data && data.extra_load;
  if (!x || !x.bands.length) return null;
  const hoursOf = (v) => parseFloat(String(v).replace(",", ".")) || 0;
  const approved = x.bands.reduce((n, b) => n + hoursOf(b.approved), 0);
  const used = x.bands.filter((b) => hoursOf(b.approved) > 0);
  return h("section", { class: "card flush extra-load", "aria-labelledby": "extra-h" },
    h("header", { class: "lms-head" },
      h("div", {}, h("h2", { id: "extra-h", text: "Qo'shimcha yuklama" }),
        h("p", { class: "muted small", text: approved ? hrs(approved) + " soat tasdiqlangan · " + used.length + " ta bandda" : "Hali hech qaysi ish kiritilmagan · " + x.bands.length + " ta band" })),
      h("a", { href: SITE + "/yuklama/mening.asp", target: "_blank", rel: "noopener", text: "Saytda ish qo'shish" })),
    h("table", { class: "cards-sm" },
      h("caption", { class: "sr-only", text: "Qo'shimcha yuklama bandlari" }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Band" }), h("th", { scope: "col", class: "num", text: "Limit" }), h("th", { scope: "col", class: "num", text: "Tasdiqlangan" }))),
      h("tbody", {}, [...used, ...x.bands.filter((b) => !hoursOf(b.approved))].map((b) => h("tr", { class: hoursOf(b.approved) ? null : "off" },
        h("td", { text: b.name }), h("td", { class: "num nowrap", "data-label": "Limit", text: b.limit }), h("td", { class: "num nowrap", "data-label": "Tasdiqlangan", text: b.approved }))))),
    x.works.length ? h("ul", { class: "plain papers" }, x.works.map((w) => h("li", {},
      h("b", { text: w.work }), h("small", { text: [w.band, w.date, w.hours ? w.hours + " soat" : ""].filter(Boolean).join(" · ") }),
      badge(w.status || "–", /tasdiq/i.test(w.status) ? "ok" : /rad/i.test(w.status) ? "bad" : null, /tasdiq/i.test(w.status) ? "check" : null)))) : null);
}

/* ------------------------------------------------------------ cabinet (digital.oxu.uz) */
function stamp(ts) { return dayText(new Date(ts * 1000).toLocaleDateString("en-CA", { timeZone: TZ })) + " " + timeText(ts); }

// Login through the Chrome extension (extension/): the button asks it to open the site, and once the
// teacher is logged in it posts the session cookie back here. It goes through the same sync request
// as a pasted cookie, so the owner-ID check and the "only a working cookie is kept" rule still apply.
const helperOn = () => document.documentElement.dataset.oxuHelper === "1";
window.addEventListener("message", async (e) => {
  const m = e.data;
  if (e.source !== window || e.origin !== location.origin || !m || m.source !== "attendance-helper" || m.type !== "cookie") return;
  say("Cookie olindi. Tekshirilmoqda va sinxronlanmoqda, bir daqiqagacha kuting…", true, true);
  let res = null;
  try { res = await api("POST", "/api/oxu/sync", { cookie: m.cookie }); } catch (err) {
    // the site tab hands over its cookie on every page, also before the login: that one is no error
    const early = err.code === "oxu_session";   // a cookie the site does not accept (yet)
    window.postMessage({ source: "attendance-app", type: "result", ok: false, quiet: early }, location.origin);
    say(early ? "Sayt hali kirishni tasdiqlamadi, kutilmoqda…" : err.message, early, early);
    return;
  }
  window.postMessage({ source: "attendance-app", type: "result", ok: true }, location.origin);
  if (res.warnings.length) say("Qisman yangilandi. " + res.warnings.join("; ")); else say("Ma'lumotlar yangilandi", true);
  route();   // redraws the page, and the badge with it
});

window.postMessage({ source: "attendance-app", type: "ready" }, location.origin);

async function cabinetView() {
  const show = painter(cabinetView, null);   // paints only while this is still the page
  const [{ data, synced_at }, st, backup] = await Promise.all([api("GET", "/api/oxu"), api("GET", "/api/oxu/status"), api("GET", "/api/backup")]);
  const finish = async (res) => {
    if (!res) return cabinetView();
    await cabinetView(); refreshBadge();
    if (res.warnings.length) say("Qisman yangilandi. " + res.warnings.join("; ")); else say("Ma'lumotlar yangilandi", true);
  };
  const cookie = h("input", { name: "cookie", type: "password", autocomplete: "off", required: true, placeholder: "Sessiya kalitini bu yerga joylang", "aria-label": "digital.oxu.uz ulanish kaliti" });
  const save = h("button", { type: "submit", class: st.has_cookie && st.state !== "expired" ? null : "primary", text: "Ulash" });
  const cookieForm = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      save.disabled = true; save.textContent = "Tekshirilmoqda…";
      const res = await act(() => api("POST", "/api/oxu/sync", { cookie: cookie.value }));
      cookie.value = ""; save.disabled = false; save.textContent = "Ulash";
      finish(res);
    } },
    h("ol", { class: "plain sync-guide" },
      h("li", { text: "1. Brauzerda digital.oxu.uz saytiga kiring." }),
      h("li", { text: "2. F12 → Network bo'limida istalgan so'rovning Request Headers → Cookie qatoridan nusxa oling." }),
      h("li", { text: "3. Quyidagi maydonga joylab «Ulash» tugmasini bosing. Faqat ishlaydigan kalit saqlanadi." })),
    h("div", { class: "sync-row" }, cookie, save));
  const needsCookie = !st.has_cookie || st.state === "expired" || st.state === "wrong_account";
  const syncDisabledReason = !st.owner ? "Avval ID raqamingizni saqlang"
    : !st.has_cookie ? "Avval digital.oxu.uz hisobingizni ulang"
    : st.state === "expired" ? "Kirish muddati tugagan — qayta ulaning"
    : null;
  const now = h("button", { type: "button", class: needsCookie ? null : "primary", text: "Hozir sinxronlash", title: syncDisabledReason, disabled: !!syncDisabledReason, onclick: async () => {
      now.disabled = true; now.textContent = "Sinxronlanmoqda…";
      finish(await act(() => api("POST", "/api/oxu/sync", {})));
    } });
  const login = !helperOn() || !st.owner ? null : h("button", { type: "button", class: needsCookie ? "primary" : null, text: "digital.oxu.uz ga kirish", title: "Saytda login qilasiz, ulanish avtomatik tiklanadi", onclick: () => {
      say("digital.oxu.uz ochildi: u yerda login qiling, qolganini o'zi qiladi", true, true);
      window.postMessage({ source: "attendance-app", type: "login" }, location.origin);
    } });
  const STATES = {
    none: ["", st.owner ? "digital.oxu.uz ulanmagan" : "O'qituvchi ID raqamini kiriting", st.owner ? "Jadval, yuklama va KPI avtomatik yangilanishi uchun sayt hisobingizni ulang." : "Faqat o'z ma'lumotlaringiz olinishi uchun avval shaxsiy ID raqamingizni saqlang."],
    ok: ["ok", "digital.oxu.uz ulangan", "Kunduzi har 30 daqiqada, tunda (22:00–08:00) har 5 soatda avtomatik yangilanadi."],
    error: ["warn", "Oxirgi yangilanish o'xshamadi", "Sayt vaqtincha javob bermadi. Keyingi jadval bo'yicha yana urinadi."],
    expired: ["bad", "Kirish muddati tugadi", helperOn() ? "«digital.oxu.uz ga kirish» tugmasini bosib qayta kiring." : "Avtomatik yangilanish to'xtadi. Saytga qayta kirib ulanishni yangilang."],
    wrong_account: ["bad", "Boshqa hisob aniqlandi", "Sessiya ID " + st.wrong_id + " hisobiga tegishli, ma'lumot olinmadi. O'z hisobingizga qaytsangiz, sinxronlash o'zi davom etadi."],
  };
  const [kind, titleText, hint] = STATES[st.state] || STATES.none;
  const ownerInput = h("input", { name: "code", inputmode: "numeric", value: st.owner, required: true, autocomplete: "off", placeholder: "Masalan: 123456", "aria-label": "Mening ID raqamim" });
  const saveOwner = async (e) => {
    e.preventDefault();
    if (st.owner && ownerInput.value.trim() !== st.owner && !(await ask("ID o'zgartirilsinmi? Avvalgi hisobning sinxronlangan ma'lumotlari o'chiriladi.", "O'zgartirish", true))) return;
    if (await act(() => api("PUT", "/api/oxu/owner", { code: ownerInput.value }))) { say("Saqlandi", true); cabinetView(); }
  };
  const ownerRow = h("form", { class: "stack", onsubmit: saveOwner },
    h("p", { class: "sub", text: "Sinxronlash faqat shu ID hisobidan olinadi. ID ni saytdagi Kabinet sahifasida «Maxsus kod» sifatida ko'rasiz." }),
    h("div", { class: "sync-row" }, ownerInput, h("button", { type: "submit", class: st.owner ? null : "primary", text: "ID ni saqlash" })));
  const manualFold = h("details", { class: "fold-line", open: !helperOn() },
    h("summary", { text: "Qo'lda ulash (brauzer orqali)" }), cookieForm);
  const form = h("section", { class: "card sync" + (st.state === "expired" ? " alert" : ""), "aria-label": "digital.oxu.uz bilan sinxronlash" },
    h("div", { class: "sync-head" },
      h("div", {}, h("h2", {}, h("span", { class: "state-dot " + kind }), titleText), h("p", { class: "sub", text: hint })),
      h("div", { class: "sync-actions" }, login, now)),
    st.next_sync || st.last_sync ? h("p", { class: "times" }, st.last_sync ? ["Oxirgi: ", h("b", { class: "mono", text: stamp(st.last_sync) })] : null,
      st.next_sync ? ["   Keyingi: ", h("b", { class: "mono", text: stamp(st.next_sync) })] : null) : null,
    st.warnings.length ? h("p", { class: "times", text: "Ogohlantirish: " + st.warnings.join("; ") }) : null,
    st.owner ? h("p", { class: "times" }, "Hisob: ", h("b", { class: "mono", text: "ID " + st.owner })) : ownerRow,
    !st.owner ? null : needsCookie ? manualFold : h("details", { class: "fold-line" }, h("summary", { text: "Ulanish va hisob sozlamalari" }), cookieForm, ownerRow,
      h("button", { type: "button", class: "quiet", text: "Ulanishni uzish", onclick: async () => {
        if (!(await ask("digital.oxu.uz ulanishi uzilsinmi? Avtomatik yangilanish to'xtaydi.", "Uzish", true))) return;
        if (await act(() => api("DELETE", "/api/oxu/cookie"))) cabinetView();
      } })));
  const head = pageHead("Sozlamalar", synced_at ? "digital.oxu.uz ma'lumotlari" : "Hali sinxronlanmagan");
  const accountCard = h("section", { class: "card account-card", "aria-labelledby": "acct-h" },
    h("div", { class: "account-row" },
      h("div", {}, h("h2", { id: "acct-h", text: "Hisob" }), h("p", { class: "sub", text: "Joriy sessiyani yakunlash" })),
      h("a", { class: "button", href: "/logout", text: "Chiqish" })));
  const mainCol = h("div", { class: "settings-main" }, form, await semesterForm(),
    !data ? h("p", { class: "muted", text: "Jadval, yuklama va KPI o'z bo'limlarida ko'rinadi. Yuqorida birinchi sinxronlashni bajaring." }) : null);
  const sideCol = h("div", { class: "settings-side" }, themeCard(), backupCard(backup), accountCard);
  show(head, h("div", { class: "settings" }, mainCol, sideCol));
}
// the colour theme: the saved choice, or following the system (theme.js keeps data-theme and the saved value)
function themeCard() {
  const box = h("div", { class: "theme-grid", role: "group", "aria-label": "Mavzu" });
  const paint = () => box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === themeChoice())));
  for (const [v, text, hint] of [["dark", "Qorong'i", "Tungi · standart"], ["light", "Yorug'", "Kunduzgi"], ["auto", "Tizimga qarab", "Avtomatik"]])
    box.append(h("button", { type: "button", class: "theme-opt", "data-theme-set": v, onclick: () => { setTheme(v); paintTheme(); paint(); } },
      themeThumb(v),
      h("span", { class: "theme-opt-meta" }, h("b", { text }), h("small", { class: "muted", text: hint }))));
  paint();
  return h("section", { class: "card", "aria-labelledby": "theme-h" }, h("h2", { id: "theme-h", text: "Ko'rinish" }), h("div", { class: "gap-top" }, box));
}
// when the database was last copied; a copy is made by `attendance backup` (see README), not by this page
function backupCard(b) {
  const age = b.last ? (Date.now() / 1000 - b.last) / 86400 : null;
  const text = age === null ? "Zaxira nusxa hali olinmagan." : "Oxirgi zaxira nusxa: " + stamp(b.last) + (age > 2 ? " (" + Math.floor(age) + " kun oldin)" : "") + ".";
  return h("section", { class: "card", "aria-labelledby": "backup-h" }, h("h2", { id: "backup-h", text: "Zaxira nusxa" }),
    h("p", { class: "sub" + (age === null || age > 2 ? " warn-text" : ""), text: text }),
    h("p", { class: "sub", text: "Yangi semestr boshlanganda avtomatik zaxira olinadi. Muntazam server nusxasi administrator tomonidan sozlanadi." }));
}
// the calendar the teaching load's pace is measured against; the site does not give it
async function semesterForm() {
  const sem = await api("GET", "/api/semester");
  const start = dateField("start", sem.start);
  const weeks = h("input", { name: "weeks", type: "text", inputmode: "numeric", value: String(sem.weeks), autocomplete: "off", required: true });
  const end = () => {
    const iso = start.input.value, n = Number(weeks.value);
    if (!iso || !(n >= 1 && n <= 60)) return "";
    const S = Pace.semester(iso, n, iso);
    return n * Pace.WORK_DAYS + " ish kuni (yakshanbalar hisobga olinmaydi) · oxirgi kun: " + longDay(S.end);
  };
  const endLine = h("p", { class: "sub", text: end() });
  start.input.addEventListener("change", () => { endLine.textContent = end(); });
  weeks.addEventListener("input", () => { endLine.textContent = end(); });
  return h("section", { class: "card" }, h("h2", { text: "Semestr" }),
    h("p", { class: "sub", text: "Yuklamadagi \"shu kungacha qancha o'tilishi kerak edi\" hisobi shu ish kunlariga qarab olinadi: haftada 6 kun, dushanbadan shanbagacha." }),
    h("form", { class: "semester-form", onsubmit: async (e) => {
        e.preventDefault();
        if (await act(() => api("PUT", "/api/semester", { start: start.input.value, weeks: weeks.value.trim() }))) { await loadSemester(); say("Saqlandi", true); }
      } },
      field("Boshlanishi", start), field("Haftalar soni", weeks),
      h("button", { type: "submit", class: "primary", text: "Saqlash" })),
    endLine,
    h("div", { class: "new-semester" },
      h("p", { class: "sub", text: "Semestr tugadimi? Yangisini boshlang: talabalar arxivga o'tadi, darslar va qarzlar «Oldingi semestrlar» ostida qoladi." }),
      h("button", { type: "button", text: "Yangi semestr", onclick: () => newSemesterSheet(sem) })));
}

// the next semester: new dates, every student archived, the record kept (and backed up first)
function newSemesterSheet(sem) {
  const guess = Pace.semester(sem.start, sem.weeks, sem.start).end;
  const start = dateField("start", shiftDay(guess, 7 * 6));   // a winter break of about six weeks
  const weeks = h("input", { name: "weeks", type: "text", inputmode: "numeric", value: String(sem.weeks), autocomplete: "off", required: true });
  const hours = h("input", { name: "hours", type: "text", inputmode: "numeric", value: "", placeholder: "o'zgarmaydi", autocomplete: "off" });
  openSheet("Yangi semestr", h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      if (!(await ask("Yangi semestr " + dayText(start.input.value) + " dan boshlansinmi? Hamma talaba arxivga o'tadi; oldin zaxira nusxa olinadi.", "Boshlash", true))) return;
      const res = await act(() => api("POST", "/api/semester/new", { start: start.input.value, weeks: weeks.value.trim(), plan_hours: hours.value.trim() || null }));
      if (!res) return;
      sheetBox.close();
      await loadSemester();
      say("Yangi semestr boshlandi" + (res.backup ? ", zaxira nusxa olindi" : "") + ". Talabalarni «Talabalar» sahifasida qo'shing yoki arxivdan qaytaring.", true, true);
      route();
    } },
    h("div", { class: "pair" }, field("Boshlanishi", start), field("Haftalar soni", weeks)),
    field(COURSE.group + " reja soati", hours),
    h("ul", { class: "plain facts" },
      h("li", {}, h("span", { text: "Hamma talaba arxivga o'tadi: o'chirilmaydi, tarixi va qarzlari saqlanadi." })),
      h("li", {}, h("span", { text: "Oldingi darslar va qarzlar «Oldingi semestrlar» ostida ko'rinadi." })),
      h("li", {}, h("span", { text: "Yangi semestrda guruh yoki asosiy fan nomi o'zgarsa, tizim sozlamalarini yangilang." }))),
    h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Boshlash" }))));
}

/* ------------------------------------------------------------ scientific KPI */
function needSync(title, show, ...first) {   // `first`: what the page has without the site
  return show(pageHead(title), ...first, emptyState("sync", "Ma'lumot hali yo'q", "digital.oxu.uz bilan sinxronlang — bu bo'lim ma'lumotlari shu yerda ko'rinadi.", h("a", { class: "button primary", href: "#/sozlamalar", text: "Sozlamalarda sinxronlang" }), "primary"));
}

async function kpiView() {
  const show = painter(kpiView, null);   // paints only while this is still the page
  const [{ data }, { works }, { steps: customSteps }] = await Promise.all([api("GET", "/api/oxu"), api("GET", "/api/kpi-works"), api("GET", "/api/kpi-marks")]);
  const kpi = data && data.kpi;
  if (!kpi) return needSync("Ilmiy KPI", show);
  const o = KpiPlan.overview(kpi);
  const stepsOf = (w) => customSteps[w.band] ?? workSteps(w.band);
  const onSite = (w) => kpi.papers.find((p) => sameWork(p.title, w.title));
  const active = works.filter((w) => !onSite(w));
  const ready = active.filter((w) => { const n = stepsOf(w).length; return n > 0 && w.step >= n; });

  const addWork = () => {
    const title = h("textarea", { name: "title", rows: "3", required: true, maxlength: "400", placeholder: "Ish nomi" });
    const band = h("select", { name: "band" }, o.rows.map((r) => h("option", { value: r.band.name, text: r.title + (r.owner === "dept" ? " (kafedraga)" : "") })));
    openSheet("Yangi ish", h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault();
        if (await act(() => api("POST", "/api/kpi-works", { title: title.value, band: band.value }))) { sheetBox.close(); say("Qo'shildi", true); kpiView(); }
      } },
      field("Ish nomi (saytga shu nom bilan yuklansa, avtomatik bog'lanadi)", title), field("KPI bandi", band),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Qo'shish" }))));
  };
  const editSteps = (w) => {
    const area = h("textarea", { rows: "5", spellcheck: "false" });
    area.value = stepsOf(w).join("\n");
    openSheet("Bosqichlar", h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault();
        const list = area.value.split("\n").map((x) => x.trim()).filter(Boolean);
        if (await act(() => api("PUT", "/api/kpi-steps", { item: w.band, steps: list }))) { sheetBox.close(); say("Saqlandi", true); kpiView(); }
      } },
      h("p", { class: "muted", text: w.band }), field("Har qatorda bitta bosqich, shu banddagi barcha ishlar uchun", area),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Saqlash" }))));
  };
  const setStep = async (w, step) => { if (await act(() => api("PATCH", "/api/kpi-works/" + w.id, { step }))) kpiView(); };
  const workRow = (w) => {
    const list = stepsOf(w), paper = onSite(w), now = paper ? list.length : Math.min(w.step, list.length);
    const status = paper ? paperBadge(paper)
      : list.length && now >= list.length ? badge("Yuklashga tayyor", "neutral") : now > 0 ? badge(list[now - 1]) : h("span", { class: "muted", text: "Boshlanmagan" });
    return h("li", { class: "work" },
      h("div", { class: "work-main" }, h("b", { text: w.title }), h("small", { text: w.band }),
        h("div", { class: "work-steps" },
          h("ol", { class: "track", "aria-label": "Bosqichlar: " + now + " / " + list.length }, list.map((name, n) => {
            const st = n < now ? "done" : n === now ? "current" : "todo";
            return h("li", { class: st },
              h("button", { type: "button", disabled: !!paper, "aria-pressed": String(n < now),
                onclick: () => setStep(w, n + 1 === now ? n : n + 1) },
                h("span", { class: "dot" }, n < now ? icon("check") : null),
                h("span", { class: "step-name", text: name })));
          })),
          paper ? null : h("button", { type: "button", class: "step-edit", text: "Bosqichlar", "aria-label": w.title + ": bosqichlarni tahrirlash", onclick: () => editSteps(w) }))),
      h("div", { class: "work-side" }, status,
        h("button", { type: "button", class: "step-edit", text: "O'chirish", "aria-label": w.title + ": o'chirish", onclick: async () => {
          if (!(await ask("«" + w.title.slice(0, 60) + "» ro'yxatdan o'chirilsinmi? Saytdagi ma'lumotga tegmaydi.", "O'chirish", true))) return;
          if (await act(() => api("DELETE", "/api/kpi-works/" + w.id))) kpiView();
        } })));
  };

  const drafts = (r) => active.filter((w) => w.band === r.band.name).length;
  // figures (web/UI-RULES.md 3, 4): whole numbers whole, one decimal at most, units in the header
  const label = (td, text) => { td.dataset.label = text; return td; };
  const some = (v) => h("span", { class: v ? "strong" : "muted", text: String(v) });
  // one badge per band, the first that applies: what needs the teacher comes before what is fine
  const bandStatus = (r) => {
    const missing = r.min - r.count;
    if (r.rejected) return badge("Rad etilgan: " + r.rejected + " ta", "bad", "alert");
    if (r.cap > 0 && r.score >= r.cap) return badge("Cheklov to'ldi", "ok", "check");
    if (r.review) return h("span", { title: "Yuklangan, ball tasdiqlangandan keyin qo'shiladi" }, badge("Tekshiruvda", "warn"));
    if (missing > 0) return h("span", { title: "Kamida " + r.min + " ta kerak" }, badge("Yana " + missing + " ta kerak", "bad", "alert"));
    if (r.min) return badge("Talab bajarilgan", "ok", "check");
    if (r.score > 0) return badge("Ball olingan", "ok");
    return badge(drafts(r) ? "Jarayonda" : "Ish yo'q");
  };
  const row = (r) => h("tr", { class: r.count || r.review || r.rejected || r.min || drafts(r) ? null : "off" },
    h("td", { class: "strong" }, r.title,
      r.min || drafts(r) || r.misfiled ? h("small", { class: "item-note muted", text: [r.min ? "kamida " + r.min + " ta" : null, r.misfiled ? "saytda xato: kafedraga yozilgan" : null, drafts(r) ? drafts(r) + " ta ish jarayonda" : null].filter(Boolean).join(" · ") }) : null),
    label(h("td", { class: "num", text: h1(r.weight) }), "1 tasi, ball"),
    label(h("td", { class: "num" }, some(r.count)), "Tasdiqlangan, ta"),
    label(h("td", { class: "num" }, some(r.review)), "Tekshiruvda, ta"),
    label(h("td", { class: "num" }, h("b", { text: h1(r.score) }), r.cap !== null ? h("span", { class: "muted", text: " / " + h1(r.cap) }) : null), "Ball"),
    label(h("td", { class: "status-cell" }, bandStatus(r)), "Holat"));
  const busy = (r) => (r.count || r.review || r.rejected || drafts(r) ? 0 : r.min ? 1 : 2);
  const group = (owner, title) => {
    const rows = o.rows.filter((r) => r.owner === owner).sort((x, y) => busy(x) - busy(y));
    return rows.length ? h("tbody", {}, h("tr", { class: "group" }, h("th", { colspan: "6", scope: "colgroup", text: title })), rows.map(row)) : null;
  };
  const bandsCard = h("div", { class: "card flush" }, h("table", { class: "kpi-bands cards-sm" },
    h("caption", { class: "sr-only", text: "Ilmiy KPI bandlari: o'zingizning va kafedraning hisobiga" }),
    h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Band" }),
      [["1 tasi", "ball", "Bitta ish uchun ball; hammualliflar o'rtasida bo'linadi"], ["Tasdiqlangan", "ta", null], ["Tekshiruvda", "ta", "Saytga yuklangan, hali tekshirilmagan: ballga kirmagan"], ["Ball", "cheklov", "Olingan ball va shu banddan olish mumkin bo'lgan eng ko'p ball"]]
        .map(([x, u, title]) => h("th", { scope: "col", class: "num", title }, x, h("span", { class: "unit", text: u }))),
      h("th", { scope: "col", text: "Holat" }))),
    group("self", "O'zimning hisobimga: shaxsiy ballimga qo'shiladi"),
    group("dept", "Kafedra hisobiga: kafedra balliga qo'shiladi, shaxsiy ballimga kirmaydi")));

  const order = { rejected: 0, review: 1, approved: 2 };
  const others = o.papers.filter((p) => !works.some((w) => sameWork(p.title, w.title))).sort((x, y) => order[x.state] - order[y.state]);
  const papersCard = h("section", { class: "card", "aria-labelledby": "papers-h" }, h("h2", { id: "papers-h", text: "Saytdagi ishlar" }),
    o.twice.length ? h("p", { class: "muted small", text: "Bir nom ikki bandga yuklangan: " + o.twice.map((t) => "«" + t + "»").join(", ") + ". Nizomda (11.2) bitta natija bir marta, o'z bandiga yuklanadi; tekshiruvda bittasi rad etilishi mumkin." }) : null,
    others.length ? h("ul", { class: "plain papers" }, others.map((p) => h("li", {}, h("b", { text: p.title }), h("small", { text: p.band + " · " + dayText(p.date) }), paperBadge(p))))
      : h("p", { class: "muted small", text: o.papers.length ? "Saytdagi barcha ishlar «Ishlarim» da bog'langan." : "Saytga hali ish yuklanmagan." }));
  const worksCard = h("section", { class: "card flush", "aria-labelledby": "works-h" }, h("h2", { id: "works-h", class: "card-title", text: "Ishlarim" }),
    works.length ? h("ul", { class: "plain" }, works.map(workRow))
      : h("p", { class: "empty-line", text: "Saytga hali yuklanmagan ishlar shu yerda kuzatiladi. «Yangi ish» bilan maqola, tezis yoki qo'llanma qo'shing." }));

  // the lead: the teacher's own score against the green threshold, then what is in and what still waits
  const gap = o.threshold === null ? 0 : Math.max(0, o.threshold - o.k);
  const hero = h("section", { class: "card kpi-hero", "aria-label": "Shaxsiy ball" },
    h("div", { class: "month-lead-top" },
      h("div", { class: "month-score-wrap" }, h("b", { class: "month-big num", text: h1(o.k) }), h("span", { class: "month-unit", text: o.threshold === null ? "ball" : "/ " + h1(o.threshold) + " ball" })),
      h("div", {}, h("p", { class: "strong", text: o.threshold === null ? "Shaxsiy ball" : gap ? "Yashil zonagacha " + h1(gap) + " ball qoldi" : "Yashil zonadasiz" }),
        h("p", { class: "muted", text: [kpi.category ? kpi.category + " toifa" : null, kpi.rank ? kpi.rank + "-o'rin" + (kpi.of ? ", jami " + kpi.of + " o'qituvchi" : "") : null].filter(Boolean).join(" · ") }))),
    o.threshold ? meter(o.k / o.threshold * 100, gap ? "low" : "ok") : null,
    h("div", { class: "kpi-states" },
      tile("Tasdiqlangan", o.approved + " ta", "ballga kirgan"),
      tile("Tekshiruvda", o.review + " ta", !o.review ? "kutilayotgan ish yo'q" : [o.pending ? "tasdiqlansa +" + h1(o.pending) + " ballgacha" : null, o.unknown ? o.unknown + " tasining balli hali noma'lum" : null].filter(Boolean).join(", ") || "shaxsiy ballga ta'sir qilmaydi"),
      tile("Rad etilgan", o.rejected + " ta", o.rejected ? "izohini saytda ko'ring" : null)));

  show(withAge(data, "kpi", "Saytdagi keyingi o'zgarishlar bu yerda ko'rinmaydi.", pageHead("Ilmiy KPI", "To'plangan ball, tekshiruvdagi ishlar va bandlar", h("button", { type: "button", class: "primary", onclick: addWork }, icon("plus"), "Yangi ish"))),
    hero, bandsCard, papersCard, worksCard, greenCard(kpi));
}

// an uploaded work's one badge: the same word and tone on every list
function paperBadge(p) {
  const st = KpiPlan.paperState(p.status);
  return st === "approved" ? badge("Tasdiqlangan", "ok", "check") : st === "rejected" ? badge("Rad etilgan", "bad", "alert") : badge("Tekshiruvda", "warn");
}

// Ilmiy KPI: the way to the green threshold, mixing bands within their caps. K, the category and the
// place come from the site; the plan is this app's arithmetic on the site's bands.
function greenCard(kpi) {
  const p = KpiPlan.greenPlan(kpi);
  if (!p) return null;
  const fmt = (v) => h1(v);
  const lead = p.left > 0 ? "Nima qilish kerak: yana " + fmt(p.left) + " ball topish" : p.gap > 0 ? "Tekshiruvdagilar tasdiqlansa, yashilga chiqasiz" : "Yashil zonadasiz";
  const pathTitle = { capped: "Cheklovli bandlar bilan", mixed: "Cheklovli bandlar + bitta Scopus maqola", books: "Kitoblar bilan, Scopus siz", scopus: "Bitta Scopus maqola bilan" };
  return h("section", { class: "card green-plan", "aria-labelledby": "green-h" },
    h("h2", { id: "green-h", text: lead }),
    p.pending > 0 && p.left > 0 ? h("p", { class: "muted small", text: "Yashilgacha " + fmt(p.gap) + " ball; tekshiruvdagi ishlar " + fmt(p.pending) + " ballgacha beradi deb hisoblandi (yakka muallif bo'lsangiz)." }) : null,
    p.paths.length ? h("ol", { class: "plain green-paths" }, p.paths.map((x) => h("li", {},
      h("b", { text: pathTitle[x.kind] + ": +" + fmt(x.points) + " ball" }),
      h("ul", { class: "plain" }, x.items.map((i) => h("li", { text: i.units + " ta " + KpiPlan.bandTitle(i.name) + " → +" + fmt(i.points) }))))))
      : null,
    p.left > 0 ? h("p", { class: "small" }, "Cheklovli bandlarda jami " + fmt(p.plainRoom) + " ball bo'sh joy qolgan" +
      (p.money ? "; xo'jalik shartnomasi yana " + fmt(p.money.room) + " ballgacha beradi (1 mln so'm = 1 ball)." : ".")) : null,
    h("p", { class: "muted small" }, "Oraliq kesim yanvar oxirida, yillik kesim iyun oxirida. Yarim yillik chegara yillikning yarmi (~" + fmt(p.half) +
      ", loyiha hujjati bo'yicha). Natija qo'lga kirgach 30 kun ichida yuklang: ",
      h("a", { href: SITE + "/hujjatlarim.asp", target: "_blank", rel: "noopener", text: "Hujjatlarim → Ilmiy-tadqiqot ishlari" }), "."));
}

/* ------------------------------------------------------------ LMS: modules, topics and their videos */
// tones (web/UI-RULES.md 1): approved ok, under review warn, returned or missing bad, not started neutral
const TOPIC_STATE = { approved: ["Tasdiqlangan", "ok", "check"], review: ["Tekshiruvda", "warn", null], draft: ["Qoralama", null, null], returned: ["Qaytarilgan", "bad", "alert"] };
const MODULE_STATE = { faol: "faol", review: "tekshiruvda", draft: "qoralama", del: "o'chirilgan" };   // the module's own state on the site: grey words
const VIDEO_CHOICES = [["yozish", "Yozish kerak"], ["yozildi", "Yozildi"], ["sirtqi", "Sirtqidan"]];

// the choice of a topic's video; `place` keeps the focus on the pressed button when the page is drawn again
function videoChoice(title, choices, now, place, set) {
  return h("div", { class: "seg-row", role: "group", "aria-label": title + ": video" },
    choices.map(([key, text]) => h("button", { type: "button", class: "seg", "data-key": place + "|" + key, "aria-pressed": String(now === key), text,
      onclick: () => now === key ? null : set(key) })));
}

/* the teacher's own topic plans: one per subject and form of study, kept only here, so they need no module on the site */
const PLAN_FORMS = [["kunduzgi", "Kunduzgi"], ["kechki", "Kechki"], ["sirtqi", "Sirtqi"]];
const SIRTQI_CHOICES = [["yozish", "Yozish kerak"], ["yozildi", "Yozildi"], ["bor", "Video bor"]];   // nothing to take it from
const formName = (key) => PLAN_FORMS.find(([k]) => k === key)[1];
const planChoices = (p) => (p.form === "sirtqi" ? SIRTQI_CHOICES : VIDEO_CHOICES);
// the choice of a planned topic's video, for a topic no module on the site has
function planVideo(p, t, place) {
  return videoChoice(t.title, planChoices(p), t.video, place + "|" + t.n, async (key) => {
    if (await act(() => api("PUT", "/api/topic-plans/video", { code: p.code, form: p.form, n: t.n, state: key }))) lmsView();
  });
}
function videoSums(states) {
  return [["yozish", "yozish kerak"], ["yozildi", "yozildi"], ["sirtqi", "sirtqidan"], ["bor", "video bor"]]
    .map(([st, text]) => { const n = states.filter((x) => x === st).length; return n ? n + " " + text : null; }).filter(Boolean).join(" · ");
}
// the form that adds a plan, or edits `p`
function planSheet(plans, p) {
  const name = h("input", { name: "subject", required: true, maxlength: "300", value: p ? p.subject : "", placeholder: "Kiberxavfsizlik asoslari" });
  const code = h("input", { name: "code", required: true, maxlength: "20", value: p ? p.code : "", placeholder: "KA1406", autocapitalize: "characters", readonly: p ? true : null });
  const form = h("select", { name: "form", disabled: p ? true : null }, PLAN_FORMS.map(([key, text]) => h("option", { value: key, text })));
  if (p) form.value = p.form;
  const area = h("textarea", { name: "topics", rows: "12", spellcheck: "false", placeholder: "A1 Kiberxavfsizlikning asosiy tushunchalari\nA2 Axborot xavfsizligini ta'minlash darajalari" });
  area.value = p ? p.topics.map((t) => t.n + " " + t.title).join("\n") : "";
  const save = async (topics, done) => {
    if (await act(() => api("PUT", "/api/topic-plans", { code: code.value, subject: name.value, form: form.value, topics }))) { sheetBox.close(); say(done, true); lmsView(); }
  };
  openSheet(p ? "Mavzular rejasini tahrirlash" : "Mavzular rejasini qo'shish", h("form", { class: "stack", onsubmit: (ev) => {
      ev.preventDefault();
      const topics = Lms.parsePlan(area.value), key = code.value.trim().toUpperCase();
      if (!topics.length) return say("Kamida bitta mavzu yozing", false, false, "topics");
      if (!p && plans.some((x) => x.code === key && x.form === form.value)) return say("Bu fan va ta'lim shakli uchun reja bor: uni tahrirlang", false, false, "code");
      save(topics, "Reja saqlandi");
    } },
    field("Fan nomi", name), field("Fan kodi", code), field("Ta'lim shakli", form),
    field("Har qatorda bitta amaliy mavzu", area),
    h("p", { class: "sub", text: "Nomi o'zgarmagan mavzuning video holati saqlanadi. Yangi mavzu shu fanning sirtqi rejasida bo'lsa, «Sirtqidan» bo'ladi." }),
    h("div", { class: "dialog-actions" },
      p ? h("button", { type: "button", class: "danger", text: "O'chirish", onclick: async () => { if (await ask(p.subject + ", " + formName(p.form).toLowerCase() + ": reja va video holatlari o'chirilsinmi?", "O'chirish", true)) save([], "Reja o'chirildi"); } }) : null,
      h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Saqlash" }))));
  if (!p) name.focus();
}
function planEditButton(plans, p) {
  return h("button", { type: "button", class: "small", "aria-label": "Rejani tahrirlash: " + p.subject + ", " + formName(p.form), text: "Rejani tahrirlash", onclick: () => planSheet(plans, p) });
}
// plans whose module is not on the site yet
function planCard(waiting, plans) {
  const cell = (td, text) => { td.dataset.label = text; return td; };
  const one = (p) => h("details", { class: "fold-line subject-topics topic-plan", "data-key": "plan|" + p.code + "|" + p.form },
    h("summary", {}, h("b", { text: formName(p.form) }), " · " + p.subject + " · " + p.code + " · " + p.topics.length + " ta mavzu", h("span", { class: "muted", text: " · " + videoSums(p.topics.map((t) => t.video)) })),
    h("table", { class: "lms-topics cards-sm" },
      h("caption", { class: "sr-only", text: p.subject + ", " + formName(p.form) + ": mavzular rejasi" }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "№" }), h("th", { scope: "col", text: "Mavzu" }), h("th", { scope: "col", text: "Video" }))),
      h("tbody", {}, p.topics.map((t, i) => h("tr", {},
        h("td", { class: "num muted w-n", text: Lms.plannedName(i, t).n }), h("td", { class: "w-title", text: Lms.plannedName(i, t).title }),
        cell(h("td", { class: "w-video" }, planVideo(p, t, "plan|" + p.code + "|" + p.form)), "Video"))))),
    h("p", {}, planEditButton(plans, p)));
  return h("section", { class: "card flush lms-module", "aria-labelledby": "plan-h" },
    h("header", { class: "lms-head" },
      h("div", {}, h("h3", { id: "plan-h", text: "Moduli hali yo'q rejalar" }),
        h("p", { class: "muted small", text: "Saytda modul ochilgach, reja o'sha modul ichida ko'rinadi." }))),
    waiting.map(one));
}

async function lmsView() {
  const show = painter(lmsView, null);   // paints only while this is still the page
  const [{ data }, { videos }, { plans }] = await Promise.all([api("GET", "/api/oxu"), api("GET", "/api/lms-videos"), api("GET", "/api/topic-plans")]);
  const lms = data && data.lms;
  const addPlan = () => h("button", { type: "button", onclick: () => planSheet(plans, null) }, icon("plus"), "Reja qo'shish");
  const waiting = Lms.plansWithout(lms, plans);
  if (!lms) return needSync("LMS", show, waiting.length ? planCard(waiting, plans) : null, h("p", {}, addPlan()));
  const modules = Lms.liveModules(lms);
  const siteLink = (path, text) => h("a", { href: SITE + path, target: "_blank", rel: "noopener", text });
  const setVideo = async (m, t, st) => { if (await act(() => api("PUT", "/api/lms-videos", { module: m.id, topic: t.n, state: st }))) lmsView(); };

  const colorOf = subjectColors(data);
  const dot = (name) => h("i", { class: "sdot " + colorOf(name), "aria-hidden": "true" });
  const label = (td, text) => { td.dataset.label = text; return td; };
  const of = (a, b, unit) => h("span", { class: "num nowrap" }, a + "/" + b, h("span", { class: "unit", text: " " + unit }));
  // a topic's video: the site's is grey text (the row's one badge is the topic's state); the teacher's own plan is a choice
  const videoCell = (m, t) => {
    const st = Lms.videoState(m, t, videos, plans);
    if (st === "bor") return h("span", { class: "muted nowrap" }, icon("check"), t.ready ? " bor" : " ishlanmoqda");
    return videoChoice(t.title, VIDEO_CHOICES, st, "video|" + m.id + "|" + t.n, (key) => setVideo(m, t, key));
  };
  // a module's one badge, from its topics: returned bad; approved but without every video bad; under review warn;
  // all approved with videos ok; nothing sent yet neutral
  const moduleBadge = (m, s) => {
    const topics = Lms.topicsOf(m);
    if (!topics.length) return badge("Mavzu yo'q", "bad", "alert");
    if (s.returned) return badge(s.returned + " ta qaytarilgan", "bad", "alert");
    const approved = topics.filter((t) => t.state === "approved").length;
    if (approved === topics.length && !s.unmade) return s.count.bor === topics.length ? badge("Tasdiqlangan", "ok", "check") : badge("Video yo'q: " + (topics.length - s.count.bor), "bad", "alert");
    if (topics.some((t) => t.state === "review") || approved) return badge("Tekshiruvda", "warn");
    return badge("Boshlanmagan");
  };
  const n = (v) => Number(v) || 0;
  const moduleCard = (m) => {
    const s = Lms.moduleSummary(m, videos, plans), topics = Lms.topicsOf(m);
    const rows = Lms.moduleRows(m, videos, plans), total = Lms.moduleTotal(m, plans), plan = rows.length ? rows[0].plan : null;
    const approved = topics.filter((t) => t.state === "approved").length;
    // grey facts once: the plan is in the notice when topics are missing, so it is not repeated here
    const facts = [MODULE_STATE[m.state] ? "Modul " + MODULE_STATE[m.state] : m.status || null, m.plan && !s.unmade ? "reja: " + m.plan + " ta mavzu" : null,
      n(m.credits) ? m.credits + " kredit" : null, n(m.hours) ? m.hours + " soat" : null, m.students ? m.students + " talaba" : null].filter(Boolean).join(" · ");
    return h("section", { class: "card flush lms-module", "aria-label": m.title },
      h("header", { class: "lms-head" },
        h("div", {}, h("h3", {}, dot(m.subject), m.title), h("p", { class: "muted small", text: (m.subject || "").replace(/^\s*·\s*/, "") })),
        h("div", { class: "lms-head-side" }, moduleBadge(m, s),
          m.id ? h("span", { class: "lms-links" }, siteLink("/lms/topics/mavzular.asp?modul_id=" + m.id, "Mavzular"), siteLink("/lms/modules/gradebook.asp?modul_id=" + m.id, "Jurnal")) : null)),
      h("div", { class: "lms-sums" },
        h("p", { class: "muted small" }, facts, rows.length ? h("span", { class: "lms-videos", text: "Videolar: " + videoSums(rows.map((r) => r.video)) }) : null),
        total ? h("dl", { class: "lms-counts" },
          h("div", {}, h("dt", { text: "Tasdiqlangan" }), h("dd", {}, of(approved, total, "mavzu"))),
          h("div", {}, h("dt", { text: "Video" }), h("dd", {}, of(s.count.bor, total, "mavzu"))),
          m.topics ? h("div", {}, h("dt", { text: "Ochiq" }), h("dd", {}, of(n(m.open), total, "mavzu"))) : null) : null),
      s.noPlan ? h("p", { class: "notice-line warn" }, icon("alert"), h("span", { text: "Mavzular soni belgilanmagan: kafedra mudiri belgilagach mavzularni tekshiruvga yuborish mumkin." + (m.warning && !/belgilanmagan/.test(m.warning) ? " " + m.warning : "") })) : null,
      s.unmade ? h("p", { class: "notice-line warn" }, icon("alert"), h("span", { text: s.unmade + " ta mavzu hali yaratilmagan (rejada " + m.plan + " ta, yaratilgan " + topics.length + " ta). Ularga ham video kerak bo'ladi." })) : null,
      rows.length ? h("table", { class: "lms-topics cards-sm" },
        h("caption", { class: "sr-only", text: m.title + ": mavzular" }),
        h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "num", text: "№" }), h("th", { scope: "col", text: "Mavzu" }), h("th", { scope: "col", text: "Holat" }),
          h("th", { scope: "col", class: "num" }, "Resurs", h("span", { class: "unit", text: "ta" })), h("th", { scope: "col", text: "Video" }))),
        h("tbody", {}, rows.map((r) => {
          const t = r.topic, [tl, tt, ti] = t ? TOPIC_STATE[t.state] || ["–", null, null] : ["Yaratilmagan", null, null];   // planned, not on the site yet
          return h("tr", {}, h("td", { class: "num muted w-n", text: r.n }), h("td", { class: "w-title", text: r.title }), label(h("td", { class: "w-state" }, badge(tl, tt, ti)), "Holat"),
            label(h("td", { class: "num w-res", text: t ? String(t.resources) : "–" }), "Resurs, ta"),
            label(h("td", { class: "w-video" }, t ? videoCell(m, t) : planVideo(r.plan, r.planned, "video|" + m.id)), "Video"));
        })))
        : h("p", { class: "empty-line", text: "Bu modulda hali mavzu yo'q." }),
      plan ? h("p", { class: "lms-plan" }, h("span", { class: "muted small", text: "Mavzular rejasi: " + plan.code + ", " + formName(plan.form).toLowerCase() + ", " + plan.topics.length + " ta mavzu" }), planEditButton(plans, plan)) : null);
  };

  const withVideo = modules.reduce((sum, m) => sum + Lms.moduleSummary(m, videos, plans).count.bor, 0);
  const allTopics = modules.reduce((sum, m) => sum + Lms.moduleTotal(m, plans), 0);
  const fact = (path, label, value, note, tone) => h("a", { class: "fact" + (tone ? " " + tone : ""), href: path.startsWith("#") ? path : SITE + path, target: path.startsWith("#") ? null : "_blank", rel: path.startsWith("#") ? null : "noopener" },
    h("div", { class: "fact-top" }, h("span", { class: "fact-label", text: label }), icon("forward")),
    h("b", { class: "num", text: value }), note ? h("span", { class: "fact-note", text: note }) : null);
  // the monthly bonus's LMS video item is a semester item: its state once, in grey, under the head
  const bonus = Lms.lmsBonus(lms, today());
  const bonusLine = h("p", { class: "muted small lms-bonus" }, "Ustama, «LMS uchun video kontent»: ",
    bonus.state === "approved" ? "bu semestr uchun yopildi." : bonus.state === "waiting" ? "tasdiqqa yuborilgan, saytda tasdiq kutilmoqda." : bonus.step + "/" + Lms.LMS_STEPS.length + " bosqich bajarilgan, keyingisi: " + Lms.LMS_STEPS[bonus.step].toLowerCase() + ".",
    " ", h("a", { href: "#/ustama", text: "Ustama" }));
  const lmsBand = ((data.extra_load && data.extra_load.bands) || []).find((b) => /LMS|videodars/i.test(b.name));
  const bandNote = lmsBand ? h("p", { class: "notice-line warn" }, icon("alert"), h("span", {},
    "Video darslar qo'shimcha yuklamaga ham kiradi: «" + lmsBand.name + "» — " + lmsBand.limit + ", tasdiqlangan " + lmsBand.approved + ". ",
    h("a", { href: SITE + "/yuklama/mening.asp", target: "_blank", rel: "noopener", text: "Saytda ish qo'shish" }))) : null;
  show(withAge(data, "lms", "Saytdagi keyingi o'zgarishlar bu yerda ko'rinmaydi.", pageHead("LMS", "Modullar, mavzular va video darslar")),
    h("nav", { class: "facts-strip", "aria-label": "Qisqacha" },
      fact("/lms/modules/pending_submissions.asp", "Tekshirilmagan", String(n(lms.pending)), "topshiriq", n(lms.pending) ? "bad" : null),
      fact("/lms/modules/chat_teacher.asp", "Xabarlar", String(n(lms.unread)), "o'qilmagan", n(lms.unread) ? "bad" : null),
      fact("/lms/modules/dashboard.asp", "Yozilish so'rovlari", String(n(lms.requests)), lms.progress ? "o'rtacha o'zlashtirish " + lms.progress : null, n(lms.requests) ? "warn" : null),
      fact("#/lms", "Video darslar", withVideo + "/" + allTopics, "mavzuda video bor", null)),
    bonusLine,
    bandNote,
    h("header", { class: "lms-mine" }, h("h2", { text: "LMS modullarim" }), addPlan()),
    waiting.length && !modules.length ? planCard(waiting, plans) : null,
    modules.length ? [...modules.map(moduleCard), waiting.length ? planCard(waiting, plans) : null] : emptyState("book", "LMS da modul yo'q", "Saytda modul ochilgach, mavzulari va videolari shu yerda kuzatiladi.", siteLink("/lms/modules/modullar.asp", "Saytda ochish")));
}

/* ------------------------------------------------------------ the subjects the teacher teaches («Pedagog fanlari») */
// Apart from the LMS: nothing here counts towards the modules, their videos or the monthly bonus.
async function subjectsView() {
  const show = painter(subjectsView, null);   // paints only while this is still the page
  const { data } = await api("GET", "/api/oxu");
  if (!data) return needSync("O'tiladigan fanlar", show);
  const colorOf = subjectColors(data), n = (v) => Number(v) || 0;
  const dot = (name) => h("i", { class: "sdot " + colorOf(name), "aria-hidden": "true" });
  const label = (td, text) => { td.dataset.label = text; return td; };
  const of = (a, b, unit) => h("span", { class: "num nowrap" }, a + "/" + b, h("span", { class: "unit", text: " " + unit }));
  // a subject's one badge: a missing programme or syllabus is bad; then its topics' resources: all ok, some warn, none neutral
  const subjectBadge = (x) => {
    const miss = [n(x.programme) ? null : "dastur", n(x.syllabus) ? null : "sillabus"].filter(Boolean);
    if (miss.length) return badge(capital(miss.join(", ")) + " yo'q", "bad", "alert");
    const res = n(x.topic_resources), all = n(x.topics);
    return all && res >= all ? badge("Tayyor", "ok", "check") : res ? badge("Jarayonda", "warn") : badge("Boshlanmagan");
  };
  const has = (v) => (n(v) ? "bor" + (n(v) > 1 ? " (" + n(v) + ")" : "") : "yo'q");
  const subjects = Lms.realSubjects(data.subjects);
  show(withAge(data, "subjects", "Saytdagi keyingi o'zgarishlar bu yerda ko'rinmaydi.", pageHead("O'tiladigan fanlar", "Dars beradigan fanlarim: dastur, sillabus va mavzu resurslari")),
    subjects.length ? h("section", { class: "card flush", "aria-labelledby": "subj-h" },
      h("header", { class: "lms-head" },
        h("div", {}, h("h2", { id: "subj-h", text: "Dastur va sillabus" }), h("p", { class: "muted small", text: "Saytdagi «Pedagog fanlari» bo'yicha. LMS va ustama hisobiga kirmaydi." })),
        h("a", { href: SITE + "/uqituvchi_fanlari.asp", target: "_blank", rel: "noopener", text: "Saytda ochish" })),
      h("table", { class: "lms-subjects cards-sm" },
        h("caption", { class: "sr-only", text: "Fanlar: dastur va sillabus" }),
        h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Fan" }), h("th", { scope: "col", class: "num", text: "Resursli mavzular" }), h("th", { scope: "col", text: "Holat" }))),
        h("tbody", {}, subjects.map((x) => h("tr", {},
          h("td", { class: "w-title" }, h("span", { class: "strong" }, dot(x.name), x.name), h("small", { class: "item-note muted", text: "Fan dasturi " + has(x.programme) + " · sillabus " + has(x.syllabus) })),
          label(h("td", { class: "num" }, of(n(x.topic_resources), n(x.topics), "mavzu")), "Resursli mavzular"),
          label(h("td", {}, subjectBadge(x)), "Holat"))))),
      (data.subject_topics || []).map((st) => h("details", { class: "fold-line subject-topics" },
        h("summary", {}, "Bu semestr mavzulari: " + cleanText(st.subject) + " · " + st.plan + " · ", of(st.topics.filter((x) => x.resource).length, st.topics.length, "mavzuda resurs")),
        st.topics.length ? h("ol", { class: "plain topic-list" }, st.topics.map((x) => h("li", {},
          h("span", { class: "muted num", text: x.n }), h("span", {}, x.title, x.type ? h("span", { class: "muted", text: " · " + x.type }) : null), x.resource ? badge("Resurs bor", "ok", "check") : badge("Resurs yo'q", "bad", "alert"))))
          : h("p", { class: "muted small", text: "Bu semestr uchun mavzu kiritilmagan." }))))
      : emptyState("book", "Fan yo'q", "Saytda sizga fan biriktirilgach, shu yerda ko'rinadi.", h("a", { href: SITE + "/uqituvchi_fanlari.asp", target: "_blank", rel: "noopener", text: "Saytda ochish" })));
}

/* ------------------------------------------------------------ documents addressed to the teacher */
const DOC_FRESH_DAYS = 14;
function recentDocuments(data, t) {
  const from = new Date(t + "T00:00:00Z");
  from.setUTCDate(from.getUTCDate() - DOC_FRESH_DAYS);
  const cut = from.toISOString().slice(0, 10);
  return ((data && data.documents) || []).filter((d) => d.date && d.date >= cut && d.date <= t);
}

async function documentsView() {
  const show = painter(documentsView, null);   // paints only while this is still the page
  const { data } = await api("GET", "/api/oxu");
  if (!data || !data.documents) return needSync("Hujjatlar", show);
  const docs = [...data.documents].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const fresh = new Set(recentDocuments(data, today()).map((d) => d.id));
  show(withAge(data, "documents", "Saytga keyin qo'shilgan hujjatlar bu yerda ko'rinmaydi.", pageHead("Hujjatlar", "Sayt sizga yo'naltirgan buyruq va ogohlantirishlar")),
    docs.length ? h("section", { class: "card flush" }, h("table", {},
      h("caption", { class: "sr-only", text: "Menga tegishli hujjatlar" }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Sana" }), h("th", { scope: "col", text: "Turi" }), h("th", { scope: "col", text: "Hujjat" }), h("th", { scope: "col", text: "Izoh" }))),
      h("tbody", {}, docs.map((d) => h("tr", {},
        h("td", { class: "num", text: d.date ? shortDate(d.date) : "–" }),
        h("td", {}, /ogohlantirish/i.test(d.type) ? badge(d.type, "bad", "alert") : badge(d.type), fresh.has(d.id) ? badge("Yangi", "warn") : null),
        h("td", {}, d.id ? h("a", { href: SITE + "/hujjat.asp?id=" + encodeURIComponent(d.id), target: "_blank", rel: "noopener", text: d.name }) : d.name),
        h("td", { class: "muted", text: d.note || "" }))))))
      : emptyState("book", "Hujjat yo'q", "Sayt sizga hujjat yo'naltirganda shu yerda ko'rinadi."));
}

/* ------------------------------------------------------------ monthly KPI */
// the site's status is "Taxminiy Oy davom etmoqda -- ...": a short label, then an explanation
function monthState(m) { const [label, ...rest] = (m.status || "").split(/\s+/); return { label: label || "–", note: rest.join(" ").replace(/\s*--\s*/g, ": ") }; }

const kf = { month: "" };

async function monthsView() {
  const show = painter(monthsView, null);   // paints only while this is still the page
  const [{ data }, { marks: ownMarks, progress, steps: customSteps }, debts] = await Promise.all([api("GET", "/api/oxu"), api("GET", "/api/kpi-marks"), api("GET", "/api/retakes"),
    semesterNow.loaded ? null : loadSemester()]);
  const periods = (data && data.periods) || [], months = (data && data.months) || [];
  if (!periods.length && !months.length) return needSync("Ustama", show);

  const thisMonth = today().slice(0, 7);
  const keys = [...new Set([thisMonth, ...periods.map((p) => periodKey(p.label)).filter(Boolean)])].sort().reverse();
  const month = keys.includes(kf.month) ? kf.month : thisMonth;
  const marks = siteMarks(data, ownMarks, progress, month);   // the open lesson, the article and the LMS tick themselves from the site
  const sitePeriod = periods.find((p) => periodKey(p.label) === month);
  // a month the site has not opened yet is tracked on the latest list of items
  const template = sitePeriod || periods[periods.length - 1];
  const items = template ? template.items : [];
  const onSite = !!sitePeriod;
  const ticked = new Set(marks.filter((m) => m.period === month).map((m) => m.item));

  const earning = items.filter((i) => Number(i.max) > 0), penalties = items.filter((i) => Number(i.max) <= 0);
  const others = earning.filter((i) => GRADED_BY_OTHERS.test(i.title));
  const mineItems = earning.filter((i) => !others.includes(i));
  const graded = (i) => onSite && i.graded > 0;
  const approved = onSite ? items.reduce((n, i) => n + (Number(i.value) || 0), 0) : 0;
  const waiting = mineItems.filter((i) => ticked.has(i.title) && !graded(i));
  const pending = waiting.reduce((n, i) => n + Number(i.max), 0);
  const fined = onSite ? penalties.reduce((n, i) => n + (Number(i.value) || 0), 0) : 0;

  const rows = new Map(progress.filter((p) => p.period === month).map((p) => [p.item, p]));
  const reached = new Map([...rows].map(([item, p]) => [item, p.step]));
  // the mentor lessons can always be held, and the LMS item is the site's: neither is put aside
  const skippable = (i) => itemKind(i.title) !== "mentor" && itemKind(i.title) !== "lms";
  const skipped = (i) => !graded(i) && skippable(i) && reached.get(i.title) === SKIPPED;
  const doable = mineItems.filter((i) => !skipped(i));
  const doneCount = doable.filter((i) => graded(i) || ticked.has(i.title)).length;
  const title = (i, cls) => {
    if (!i.criteria.length) return h("span", { class: cls || null, text: i.title });
    const chev = icon("down");
    chev.classList.add("item-chev");
    return h("details", { class: "item" }, h("summary", { class: cls || null }, h("span", { text: i.title }), chev), h("ul", {}, i.criteria.map((c) => h("li", { text: c }))));
  };

  const stepsOf = (i) => stepsFor(i.title, customSteps);
  const kind = (i) => itemKind(i.title);
  const isNow = month === thisMonth;
  // what the site settles: the LMS item this semester, the article of this month or the last
  const lmsNow = isNow ? Lms.lmsBonus(data && data.lms, today()) : null;
  const cover = Ustama.articleCover(data && data.kpi && data.kpi.papers, month);
  const mentor = (i) => Ustama.mentorState(reached.get(i.title) ?? 0);
  // the teacher's own ticks as bits, each stage on its own: the saved ones, or for an item ticked without
  // stages, all of them
  const allBits = (i) => (1 << stepsOf(i).length) - 1;
  const ownBits = (i) => rows.has(i.title) ? Ustama.stageBits(rows.get(i.title), stepsOf(i).length) : ticked.has(i.title) ? allBits(i) : 0;
  // the stages the site shows done, per stage; null when the site says nothing about the item
  const siteSteps = (i) => {
    if (skipped(i) || graded(i)) return null;
    if (kind(i) === "lms") return lmsNow ? { auto: stepsOf(i).map((_, n) => n < lmsNow.step) } : null;
    if (kind(i) === "article" && cover) return { auto: stepsOf(i).map(() => true) };
    return openLessonAuto(data, i.title, stepsOf(i), 0, month);
  };
  // which stages are done, each on its own: the teacher's ticks and what the site shows
  const doneOf = (i) => {
    const list = stepsOf(i);
    if (graded(i)) return list.map(() => true);
    if (skipped(i)) return list.map(() => false);
    if (kind(i) === "lms") return lmsNow ? list.map((_, n) => n < lmsNow.step) : list.map(() => ticked.has(i.title));
    const bits = ownBits(i), auto = siteSteps(i);
    return list.map((_, n) => !!(bits & (1 << n)) || !!(auto && auto.auto[n]));
  };
  const stepNow = (i) => kind(i) === "mentor" && !graded(i) ? (skipped(i) ? 0 : mentor(i).count) : doneOf(i).filter(Boolean).length;
  // the mentor lessons: each group is ticked on its own; both held ticks the item
  const saveMentor = async (i, n) => {
    const step = Ustama.mentorToggle(reached.get(i.title) ?? 0, n);
    if (await act(async () => { await api("PUT", "/api/kpi-progress", { period: month, item: i.title, step, done: step === 3 }); return true; })) monthsView();
  };
  // a stage is ticked or taken back on its own, the others stay as they are. Every stage done (the teacher's
  // and the site's together) is the same as ticking the item, and taking one back unticks it
  const saveStage = async (i, n) => {
    const bits = Ustama.stageToggle(ownBits(i), n), auto = siteSteps(i);
    const all = stepsOf(i).every((_, k) => !!(bits & (1 << k)) || !!(auto && auto.auto[k]));
    const ok = await act(async () => {
      await api("PUT", "/api/kpi-progress", { period: month, item: i.title, stages: bits, done: all });   // one request: the stages and the tick
      return true;
    });
    if (ok) monthsView();
  };
  const editSteps = (i) => {
    const area = h("textarea", { rows: "5", spellcheck: "false", placeholder: "Yozildi\nTopshirildi\nTizimga yuklandi" });
    area.value = stepsOf(i).join("\n");
    openSheet("Bosqichlar", h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault();
        const list = area.value.split("\n").map((x) => x.trim()).filter(Boolean);
        if (await act(() => api("PUT", "/api/kpi-steps", { item: i.title, steps: list }))) { sheetBox.close(); say("Saqlandi", true); monthsView(); }
      } },
      h("p", { class: "muted", text: i.title }), field("Har qatorda bitta bosqich, barcha oylar uchun", area),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", text: "Yopish", onclick: () => sheetBox.close() }), h("button", { type: "submit", class: "primary", text: "Saqlash" }))));
  };
  // the stages as a track: done ones green with a check, the first one not done ringed, the rest quiet.
  // Each is ticked and taken back on its own: they are done in any order.
  const stepper = (i) => {
    const list = stepsOf(i), now = stepNow(i), auto = siteSteps(i), done = doneOf(i), first = done.indexOf(false);
    if (!list.length) return null;
    if (kind(i) === "mentor") {
      const { held } = graded(i) ? { held: list.map(() => true) } : mentor(i);
      return h("ol", { class: "track", "aria-label": "Guruhlar: " + held.filter(Boolean).length + " / " + list.length }, list.map((name, n) =>
        h("li", { class: held[n] ? "done" : "todo" },
          h("button", { type: "button", disabled: graded(i), "aria-pressed": String(held[n]), title: held[n] ? "Bekor qilish: " + MENTOR_GROUPS[n] : "O'tildi deb belgilash: " + MENTOR_GROUPS[n],
            onclick: () => saveMentor(i, n) }, h("span", { class: "dot" }, held[n] ? icon("check") : null), h("span", { class: "step-name", text: name })))));
    }
    const siteOnly = kind(i) === "lms" && isNow;   // the LMS item is read from the site, not ticked here
    return h("ol", { class: "track" + (skipped(i) ? " off" : ""), "aria-label": "Bosqichlar: " + now + " / " + list.length }, list.map((name, n) => {
      const state = done[n] ? "done" : n === first ? "current" : "todo";
      const fromSite = siteOnly || !!(auto && auto.auto[n]);   // the site shows it: a click would not undo it
      return h("li", { class: state },
        h("button", { type: "button", disabled: graded(i) || skipped(i) || fromSite, "aria-pressed": String(done[n]),
          title: fromSite ? (kind(i) === "lms" ? "digital.oxu.uz LMS dan" : kind(i) === "article" ? "digital.oxu.uz da yuklangan maqoladan" : "digital.oxu.uz ochiq darslar ro'yxatidan") : done[n] ? "Bekor qilish: «" + name + "»" : "Bajarildi deb belgilash: «" + name + "»",
          onclick: () => saveStage(i, n) }, h("span", { class: "dot" }, done[n] ? icon("check") : null), h("span", { class: "step-name", text: name })));
    }));
  };
  const skip = async (i, on) => {
    const prev = rows.get(i.title), prevDone = ticked.has(i.title);
    const ok = await act(async () => {
      await api("PUT", "/api/kpi-progress", { period: month, item: i.title, step: on ? SKIPPED : 0, ...(on ? { done: false } : {}) });
      return true;
    });
    if (!ok) return;
    monthsView();
    if (on) {
      sayUndo("«Bajarib bo'lmaydi» deb belgilandi.", async () => {
        await api("PUT", "/api/kpi-progress", prev && prev.stages != null ? { period: month, item: i.title, stages: prev.stages, done: prevDone }
          : { period: month, item: i.title, step: prev ? prev.step : 0, done: prevDone });
        monthsView();
        return true;
      });
    } else {
      say("Band qaytarildi", true);
    }
  };
  // one badge per item (web/UI-RULES.md 1): done is ok, under way warn, not started neutral; an item still open
  // with three days or less to the 20th (or past it), as on Bugun, is bad. What else is known goes to the grey lines under the name.
  const dueSoon = () => isNow && left && left.days <= 3;
  const isDone = (i) => ticked.has(i.title) || (kind(i) === "lms" && !!lmsNow && lmsNow.state === "approved")
    || (kind(i) === "article" && !!cover) || (kind(i) === "mentor" && mentor(i).count === MENTOR_GROUPS.length);
  const isStarted = (i) => kind(i) === "mentor" ? mentor(i).count > 0 : (kind(i) === "lms" && !!lmsNow && lmsNow.state === "waiting") || stepNow(i) > 0;
  const statusOf = (i) => {
    if (graded(i)) return badge("Tasdiqlandi", "ok", "check");
    if (skipped(i)) return badge("Bajarib bo'lmaydi");
    if (isDone(i)) return badge("Bajarildi", "ok", "check");
    const word = isStarted(i) ? "Jarayonda" : "Boshlanmagan";
    if (dueSoon()) return badge(left.days < 0 ? "Muddati o'tdi" : word, "bad", "alert");
    return isStarted(i) ? badge(word, "warn") : badge(word);
  };
  const checkBox = (i) => {
    if (graded(i) || stepsOf(i).length) return null;
    const box = h("input", { class: "check", type: "checkbox", "aria-label": i.title + ": bajardim", checked: ticked.has(i.title), disabled: skipped(i) });
    box.addEventListener("change", async () => {
      if (await act(() => api("PUT", "/api/kpi-marks", { period: month, item: i.title, done: box.checked }))) monthsView(); else box.checked = !box.checked;
    });
    return h("label", { class: "check-hit" }, box);   // a 44px place to tap round the 24px box
  };
  const actions = (i) => {
    if (graded(i)) return null;
    const list = stepsOf(i);   // the next stage is ticked on the track itself: no second button for it
    return h("div", { class: "row-actions" },
      h("div", { class: "row-more" },
        skipped(i) ? h("button", { type: "button", class: "step-edit show", text: "Qaytarish", onclick: () => skip(i, false) })
          : skippable(i) && !(kind(i) === "article" && cover) ? h("button", { type: "button", class: "step-edit", text: "Bajarib bo'lmaydi", title: "Bu oy bajarilmaydi: ochiq bandlar va eslatmalardan chiqadi", onclick: () => skip(i, true) }) : null,
        skipped(i) || kind(i) ? null : h("button", { type: "button", class: "step-edit", text: list.length ? "Bosqichlar" : "+ Bosqichlar", "aria-label": i.title + ": bosqichlarni tahrirlash", onclick: () => editSteps(i) })));
  };

  // what the owner said the item takes, under its name; the NB item points at the course's debts, where the retakes are
  const note = (i) => {
    const text = itemNote(i.title);
    if (!text) return null;
    return h("small", { class: "muted item-note" }, text, isNbItem(i.title) ? [" ", h("a", { href: "#/guruh/qarzlar", text: "Qarzlar ro'yxati" })] : null);
  };
  // the open lesson's stage this month, for the item that uses its video
  const openItem = mineItems.find((x) => kind(x) === "open");
  const videoStage = openItem ? stepsOf(openItem).indexOf("Videoga olindi") + 1 : 0;
  // one more line from what the app knows: the debts behind NB, the article that counts, the open lesson's video
  const detail = (i) => {
    if (graded(i) || skipped(i)) return null;
    const line = (text) => h("small", { class: "item-note muted" }, text);
    const waits = ticked.has(i.title) && onSite ? line("Saytda tasdiq kutilmoqda.") : null;
    switch (kind(i)) {
      case "nb": {
        const d = thisSemester(debts);
        return [line("Manba: " + COURSE.group + " qarzlari: " + d.missed + " ta NB, " + d.retaken + " tasi qayta topshirilgan, " + d.owed + " tasi qolgan."), waits];
      }
      case "article":
        // one uploaded article counts for its month and the next
        return cover ? line(capital(MONTHS[Number(cover.from.slice(5)) - 1]) + " maqolasi (" + shortDate(cover.date) + ")" + (cover.from === month ? ", " + MONTHS[Number(cover.next.slice(5)) - 1] + "ga ham hisoblanadi." : ": " + MONTHS[Number(month.slice(5)) - 1] + "ga ham hisoblanadi. Keyingisi " + MONTHS[Number(cover.next.slice(5)) - 1] + "da kerak."))
          : line("Bu oy uchun tizimga yuklangan mahalliy OAK maqola yo'q.");
      case "foreign":
        if (!openItem || !videoStage) return waits;
        return [doneOf(openItem)[videoStage - 1] ? line("Bu oyning ochiq darsi videoga olingan.") : line("Avval bu oyning ochiq darsi o'tilib, videoga olinishi kerak."), waits];
      case "lms":
        // a semester item: once approved it is closed until the semester ends
        if (!isNow) return line("Holati faqat joriy oy uchun saytdan o'qiladi.");
        return lmsNow && lmsNow.state === "approved" ? line("Bu semestr uchun yopildi: resurslar saytda tasdiqlangan.")
          : lmsNow && lmsNow.state === "waiting" ? line("Tasdiqqa yuborilgan, saytda tasdiq kutilmoqda.") : null;
    }
    return waits;
  };
  // a share of the month's bonus, in percent: tabular, right-aligned, signed when it is earned or lost
  const pctText = (v) => (v > 0 ? "+" : "") + h1(v) + "%";
  const shareCell = (i, cls) => label(h("td", { class: "num" }, graded(i) ? [h("b", { text: pctText(Number(i.value) || 0) }), h("span", { class: "muted", text: " / " + h1(Number(i.max) || 0) })]
    : h("span", { class: "muted", text: skipped(i) ? "–" : h1(Number(i.max) || 0) })), "Ulush, %");
  const label = (td, text) => { td.dataset.label = text; return td; };
  const earnRow = (i) => h("tr", { class: skipped(i) ? "off" : null },
    h("td", { class: "item-cell" }, h("div", { class: "item-head" }, checkBox(i), title(i, "strong")), note(i), detail(i), stepper(i)),
    label(h("td", { class: "status-cell" }, statusOf(i), actions(i)), "Holat"),
    shareCell(i));

  const otherRow = (i) => h("tr", {},
    h("td", { class: "item-cell" }, title(i, "strong")),
    label(h("td", { class: "status-cell" }, graded(i) ? badge("Tasdiqlandi", "ok", "check") : badge("Kutilmoqda")), "Holat"),
    shareCell(i));

  const hits = penalties.filter((i) => onSite && Number(i.value) < 0), clean = penalties.filter((i) => !hits.includes(i));
  const fines = h("section", { class: "card", "aria-labelledby": "fines-h" },
    h("div", { class: "rail-head" }, h("h2", { id: "fines-h", text: "Jarimalar" }), h("b", { class: "num " + (fined < 0 ? "minus" : "muted"), text: pctText(fined) })),
    hits.length ? h("ul", { class: "plain fines" }, hits.map((i) => h("li", {}, title(i), h("b", { class: "minus num", text: pctText(Number(i.value) || 0) })))) : null,
    h("details", { class: "fold-line" }, h("summary", { text: onSite ? clean.length + " ta bandda jarima yo'q" : "Sayt hali baholamagan, " + clean.length + " ta band" }),
      h("ul", { class: "plain fines" }, clean.map((i) => h("li", {}, title(i, "muted"), h("span", { class: "muted nowrap num", text: "gacha " + pctText(Number(i.min) || 0) }))))));
  // the site lists the months newest first without a year: count back from this one
  const monthYears = (() => {
    let y = Number(today().slice(0, 4)), prev = null;
    const idx = (m) => MONTHS.indexOf(m.month.split(/\s+/)[0].toLowerCase());
    const first = months.length ? idx(months[0]) : -1;
    if (first > Number(today().slice(5, 7)) - 1) y--;   // the newest row is a month of last year
    return months.map((m) => { const i = idx(m); if (prev !== null && i > prev) y--; prev = i; return y; });
  })();
  const spansYears = new Set(monthYears).size > 1;
  const history = months.length ? h("section", { class: "card", "aria-labelledby": "hist-h" }, h("h2", { id: "hist-h", text: "Oylar tarixi" }),
    h("ul", { class: "plain history" }, months.map((m, n) => h("li", {},
      h("span", { class: "strong", text: m.month + (spansYears ? " " + monthYears[n] : "") }), meter(Math.min(100, parseFloat(m.percent) || 0), "neutral"), h("b", { class: "num", text: m.percent }),
      h("small", { class: "muted", text: monthState(m).label }))))) : null;

  const fill = h("i"), soft = h("i", { class: "soft" });
  fill.style.setProperty("--v", Math.max(0, Math.min(100, approved)));
  soft.style.setProperty("--v", Math.max(0, Math.min(100 - Math.max(0, approved), pending)));
  const sel = h("select", { "aria-label": "Oy", onchange: (e) => { kf.month = e.target.value; monthsView(); } },
    keys.map((k) => h("option", { value: k, selected: k === month, text: periodTitle(k) })));
  const head = withAge(data, "periods", "Saytdagi keyingi o'zgarishlar bu yerda ko'rinmaydi.", pageHead("Ustama", "Oylik ustama foizi va uning bandlari", sel));
  if (!items.length) return show(head, h("p", { class: "sub" }, "Bandlarni ko'rish uchun ", h("a", { href: "#/sozlamalar", text: "Sozlamalarda qayta sinxronlang" }), "."), history);

  const left = month === thisMonth ? ustamaOpen(data, marks, month, progress) : null;
  // the lead: the share once, what is still open, and the deadline (the 20th) once
  const openLine = left && left.count ? left.count + " ta band ochiq · yana " + hrs(left.points) + "% gacha"
    : doable.length && doneCount === doable.length ? "Mening hamma bandlarim bajarilgan" : doable.length - doneCount + " ta band ochiq";
  const dueLine = left ? (() => {
    const when = left.days < 0 ? "muddati o'tdi" : left.days === 0 ? "bugun" : left.days === 1 ? "ertaga" : left.days + " kun qoldi";
    const tone = !left.count ? "neutral" : left.days <= 3 ? "bad" : "neutral";
    return h("p", { class: "due-line " + tone, role: tone === "bad" ? "alert" : null }, tone === "bad" ? icon("alert") : null, h("span", { class: "num", text: dueDate() + " · " + when }));
  })() : null;
  const shownScore = onSite ? approved : pending;
  const recentMonths = months.slice(0, 6).reverse();
  const monthCols = recentMonths.length >= 3 ? miniColumns(recentMonths.map((m, idx) => {
    const val = Math.min(100, parseFloat(m.percent) || 0);
    return { label: m.month.slice(0, 3), value: hrs(val) + "%", pct: val, tone: val >= 50 ? "ok" : "neutral", active: idx === recentMonths.length - 1, title: m.month + ": " + m.percent };
  })) : null;
  // the month's sums under the items, when there is more than the lead's one figure: tabular, right-aligned,
  // signed, in percent. The lead's figure is not repeated alone.
  const sumRow = (text, v, tone) => h("tr", { class: "sum-row" }, h("th", { scope: "row", colspan: "2", text }),
    label(h("td", { class: "num" }, h("span", { class: "delta " + tone, text: pctText(v) })), "%"));
  const sums = onSite && (fined || pending) ? h("tfoot", {},
    sumRow("Tasdiqlangan", approved, approved > 0 ? "ok" : "neutral"),
    fined ? sumRow("shundan jarimalar", fined, "bad") : null,
    pending ? sumRow("Saytda kutilmoqda", pending, "neutral") : null,
    pending ? sumRow("Jami", approved + pending, "neutral") : null) : null;
  show(head,
    h("section", { class: "card ustama-hero" + (monthCols ? " has-hist" : ""), "aria-label": "Oy natijasi" },
      h("div", { class: "ustama-lead" },
        h("div", { class: "ustama-figure" },
          h("b", { class: "month-big num", text: hrs(shownScore) + "%" }),
          h("span", { class: "muted", text: onSite ? "tasdiqlangan" : "kutilmoqda" })),
        h("div", { class: "ustama-copy" },
          h("p", { class: "strong", text: openLine }),
          dueLine,
          h("p", { class: "ustama-meta num", text: doneCount + " / " + doable.length + " band bajarilgan" }),
          h("span", { class: "bars tall", "aria-hidden": "true" }, fill, soft))),
      monthCols ? h("div", { class: "ustama-hist" }, h("span", { class: "fact-label", text: "So'nggi oylar dinamikasi" }), monthCols) : null),
    h("div", { class: "card flush" }, h("table", { class: "kpi-items cards-sm" },
      h("caption", { class: "sr-only", text: "Oylik ustama bandlari" }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Ustama bandi" }), h("th", { scope: "col", text: "Holat" }), h("th", { scope: "col", class: "num" }, "Ulush", h("span", { class: "unit", text: "%" })))),
      h("tbody", {}, h("tr", { class: "group" }, h("th", { colspan: "3", scope: "colgroup", text: "Men bajaradigan bandlar" })), mineItems.map(earnRow)),
      others.length ? h("tbody", {}, h("tr", { class: "group" }, h("th", { colspan: "3", scope: "colgroup", text: "Oy oxirida tasdiqlanadi" })), others.map(otherRow)) : null,
      sums)),
    h("details", { class: "fold-line", "data-key": "months-more" }, h("summary", { text: "Jarimalar va oylar tarixi" }),
      h("div", { class: "month-more" }, fines, history)));
}

/* ------------------------------------------------------------ notifications */
const NOTE_ICONS = { lesson_added: "plus", lesson_removed: "x", attendance_missing: "alert", kpi_approved: "check", kpi_rejected: "alert", kpi_up: "up", kpi_down: "down" };
const canNotify = "Notification" in window;
function lastShown(set) {
  try { if (set !== undefined) localStorage.setItem("lastNote", String(set)); return Number(localStorage.getItem("lastNote")) || 0; } catch (err) { return 0; }
}
// the badge, and a Chrome notification for each notice not shown yet
async function refreshNotes() {
  let res;
  try { res = await api("GET", "/api/notifications"); } catch (err) { return; }
  const badge = document.getElementById("note-badge");
  badge.textContent = String(res.unread); badge.hidden = !res.unread;
  syncSubnavBadge("notes", res.unread);
  const tbDot = document.getElementById("topbar-note-dot");
  if (tbDot) { tbDot.textContent = res.unread ? String(res.unread) : ""; tbDot.hidden = !res.unread; }
  const newest = res.items.length ? res.items[0].id : 0, seen = lastShown();
  if (canNotify && Notification.permission === "granted" && seen) {
    res.items.filter((n) => n.id > seen && !n.read_at).reverse().forEach((n) => {
      const pop = new Notification(n.title, { body: n.body, tag: "note-" + n.id });
      pop.onclick = () => { window.focus(); if (n.link) location.hash = n.link; pop.close(); };
    });
  }
  if (newest > seen || !seen) lastShown(newest);
}
// every minute in view; every five minutes in a background tab (a sync, which makes the notices, runs
// every 30), so the Chrome pop-ups still come; at once when the tab comes back
const NOTES_HIDDEN_MS = 5 * 60000;
let notesAt = 0;
function pollNotes() {
  if (document.hidden && Date.now() - notesAt < NOTES_HIDDEN_MS) return;
  notesAt = Date.now();
  refreshNotes();
}
setInterval(pollNotes, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { notesAt = Date.now(); refreshNotes(); } });

// a Chrome reminder 15 minutes before a lesson, while the page is open; each lesson is announced once
const REMIND_MIN = 15;
let reminderCtx = null;
async function lessonReminder() {
  if (!canNotify || Notification.permission !== "granted") return;
  const t = today(), now = nowTime(), mins = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
  try {
    if (!semesterNow.loaded) await loadSemester();
    if (!reminderCtx || reminderCtx.day !== t) {
      const [{ data }, { sessions }, { items }] = await Promise.all([api("GET", "/api/oxu"), api("GET", "/api/sessions"), api("GET", "/api/cancelled")]);
      reminderCtx = { day: t, ctx: lessonContext(sessions, data, new Set(items.map((c) => cancelKey(c.date, c.para, c.subject)))) };
    }
  } catch (err) { return; }
  let done = "";
  try { done = localStorage.getItem("reminded") || ""; } catch (err) { /* reminders may repeat after a reload */ }
  const day = entriesFor([t], reminderCtx.ctx), clashAt = clashMap(day);
  for (const e of day) {
    const times = PARA_TIMES[e.para], key = t + "|" + e.para;
    if (!times || done.split(",").includes(key)) continue;
    const left = mins(times[0]) - mins(now);
    if (left < 0 || left > REMIND_MIN) continue;
    const site = e.kind === "site", clash = clashAt.get(Timetable.clashKey(e));
    // a clash is one reminder that names every lesson on the para, not one of them at random
    const pop = clash
      ? new Notification("To'qnashuv: " + e.para + "-para " + left + " daqiqadan keyin", { body: clashNames(clash).join("\n"), tag: "lesson-" + key, requireInteraction: true })
      : new Notification((site ? e.lesson.subject : COURSE.subject) + ", " + left + " daqiqadan keyin", {
        body: [e.para + "-para, " + times[0], site ? e.lesson.group : COURSE.group, site ? fmtRoom(e.lesson.room) : COURSE.room].filter(Boolean).join(" · "), tag: "lesson-" + key });
    pop.onclick = () => { window.focus(); location.hash = "#/"; pop.close(); };
    done = [...done.split(",").filter((k) => k.startsWith(t)), key].join(",");
    try { localStorage.setItem("reminded", done); } catch (err) { /* see above */ }
  }
}
setInterval(lessonReminder, 60000);
lessonReminder();

async function notesView() {
  const show = painter(notesView, null);   // paints only while this is still the page
  const { items, unread } = await api("GET", "/api/notifications");
  const permission = canNotify ? Notification.permission : "unsupported";
  const enable = h("button", { type: "button", class: "primary", text: "Chrome bildirishnomalarini yoqish", onclick: async () => {
      const r = await Notification.requestPermission();
      if (r === "granted") { lastShown(items.length ? items[0].id : 0); new Notification("Bildirishnomalar yoqildi", { body: "Yangi xabarlar shu yerda ham chiqadi." }); say("Yoqildi", true); } else say("Chrome ruxsat bermadi. Sayt sozlamalaridan yoqing.");
      notesView();
    } });
  const notice = permission === "granted" ? h("p", { class: "sub", text: "Chrome bildirishnomalari yoqilgan. Ular sahifa ochiq turganda keladi." })
    : permission === "denied" ? h("p", { class: "sub", text: "Chrome bildirishnomalari bloklangan. Manzil satridagi belgi orqali ruxsat bering." })
    : permission === "default" ? h("section", { class: "card note-cta" }, h("div", {}, h("h2", { text: "Chrome orqali ham olish" }), h("p", { class: "sub", text: "Yangi yoki olib tashlangan darslar, olinmagan davomatlar va dars boshlanishiga 15 daqiqa qolgani haqida xabar keladi, sahifa ochiq turganda." })), enable) : null;
  const when = (ts) => { const iso = new Date(ts * 1000).toLocaleDateString("en-CA", { timeZone: TZ }); return capital(relDay(iso) || dayText(iso)) + ", " + timeText(ts); };
  show(pageHead("Bildirishnomalar", unread ? unread + " ta yangi" : "Hammasi o'qilgan"), notice,
    items.length ? h("ul", { class: "plain note-list" }, items.map((n) => {
      const lines = noteLessons(n);
      return h("li", { class: "card note" + (n.read_at ? "" : " unread") },
        h("a", { href: n.link || "#/", "aria-label": n.title },
          h("span", { class: "note-icon " + n.kind }, icon(NOTE_ICONS[n.kind] || "alert")),
          h("div", { class: "note-main" },
            h("div", { class: "note-head" }, h("b", { text: n.title }), h("small", { class: "muted nowrap", text: when(n.created_at) })),
            lines.list.length ? h("ul", { class: "plain note-lessons" }, lines.list.map((l) => h("li", {},
              h("span", { class: "nl-when" }, h("b", { text: shortDate(l.iso) }), h("small", { text: capital(weekday(l.iso)) })),
              h("span", { class: "nl-para" }, l.para + "-para", PARA_TIMES[l.para] ? h("small", { text: PARA_TIMES[l.para][0] }) : null),
              h("span", { class: "nl-what" }, h("b", { text: cleanText(l.subject) }), l.group ? h("small", { text: l.group }) : null))),
              lines.more ? h("li", { class: "nl-more muted", text: "va yana " + lines.more + " ta" }) : null)
              : n.body ? h("p", { class: "muted", text: n.body }) : null)));
    }))
      : emptyState("bell", "Hozircha xabar yo'q", "Keyingi sinxronlashda jadval yoki davomat o'zgarishi bo'lsa, shu yerda chiqadi.", null, "primary"));
  if (unread) {
    await act(() => api("POST", "/api/notifications/read"));
    document.getElementById("note-badge").hidden = true;
    const tbDot = document.getElementById("topbar-note-dot");
    if (tbDot) tbDot.hidden = true;
    syncSubnavBadge("notes", 0);
  }
}

/* ------------------------------------------------------------ home */
const DAY_SHORT = ["Yak", "Du", "Se", "Chor", "Pay", "Ju", "Sha"];
// Everything about today: read once, used by Bugun, Kutayotgan and the list pane.
async function loadDay() {
  const [{ data }, { sessions }, { hours: coursePlan }, { items: cancelledList }, status, notes, debts, { works }, { steps: customSteps, marks: ownMarks, progress }, semester, { students }, { videos: lmsVideos }, { plans: ownPlans }, { plans: topicPlans }] = await Promise.all([
    api("GET", "/api/oxu"), api("GET", "/api/sessions"), api("GET", "/api/course-plan"), api("GET", "/api/cancelled"), api("GET", "/api/oxu/status"),
    api("GET", "/api/notifications"), api("GET", "/api/retakes"), api("GET", "/api/kpi-works"), api("GET", "/api/kpi-marks"), api("GET", "/api/semester"), api("GET", "/api/students"), api("GET", "/api/lms-videos"), api("GET", "/api/load-plans"), api("GET", "/api/topic-plans"), loadPlans()]);
  const t = today(), now = nowTime();
  const marks = siteMarks(data, ownMarks, progress, t.slice(0, 7));   // the open lesson, the article and the LMS tick themselves from the site
  planCache.sessions = sessions;
  const cancelled = new Set(cancelledList.map((c) => cancelKey(c.date, c.para, c.subject)));
  const ctx = lessonContext(sessions, data, cancelled);
  const colorOf = subjectColors(data);
  const entries = entriesFor([t], ctx).sort((a, b) => a.para - b.para);
  const tomorrow = shiftDay(t, 1);

  const clashAt = clashMap(entries);
  // clashes from now on, two weeks ahead: each one needs the timetable fixed before the day comes
  const clashesAhead = Timetable.clashes(entriesFor([...Array(14).keys()].map((i) => shiftDay(t, i)), ctx).filter((e) => !paraOver(e, t, now)));
  const upcoming = nextEntry(ctx, t, now);
  const P = data && data.load ? loadPace(data, sessions, coursePlan, cancelled, semester, ownPlans) : null;
  const sci = KpiPlan.overview(data && data.kpi);
  const bonusNow = ustamaFigure(data, marks, t.slice(0, 7));

  const start = (data && data.load && data.load.start) || "";
  const siteGaps = (ctx.unsavedList || []).filter((l) => l.date >= start && lessonOver(l) && !cancelled.has(cancelKey(l.date, l.para, l.subject)));
  const gaps = siteGaps.length;
  const gapList = courseGaps(ctx, t, now), todo = gapList.length;
  const unknownSite = ctx.siteLessons.filter((l) => l.date >= start && !cancelled.has(cancelKey(l.date, l.para, l.subject)) && Timetable.siteStatus(l, ctx, t, now) === "unknown").length;
  // preparation: today's lessons still to come and tomorrow's
  const unplanned = entriesFor([t, tomorrow], ctx).filter((e) => !paraOver(e, t, now) && planStage(planOf(e)) === "none").sort((a, b) => a.date.localeCompare(b.date) || a.para - b.para);
  const todayUnplanned = unplanned.filter((e) => e.date === t), tomorrowUnplanned = unplanned.filter((e) => e.date === tomorrow);
  const notReady = entries.filter((e) => !paraOver(e, t, now) && planStage(planOf(e)) === "planned").length;
  const paras = (list) => list.map((e) => e.para).join(", ") + "-para";
  const ready = works.filter((w) => { const n = (customSteps[w.band] ?? workSteps(w.band)).length; return n && w.step >= n; }).length;
  const syncText = { expired: "Sessiya tugadi, qayta ulanish kerak", wrong_account: "Saytda boshqa hisob ochiq", none: "Avtomatik sinxronlash o'chiq", error: "Sinxronlash xato berdi, Sozlamalarni tekshiring" }[status.state];
  const bonus = ustamaOpen(data, marks, t.slice(0, 7), progress);
  // a student who has missed a quarter of the course's lessons is close to losing the subject
  const atRisk = students.filter((x) => x.active && x.lessons >= 4 && x.missed / x.lessons >= .25).length;
  const behind = P && P.all.diff !== null && P.all.diff <= -PARA_SLACK ? -P.all.diff : 0;
  const bonusClosing = bonus.count && bonus.days >= 0 && bonus.days <= 3;
  // [link, icon, text, tone]; the alert ones lead. The tone is how the item looks (web/UI-RULES.md 2): money lost
  // and attendance not taken are "bad", the rest of the urgent ones "warn", news "neutral"
  const tasks = [
    // money is lost when the month closes with open items: that outranks everything else
    bonusClosing ? ["#/ustama", "alert", "Ustama muddati " + dueWhen(bonus.days) + " (" + dueDate() + "): " + bonus.count + " ta band ochiq", "bad"] : null,
    // a sync that was never set up is a choice, not an emergency: it waits under "Keyinroq"
    syncText && status.state !== "none" ? ["#/sozlamalar", "alert", syncText, "warn"] : null,
    // a clash that repeats every week is one item: the weekday and para, then its dates
    ...[...Map.groupBy(clashesAhead, (c) => weekday(c.date) + "|" + c.para).values()].map((list) => ["#/jadval", "alert",
      "To'qnashuv: " + (list.length > 1 ? "har " + weekday(list[0].date) : capital(relDay(list[0].date) || weekday(list[0].date))) + ", " + list[0].para + "-para", "warn"]),
    // both kinds of missing attendance are one item: the course's own lessons, then the site's
    (todo || gaps) ? ["#/jadval", "alert", "Davomat olinmagan: " + (todo + gaps) + " ta dars" + (todo && gaps ? " (" + COURSE.group + ": " + todo + ", saytda: " + gaps + ")" : todo ? " (" + COURSE.group + ")" : " (saytda)"), "bad"] : null,
    todayUnplanned.length ? ["#/reja", "alert", "Bugun " + paras(todayUnplanned) + ": reja yo'q", "warn"] : null,
    notes.unread ? ["#/bildirishnomalar", "alert", notes.unread + " ta yangi bildirishnoma", "neutral"] : null,
    bonus.count && bonus.days > 3 && bonus.days <= 7 ? ["#/ustama", "alert", "Ustama: " + bonus.count + " ta band ochiq, " + dueDate() + "gacha " + bonus.days + " kun", "warn"] : null,
    notReady ? ["#/reja", "clock", "Bugun " + notReady + " ta darsga hali tayyor emassiz"] : null,
    tomorrowUnplanned.length ? ["#/reja", "clock", "Ertangi " + paras(tomorrowUnplanned) + ": reja yo'q"] : null,
    behind ? ["#/yuklama", "clock", "Yuklama rejadan " + P.est + h1(behind) + " soat orqada"] : null,
    bonus.count && bonus.days > 7 ? ["#/ustama", "clock", "Ustama: " + bonus.count + " ta band ochiq, " + dueDate() + "gacha " + bonus.days + " kun"] : null,
    bonus.count && bonus.days < 0 ? ["#/ustama", "clock", "Ustama: " + dueDate() + " muddati o'tdi, " + bonus.count + " ta band ochiq qoldi"] : null,
    thisSemester(debts).owed ? ["#/qarzlar", "clock", thisSemester(debts).owed + " ta qarz topshirilmagan"] : null,
    atRisk ? ["#/talabalar", "clock", atRisk + " ta talaba darslarning 25% dan ko'pini qoldirgan"] : null,
    syncText && status.state === "none" ? ["#/sozlamalar", "clock", "Sinxronlash sozlanmagan: sayt ma'lumotlari yangilanmaydi"] : null,
    ready ? ["#/ilmiy-kpi", "check", ready + " ta ish saytga yuklashga tayyor"] : null,
    // the year's personal work plan has no near deadline, so it waits under "Keyinroq"; the site makes it, so the link goes there
    data && data.plan && !data.plan.exists ? [SITE + "/shaxsiy_ish_reja/reja.asp", "clock", "Shaxsiy ish rejasi yaratilmagan" + (data.plan.year ? " (" + data.plan.year + " o'quv yili)" : "")] : null,
    // only this month's latest held open lesson needs its report (bayonnoma), for this month's bonus; older ones are left alone
    ...(() => {
      const due = reportDue(data && data.open_lessons, t, openLessonOver(t, now));
      return due ? [[SITE + "/ochiq_dars_elon.asp", "alert", "Ochiq dars bayonnomasi yozilmagan: " + dayText(due.date) + ", " + cleanText(due.group || due.subject || ""), "warn"]] : [];
    })(),
    // a document the site addressed to the teacher in the last two weeks: a warning is urgent
    ...recentDocuments(data, t).map((d) => [SITE + "/hujjat.asp?id=" + encodeURIComponent(d.id), /ogohlantirish/i.test(d.type) ? "alert" : "clock",
      "Yangi hujjat: " + d.type + " — " + d.name + " (" + dayText(d.date) + ")"]),
    ...Lms.lmsTasks(data && data.lms, lmsVideos, topicPlans),
    ...Lms.subjectTasks(data && data.subjects),
  ].filter(Boolean);
  // the urgent list shows its "bad" items first; which items are urgent is unchanged
  const rank = { bad: 0, warn: 1, neutral: 2 };
  const urgent = tasks.filter((x) => x[1] === "alert").map((x, i) => [x, i]).sort((a, b) => (rank[taskTone(a[0])] - rank[taskTone(b[0])]) || a[1] - b[1]).map(([x]) => x);
  const later = tasks.filter((x) => x[1] !== "alert");
  return { t, now, tomorrow, data, sessions, coursePlan, cancelled, status, semester, students, ctx, colorOf, entries, upcoming,
    gapList, siteGaps, tasks, urgent, later, P, behind, bonus, bonusNow, bonusClosing, sci, ready };
}
// one read serves the page and the list beside it; any change drops it
let dayMemo = null;
function dayModel() {
  if (!dayMemo || Date.now() - dayMemo.at > 2000) {
    const p = loadDay();
    dayMemo = { at: Date.now(), p };
    p.catch(() => { dayMemo = null; });
  }
  return dayMemo.p;
}
// a task's look: its own tone, else an urgent one is a warning, a done one good, the rest neutral
const taskTone = (x) => x[3] || (x[1] === "alert" ? "warn" : x[1] === "check" ? "ok" : "neutral");
const taskList = (list) => h("ul", { class: "plain tasks" }, list.map((x) => { const [href, ic, text] = x, tone = taskTone(x); return h("li", { class: "is-" + tone + (ic === "alert" ? " urgent" : "") },
  h("a", { href, target: href.startsWith("http") ? "_blank" : null, rel: href.startsWith("http") ? "noopener" : null },
    h("span", { class: "task-ico tone-" + (tone === "neutral" ? "muted" : tone) }, icon(ic === "alert" && tone === "neutral" ? "bell" : ic)),
    h("span", { class: "task-text", text }),
    h("span", { class: "task-go", "aria-hidden": "true" }, icon("forward")))); }));

// one lesson of the day in the schedule list
function planStep(m, e, n, live) {
  const site = e.kind === "site", times = PARA_TIMES[e.para], over = paraOver(e, m.t, m.now), s = e.session;
  const siteState = site ? Timetable.siteStatus(e.lesson, m.ctx, m.t, m.now) : null;
  const taken = site ? siteState === "taken" : !!(s && s.finished_at);
  const missed = !taken && over && (!site || siteState === "missing");
  const unknown = site && siteState === "unknown";
  const running = !!times && times[0] <= m.now && m.now <= times[1] && e.date === m.t;
  const name = cleanText(site ? e.lesson.subject : COURSE.subject);
  const meta = cleanText([site ? e.lesson.group : COURSE.group, site ? fmtType(e.lesson.type) : COURSE.type, site ? fmtRoom(e.lesson.room) : COURSE.room].filter(Boolean).join(" · "));
  const independent = site && siteState === "independent";
  const statusTag = independent ? badge("Mustaqil ta'lim", "neutral") : taken ? state(s ? "Olingan · " + s.came + "/" + s.total : "Olingan", "st-done", "ok")
    : s ? state("Tugatilmagan", "st-active", "warn")
    : missed ? state("Olinmagan", "st-missed", "bad")
    : unknown ? state("Noma'lum", "st-unknown", "unknown")
    : running ? state("Hozir o'tilmoqda", "st-active", "active")
    : planStateIfAny(planOf(e));
  const kind = "small";
  let action = null;
  if (!site && s && !s.finished_at) action = h("a", { class: "button " + kind, href: "#/dars/" + s.id, text: "Davomatni tugatish" });
  else if (!site && s) action = h("a", { class: "button small", href: "#/dars/" + s.id, text: "Ochish" });
  else if (!site && (running || over)) action = h("button", { type: "button", class: kind, "data-start": "1", text: "Davomatni boshlash", onclick: () => startCourse(e) });
  else if (independent) action = null;   // nothing to take or prepare in it
  else if (site && e.lesson.url && !taken) action = h("a", { class: "button " + kind, href: SITE + e.lesson.url, target: "_blank", rel: "noopener", text: "Saytda ochish" });
  else if (!over) action = h("button", { type: "button", class: kind, text: planOf(e) ? "Rejani ochish" : "Reja tuzish", onclick: () => openPlan(e, homeView) });
  if (live) action = null;   // the lesson in the dark deck above has its button there: one action, one place (web/UI-RULES.md 7)
  const color = m.colorOf ? m.colorOf(name) : "c1";
  return h("li", { class: "step " + color + (live ? " live" : "") + (taken ? " done" : "") + (missed ? " missed" : "") },
    h("div", { class: "step-time-col" }, h("b", { class: "step-time num", text: times ? times[0] : "–" }), h("small", { class: "step-para", text: e.para + "-para" })),
    h("span", { class: "step-dot", "aria-hidden": "true" }),
    h("div", { class: "step-body" },
      h("div", { class: "step-head" }, h("h3", { text: name }), statusTag),
      h("p", { class: "step-meta", text: meta })),
    h("div", { class: "step-act" }, action));
}

function focusDeck(m, day, dayDate, open) {
  if (!day.length) return null;
  if (!open) {
    return h("section", { class: "card focus-deck is-done", "aria-label": "Kun holati" },
      h("div", { class: "focus-top" },
        h("span", { class: "spot-badge is-done" }, icon("check"), dayDate === m.t ? "Bugun yakunlandi" : capital(relDay(dayDate) || longDay(dayDate))),
        h("span", { class: "focus-when num", text: day.length + " / " + day.length + " dars davomati olingan" })),
      h("div", { class: "focus-main" },
        h("div", { class: "focus-copy" },
          h("h2", { class: "focus-title", text: "Barcha darslar o'tildi va davomati olindi" }),
          h("p", { class: "focus-meta", text: "Qoldirilgan darslar yoki haftalik rejalarni ko'rib chiqishingiz mumkin." })),
        h("div", { class: "focus-cta" },
          h("a", { class: "button primary", href: "#/jadval", text: "Jadvalni ochish" }),
          h("a", { class: "button quiet", href: "#/reja", text: "Dars rejasi" }))));
  }
  const site = open.kind === "site", times = PARA_TIMES[open.para], over = paraOver(open, m.t, m.now), s = open.session;
  const siteState = site ? Timetable.siteStatus(open.lesson, m.ctx, m.t, m.now) : null;
  const taken = site ? siteState === "taken" : !!(s && s.finished_at);
  const missed = !taken && over && (!site || siteState === "missing");
  const running = !!times && times[0] <= m.now && m.now <= times[1] && open.date === m.t;
  const mins = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
  const runningPct = running && times ? Math.max(4, Math.min(100, Math.round(100 * (mins(m.now) - mins(times[0])) / Math.max(1, mins(times[1]) - mins(times[0]))))) : null;
  const name = cleanText(site ? open.lesson.subject : COURSE.subject);
  const group = cleanText(site ? open.lesson.group : COURSE.group);
  const type = cleanText(site ? fmtType(open.lesson.type) : COURSE.type);
  const room = cleanText(site ? fmtRoom(open.lesson.room) : COURSE.room);
  const plan = planOf(open);
  const dayTag = open.date === m.t ? "Bugun" : capital(relDay(open.date) || longDay(open.date));
  const statusChip = running ? h("span", { class: "spot-badge is-next" }, icon("clock"), "Hozir o'tilmoqda")
    : s && !s.finished_at ? h("span", { class: "spot-badge is-warn" }, icon("alert"), "Davomat tugatilmagan")
    : missed ? h("span", { class: "spot-badge is-bad" }, icon("alert"), "Davomat olinmagan")
    : h("span", { class: "spot-badge is-next" }, icon("clock"), "Keyingi dars");
  let primary = null, secondary = null;
  if (!site && s && !s.finished_at) {
    primary = h("a", { class: "button primary", href: "#/dars/" + s.id, text: "Davomatni tugatish" });
  } else if (!site && (running || over || open.date === m.t)) {
    primary = h("button", { type: "button", class: "primary", text: "Davomatni boshlash", onclick: () => startCourse(open) });
    if (!over) secondary = h("button", { type: "button", class: "quiet", text: plan ? "Rejani ochish" : "Reja tuzish", onclick: () => openPlan(open, homeView) });
  } else if (site && open.lesson.url && !taken) {
    primary = h("a", { class: "button primary", href: SITE + open.lesson.url, target: "_blank", rel: "noopener", text: "Saytda ochish" });
    if (!over) secondary = h("button", { type: "button", class: "quiet", text: plan ? "Rejani ochish" : "Reja tuzish", onclick: () => openPlan(open, homeView) });
  } else if (!over) {
    primary = h("button", { type: "button", class: "primary", text: plan ? "Rejani ochish" : "Reja tuzish", onclick: () => openPlan(open, homeView) });
  }
  return h("section", { class: "card focus-deck" + (running ? " is-live" : ""), "aria-label": "Asosiy dars" },
    h("div", { class: "focus-top" },
      statusChip,
      h("span", { class: "focus-when num", text: [dayTag, open.para + "-para", times ? times.join("–") : null].filter(Boolean).join(" · ") }),
      room ? h("span", { class: "focus-room" }, icon("pin"), room) : null),
    h("div", { class: "focus-main" },
      h("div", { class: "focus-copy" },
        h("h2", { class: "focus-title", text: name }),
        h("p", { class: "focus-meta", text: [group, type, plan && plan.topic ? "Mavzu: " + cleanText(plan.topic) : null].filter(Boolean).join(" · ") })),
      h("div", { class: "focus-cta" }, primary, secondary)),
    runningPct !== null ? h("div", { class: "focus-progress" },
      meter(runningPct, "ink"),
      h("span", { class: "focus-pct num", text: runningPct + "% o'tdi" })) : null);
}

async function homeView() {
  const show = painter(homeView, null);   // paints only while this is still the page
  const m = await dayModel();
  const { t, now, data, sessions, status, semester, ctx, entries, urgent, later, P, behind, bonus, bonusNow, bonusClosing, sci, ready } = m;
  const taken = (e) => (e.kind === "site" ? Timetable.siteStatus(e.lesson, ctx, t, now) === "taken" : !!(e.session && e.session.finished_at));

  // today's lessons; on a free day, the next teaching day's, so the page still says what comes
  let day = entries, dayDate = t;
  for (let i = 1; !day.length && i <= 7; i++) { dayDate = shiftDay(t, i); day = entriesFor([dayDate], ctx).sort((a, b) => a.para - b.para); }
  // the live step: the first lesson still waiting for something (attendance now, or the next one);
  // an independent-study para has no attendance, so it is never it and is not counted
  const counted = Timetable.attendanceEntries(day), countedToday = Timetable.attendanceEntries(entries);
  const open = counted.find((e) => !taken(e) && !(e.kind === "site" && Timetable.siteStatus(e.lesson, ctx, t, now) === "unknown"));
  const doneCount = countedToday.filter(taken).length;
  const deck = focusDeck(m, counted, dayDate, open);
  const planSheet = h("section", { class: "card flush", "aria-labelledby": "plan-h" },
    h("div", { class: "card-head" }, h("h2", { id: "plan-h", text: dayDate === t ? "Bugungi darslar" : capital(relDay(dayDate) || longDay(dayDate)) + " darslari" }),
      h("span", { class: "muted", text: !day.length ? "" : dayDate === t ? doneCount + " / " + countedToday.length + " davomat olingan" : "Bugun dars yo'q" })),
    day.length ? h("ol", { class: "plain steps" }, day.map((e, i) => planStep(m, e, i + 1, e === open)))
      : h("p", { class: "empty-line", text: "Yaqin kunlarda dars yo'q. Jadval yangilansa, shu yerda chiqadi." }));

  const queue = h("section", { class: "card flush", "aria-labelledby": "todo-h" },
    h("div", { class: "card-head" }, h("h2", { id: "todo-h", text: "Navbat" }),
      urgent.length ? badge(urgent.length + " shoshilinch", urgent.some((x) => taskTone(x) === "bad") ? "bad" : "warn") : later.length ? h("span", { class: "muted small", text: later.length + " ta reja" }) : null),
    h("div", { class: "card-body" }, !urgent.length && !later.length ? h("p", { class: "all-clear" }, icon("check"), "Hammasi joyida")
      : taskFilter(urgent, later, 6)));

  // ---- this week as six status day tiles + weekly hours meter
  const monday = shiftDay(t, -((dowOf(t) + 6) % 7));
  const week = [0, 1, 2, 3, 4, 5].map((i) => shiftDay(monday, i)), weekEntries = Timetable.attendanceEntries(entriesFor(week, ctx));
  const weekHeld = weekEntries.filter((e) => paraOver(e, t, now)).length * HOURS_PER_PARA, weekAll = weekEntries.length * HOURS_PER_PARA;
  // of the hours held, those whose attendance is taken: the day marks below say the same per day
  const weekTaken = weekEntries.filter((e) => paraOver(e, t, now) && taken(e)).length * HOURS_PER_PARA;
  const attTone = !weekHeld ? "neutral" : weekTaken >= weekHeld ? "ok" : "bad";
  const dayTile = (d) => {
    const list = weekEntries.filter((e) => e.date === d), past = list.filter((e) => paraOver(e, t, now));
    const all = list.length && list.every(taken), gap = past.some((e) => !taken(e) && !(e.kind === "site" && Timetable.siteStatus(e.lesson, ctx, t, now) === "unknown"));
    const st = !list.length ? "free" : all ? "done" : gap ? "missed" : "todo";
    const word = !list.length ? "dars yo'q" : all ? "davomat olingan" : gap ? "davomat olinmagan" : "kutilmoqda";
    return h("li", { class: "wday is-" + st + (d === t ? " is-today" : ""), title: capital(weekday(d)) + ": " + word },
      h("span", { class: "wday-name", "aria-hidden": "true", text: DAY_SHORT[dowOf(d)] }),
      h("span", { class: "wday-mark", "aria-hidden": "true" }, st === "done" ? icon("check") : st === "missed" ? icon("alert") : st === "todo" ? icon("clock") : h("i")),
      h("span", { class: "wday-cnt num", "aria-hidden": "true", text: list.length ? String(list.length) : "–" }),
      h("span", { class: "sr-only", text: weekday(d) + ": " + word }));
  };
  const weekSheet = h("section", { class: "card flush", "aria-labelledby": "week-h" },
    h("div", { class: "card-head" }, h("h2", { id: "week-h", text: "Bu hafta" }), h("a", { href: "#/jadval", text: "Jadval" })),
    h("div", { class: "card-body week-body" },
      h("div", { class: "week-top" },
        h("p", {}, h("b", { class: "figure num", text: String(weekHeld) }), h("span", { class: "muted", text: " / " + weekAll + " soat o'tildi" })),
        weekHeld ? h("span", { class: "week-att num " + attTone, title: "O'tilgan soatlardan davomati olingani" }, "davomat: " + weekTaken + "/" + weekHeld) : null),
      meter(weekHeld ? 100 * weekTaken / weekHeld : 0, METER_TONE[attTone] || "neutral"),
      h("ul", { class: "plain week-days" }, week.map(dayTile))));

  // ---- 4 KPI cards with inline progress indicators
  const fin = sessions.filter((x) => x.finished_at && x.total > 0);
  const attRate = fin.length ? 100 * fin.reduce((n, x) => n + x.came / x.total, 0) / fin.length : null;
  const fact = (href, label, value, note, tone, pctVal) => h("a", { class: "fact" + (tone ? " " + tone : ""), href },
    h("div", { class: "fact-top" }, h("span", { class: "fact-label", text: label }), icon("forward")),
    h("b", { class: "num", text: value }),
    pctVal !== undefined && pctVal !== null ? meter(pctVal, METER_TONE[tone || "neutral"] || "neutral") : null,
    note ? h("span", { class: "fact-note", text: note }) : null);
  const facts = h("nav", { class: "facts-strip", "aria-label": "Qisqacha" },
    fact("#/yuklama", "Yuklama", P ? pct1(P.all.pct) : "–", behind ? P.est + h1(behind) + " soat orqada" : P && P.all.expected !== null ? "rejada" : "sinxronlanmagan", P && P.all.diff !== null ? paceTone(P.all.diff) : null, P ? P.all.pct : null),
    fact("#/guruh", "Davomat", attRate !== null ? pct1(attRate) : "–", fin.length ? COURSE.group + " · " + fin.length + " ta dars" : "hali olinmagan", null, attRate),
    fact("#/ustama", "Ustama", bonusNow.known ? hrs(bonusNow.value) + "%" : "–", bonus.count ? bonus.count + " ta band ochiq" : "barchasi yakunlangan", bonusClosing ? "bad" : null, bonusNow.known ? bonusNow.value : null),
    fact("#/ilmiy-kpi", "Ilmiy KPI", sci ? h1(sci.k) : "–", ready ? ready + " ta ish tayyor" : sci && sci.review ? sci.review + " ta ish tekshiruvda" : "saytdagi joriy ball"));

  const S = Pace.semester(semester.start, semester.weeks, t);
  const head = pageHead("Bugun", [capital(longDay(t)), S.weeks && S.week ? S.week + "/" + S.weeks + "-hafta" : null, S.week ? S.left + " ish kuni qoldi" : "semestr boshlanmagan"].filter(Boolean).join(" · "));
  const suppressAge = status.state === "expired" || status.state === "wrong_account";
  show(suppressAge ? head : withAge(data, "unsaved", "Shundan keyin o'tgan darslar holati noma'lum.", head),
    h("div", { class: "lead" }, h("div", { class: "home-main" }, deck, planSheet), h("div", { class: "home-side" }, queue, weekSheet)),
    facts);
}

// pills over a task list: Hammasi / Shoshilinch / Keyinroq. Only what is shown changes; the lists are the same
function taskFilter(urgent, later, cap) {
  const all = [...urgent, ...later];
  const box = h("div", {});
  const tabs = [["all", "Hammasi", all], ["urgent", "Shoshilinch", urgent], ["later", "Keyinroq", later]].filter(([k, , l]) => k === "all" || l.length);
  let pick = "all";
  const row = h("div", { class: "seg-row task-filter", role: "group", "aria-label": "Saralash" });
  const paint = () => {
    const list = tabs.find(([k]) => k === pick)[2];
    row.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === pick)));
    box.replaceChildren(taskList(cap ? list.slice(0, cap) : list),
      cap && list.length > cap ? h("a", { class: "list-more", href: "#/kutayotgan", text: "Hammasini ko'rish (" + list.length + ")" }) : "");
  };
  for (const [k, text, l] of tabs)
    row.append(h("button", { type: "button", class: "seg", "data-k": k, onclick: () => { pick = k; paint(); } }, text, h("span", { class: "seg-n num", text: String(l.length) })));
  paint();
  return tabs.length > 2 ? [row, box] : [box];
}

/* ------------------------------------------------------------ Kutayotgan: everything that waits, on one page */
async function inboxView() {
  const show = painter(inboxView, null);
  const { data, status, urgent, later } = await dayModel();
  const head = pageHead("Kutayotgan", urgent.length ? urgent.length + " ta shoshilinch" + (later.length ? " · " + later.length + " ta keyinroq" : "") : "Shoshilinch ish yo'q");
  const suppressAge = status.state === "expired" || status.state === "wrong_account";
  show(suppressAge ? head : withAge(data, "unsaved", "Shundan keyin o'tgan darslar holati noma'lum.", head),
    !urgent.length && !later.length ? h("section", { class: "card" }, h("p", { class: "all-clear" }, icon("check"), "Hammasi joyida"))
      : h("div", { class: "inbox" }, h("section", { class: "card flush", "aria-labelledby": "inbox-h" },
        h("div", { class: "card-head" }, h("h2", { id: "inbox-h", text: "Ro'yxat" }),
          urgent.length ? badge(urgent.length + " shoshilinch", urgent.some((x) => taskTone(x) === "bad") ? "bad" : "warn") : null),
        h("div", { class: "card-body" }, taskFilter(urgent, later, 0)))));
}

/* ------------------------------------------------------------ theme */
function paintTheme() {
  const now = themeChoice();
  const isDark = document.documentElement.dataset.theme === "dark";
  document.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === now)));
  const lbl = document.getElementById("theme-toggle-label");
  if (lbl) lbl.textContent = isDark ? "Kunduzgi rejim" : "Tungi rejim";
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    const t = isDark ? "Kunduzgi rejimga o'tish" : "Tungi rejimga o'tish";
    btn.setAttribute("aria-label", t);
    btn.setAttribute("title", t);
  }
  const ic = document.getElementById("theme-toggle-icon");
  if (ic) {
    ic.innerHTML = ICONS[isDark ? "sun" : "moon"];   // a constant, never data
  }
}
document.querySelectorAll("[data-theme-set]").forEach((b) => b.addEventListener("click", () => { setTheme(b.dataset.themeSet); paintTheme(); }));
document.getElementById("theme-toggle")?.addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  paintTheme();
});
paintTheme();
// installable on a phone: the service worker keeps only the static files (see sw.js)
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* the app works without it */ });

/* ------------------------------------------------------------ search and keyboard */
const palette = document.getElementById("palette"), paletteInput = document.getElementById("palette-input"), paletteList = document.getElementById("palette-list");
const PALETTE_PAGES = [["#/", "Bugun"], ["#/jadval", "Jadval · setka"], ["#/reja", "Jadval · ro'yxat va reja"], ["#/yuklama", "Yuklama"], ["#/ustama", "Ustama"], ["#/ilmiy-kpi", "Ilmiy KPI"], ["#/lms", "LMS · modullarim va videolar"], ["#/fanlar", "O'tiladigan fanlar"], ["#/hujjatlar", "Menga tegishli hujjatlar"], ["#/guruh", COURSE.group + " · darslar"], ["#/guruh/talabalar", COURSE.group + " · talabalar"], ["#/guruh/qarzlar", COURSE.group + " · qarzlar"], ["#/guruh/mavzular", COURSE.group + " · mavzular"], ["#/sozlamalar", "Sozlamalar"], ["#/bildirishnomalar", "Bildirishnomalar"]];
let paletteItems = [], paletteAt = 0;
function renderPalette() {
  const q = paletteInput.value.trim().toLowerCase();
  const shown = paletteItems.filter((x) => !q || x.text.toLowerCase().includes(q)).slice(0, 8);
  paletteAt = Math.min(paletteAt, Math.max(0, shown.length - 1));
  paletteList.replaceChildren(...(shown.length ? shown.map((x, i) => h("li", { role: "presentation" },
    h("a", { id: "pal-opt-" + i, role: "option", "aria-selected": String(i === paletteAt), href: x.href || "#", class: i === paletteAt ? "on" : null, onclick: (e) => { palette.close("picked"); if (x.run) { e.preventDefault(); x.run(); } } },
      h("span", { text: x.text }), h("small", { class: "muted", text: x.kind }))))
    : [h("li", { class: "palette-none", role: "presentation", text: "Hech narsa topilmadi" })]));
  paletteInput.setAttribute("aria-activedescendant", shown.length ? "pal-opt-" + paletteAt : "");
  return shown;
}
let paletteOpener = null;
async function openPalette() {
  if (palette.open) return;
  paletteOpener = document.activeElement;
  palette.returnValue = "";
  paletteItems = PALETTE_PAGES.map(([href, text]) => ({ href, text, kind: "Sahifa" }));
  paletteInput.value = ""; paletteAt = 0; renderPalette(); palette.showModal();
  try { const { students } = await api("GET", "/api/students"); paletteItems.push(...students.map((s) => ({ href: "#/talaba/" + s.id, text: s.name, kind: "Talaba" }))); renderPalette(); } catch (err) { /* pages still work */ }
  paletteActions().then((list) => { paletteItems.unshift(...list); renderPalette(); }, () => { /* pages and students still work */ });
}
palette?.addEventListener("close", () => {
  const opener = paletteOpener;
  paletteOpener = null;
  if (palette.returnValue !== "picked" && opener?.isConnected && !document.querySelector("dialog[open]")) opener.focus({ preventScroll: true });
});
// the two things done most often, without leaving the keyboard: take attendance of the lesson that is
// on (or next today), and read the site now
const THEME_ACTIONS = [["light", "Mavzu: yorug'"], ["dark", "Mavzu: qorong'i"], ["auto", "Mavzu: tizimga qarab"]].map(([v, text]) => ({ text, kind: "Amal", run: () => { setTheme(v); paintTheme(); } }));
async function paletteActions() {
  const out = [...THEME_ACTIONS, { text: "Chiqish", kind: "Amal", run: () => { location.href = "/logout"; } }, { text: "Hozir sinxronlash", kind: "Amal", run: async () => {
    say("Sinxronlanmoqda…", true, true);
    const res = await act(() => api("POST", "/api/oxu/sync", {}));
    if (res) { say(res.warnings.length ? "Qisman yangilandi. " + res.warnings.join("; ") : "Ma'lumotlar yangilandi", !res.warnings.length); route(); refreshBadge(); }
  } }];
  const [{ sessions }, { data }, { items }] = await Promise.all([api("GET", "/api/sessions"), api("GET", "/api/oxu"), api("GET", "/api/cancelled"), loadPlans()]);
  const t = today(), ctx = lessonContext(sessions, data, new Set(items.map((c) => cancelKey(c.date, c.para, c.subject))));
  const next = nextEntry(ctx, t, nowTime());
  if (next && next.kind === "course" && next.date === t) {
    const label = next.para + "-para";
    out.unshift(next.session
      ? { text: "Davomatni davom ettirish · " + label, kind: "Amal", run: () => { location.hash = "#/dars/" + next.session.id; } }
      : { text: "Davomatni boshlash · " + label, kind: "Amal", run: () => startCourse(next) });
  }
  return out;
}
paletteInput.addEventListener("input", () => { paletteAt = 0; renderPalette(); });
paletteInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = renderPalette().length; if (n) { paletteAt = (paletteAt + (e.key === "ArrowDown" ? 1 : n - 1)) % n; renderPalette(); } }
  if (e.key === "Enter") { e.preventDefault(); const x = renderPalette()[paletteAt]; if (x) { palette.close("picked"); if (x.run) x.run(); else location.hash = x.href; } }
});
document.getElementById("open-palette").addEventListener("click", openPalette);
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
  if (e.target.closest?.("input, textarea, select") || document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); openPalette(); return; }
  // on the roster, typing a name goes straight to the find box
  if (/^\p{L}$/u.test(e.key)) document.getElementById("roster-find")?.focus();
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && location.hash === "#/jadval") {
    e.preventDefault(); document.querySelector(e.key === "ArrowLeft" ? '[aria-label="Oldingi hafta"]' : '[aria-label="Keyingi hafta"]').click(); return;
  }
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.matches?.(".state")) {
    e.preventDefault();
    const all = [...document.querySelectorAll(".state")], i = all.indexOf(e.target);
    const next = all[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) next.focus();
  }
});

// every view starts at the top; show() moves focus to #view once the new route renders
window.addEventListener("hashchange", () => { if (sheetBox.open) sheetBox.close(); route(); window.scrollTo(0, 0); });
route();
