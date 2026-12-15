"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Dates = require("../web/lib/dates.js");
const Rules = require("../web/lib/rules.js");
const T = require("../web/lib/timetable.js");
const Ustama = require("../web/lib/ustama.js");
const Plans = require("../web/lib/plans.js");
const Format = require("../web/lib/format.js");
const Load = require("../web/lib/load.js");

test("parseDay reads what people type and refuses days that do not exist", () => {
  assert.equal(Dates.parseDay("5.11", "2026-11-11"), "2026-11-05");
  assert.equal(Dates.parseDay("05/11/2026", "2026-11-11"), "2026-11-05");
  assert.equal(Dates.parseDay("5-11-2027", "2026-11-11"), "2027-11-05");
  assert.equal(Dates.parseDay("31.02.2026", "2026-11-11"), "");
  assert.equal(Dates.parseDay("abc", "2026-11-11"), "");
});

test("dates read as 8-noyabr, with the year only when it is not this year", () => {
  assert.equal(Dates.dayText("2026-11-08", "2026-11-11"), "8-noyabr");
  assert.equal(Dates.dayText("2025-11-08", "2026-11-11"), "8-noyabr 2025");
  assert.equal(Dates.relDay("2026-11-10", "2026-11-11"), "kecha");
  assert.equal(Dates.relDay("2026-11-09", "2026-11-11"), null);
  assert.equal(Dates.periodKey("2026 — Oktabr"), "2026-10");
  assert.equal(Dates.periodKey("nimadir"), "");
});

test("site names are read the way the pages show them", () => {
  assert.equal(Rules.fmtRoom("4-o'quv bino, 306-informatika xonasi"), "K4 / 306");
  assert.equal(Rules.fmtRoom("Sport zal"), "Sport zal");
  assert.equal(Rules.fmtType("Ma`ruza"), "Ma'ruza");
  assert.equal(Rules.canonSubject("Informatika(Axborot texnologiyalari)"), "Axborot texnologiyalari");
  assert.ok(Rules.isSirtqi("S1-KT-22, S3-KT-22"));
  assert.ok(!Rules.isSirtqi("S1-KT-22, K4-ATT-25"));
  assert.ok(Rules.sameWork("Raqamli davomat: tahlil!", "raqamli davomat tahlil"));
  assert.ok(!Rules.sameWork("Davomat", "Davomat tahlili"), "short titles must match exactly");
  assert.ok(Rules.sameWork("Talabalar davomatini raqamli kuzatish", "Talabalar davomatini raqamli kuzatish usullari"));
});

test("a lesson notice lists its lessons, in both the new and the old body format", () => {
  const n = Format.noteLessons({ body: "10.11.2026, 6-para: Bulutli · S1-KT-22\n11.11.2026, 3-para: Fan" });
  assert.deepEqual(n.list.map((l) => [l.iso, l.para, l.subject, l.group]), [["2026-11-10", 6, "Bulutli", "S1-KT-22"], ["2026-11-11", 3, "Fan", ""]]);
  assert.equal(Format.noteLessons({ body: "10.11.2026, 6-para: A · G; 11.11.2026, 1-para: B · H va yana 3 ta" }).more, 3);
  assert.deepEqual(Format.noteLessons({ body: "Oddiy matn" }).list, []);
  assert.equal(Format.h1(-12.04), "−12");
  assert.equal(Format.pct1(55.25), "55.3%");
  assert.equal(Format.cleanText("Ma`lumotlar tuzilmasi"), "Ma'lumotlar tuzilmasi");
  assert.equal(Format.cleanText(null), "");
});

const week = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];
const sem = { start: "2026-09-14", weeks: 15 };
const session = (id, date, para, finished) => ({ id, date, para, finished_at: finished ? 1 : null, total: 10, came: 9 });

test("course lessons: Monday to Thursday, paras 3 and 4, from the first lesson on", () => {
  const ctx = T.lessonContext([session(1, "2026-11-10", 1, true)], null, new Set(), sem);
  const course = T.entriesFor(week, ctx).filter((e) => e.kind === "course");
  assert.deepEqual([...new Set(course.map((e) => e.date))], ["2026-11-10", "2026-11-11", "2026-11-12"]);
  assert.deepEqual([...new Set(course.map((e) => e.para))], [3, 4]);
  // a lesson held on another day (Saturday) still shows up
  const sat = T.lessonContext([session(1, "2026-11-10", 1, true), session(2, "2026-11-14", 1, true)], null, new Set(), sem);
  assert.ok(T.entriesFor(week, sat).some((e) => e.date === "2026-11-14" && e.session && e.session.id === 2));
});

test("cancelled lessons leave the timetable", () => {
  const lesson = { date: "2026-11-11", para: "6", subject: "Fan(Boshqa fan)", group: "G" };
  const cancelled = new Set([T.cancelKey("2026-11-11", 6, "Boshqa fan"), T.cancelKey("2026-11-11", 3, Rules.COURSE.subject)]);
  const ctx = T.lessonContext([session(1, "2026-11-09", 1, true)], { lessons: [lesson] }, cancelled, sem);
  const day = T.entriesFor(["2026-11-11"], ctx);
  assert.deepEqual(day.map((e) => e.kind + e.para), ["course4"]);
});

test("missing course attendance: every ended lesson without finished attendance, newest first", () => {
  const ctx = T.lessonContext([session(1, "2026-11-09", 1, true), session(2, "2026-11-10", 2, false)], null, new Set(), sem);
  assert.deepEqual(T.courseGaps(ctx, "2026-11-11", "12:00").map((e) => e.date + "|" + e.para),
    ["2026-11-10|4", "2026-11-10|3", "2026-11-09|4"]);   // 11-noyabr 3-para ends 12:50: not yet missing
  assert.deepEqual(T.courseGaps(ctx, "2026-11-11", "13:00")[0].date + "|" + T.courseGaps(ctx, "2026-11-11", "13:00")[0].para, "2026-11-11|3");
});

test("the next lesson is the one running now, else the next one not taken", () => {
  const ctx = T.lessonContext([session(1, "2026-11-09", 1, true), session(2, "2026-11-11", 1, true)], null, new Set(), sem);
  const at = (now) => { const e = T.nextEntry(ctx, "2026-11-11", now); return e.date + "|" + e.para; };
  assert.equal(at("11:40"), "2026-11-11|4");   // 3-para is on but already taken
  assert.equal(at("13:30"), "2026-11-11|4");
  assert.equal(at("15:00"), "2026-11-12|3");
});

test("no course lesson is generated outside the semester", () => {
  const ctx = T.lessonContext([session(1, "2026-09-14", 1, true)], null, new Set(), sem);
  const after = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"];
  assert.equal(T.entriesFor(after, ctx).length, 0);
  assert.equal(T.courseGaps(ctx, "2026-12-31", "23:59").filter((e) => e.date > "2026-12-26").length, 0);
  assert.ok(T.entriesFor(["2026-12-21"], ctx).length > 0, "the last week still has lessons");
});

const period = (label, items) => ({ label, items });
const item = (title, max, value, graded) => ({ title, max: String(max), min: "0", value: value === undefined ? "" : String(value), graded: graded || 0, criteria: [] });

test("bonus: open items leave out ticked, skipped, graded and others' items", () => {
  const data = { periods: [period("2026 — Noyabr", [item("Ochiq dars", 5), item("Maqola", 5), item("Kontent", 5, 5, 1), item("Metodik", 5), item("Rektor ustamasi", 15), item("Kechikish", 0)])] };
  const marks = [{ period: "2026-11", item: "Ochiq dars" }];
  const progress = [{ period: "2026-11", item: "Metodik", step: Rules.SKIPPED }];
  // the items are due by the 20th: days count to it, and go negative once it has passed
  assert.deepEqual(Ustama.ustamaOpen(data, marks, "2026-11", progress, "2026-11-11"), { count: 1, points: 5, days: 9 });
  assert.equal(Ustama.ustamaOpen(data, marks, "2026-11", progress, "2026-11-20").days, 0);
  assert.equal(Ustama.ustamaOpen(data, marks, "2026-11", progress, "2026-11-30").days, -10);
  const fig = Ustama.ustamaFigure(data, marks, "2026-11");
  assert.deepEqual([fig.onSite, fig.approved, fig.pending, fig.value], [true, 5, 5, 5]);
  // a month the site has not opened is tracked on the latest list: its figure is the ticked items
  const dec = Ustama.ustamaFigure(data, [{ period: "2026-12", item: "Maqola" }], "2026-12");
  assert.deepEqual([dec.onSite, dec.value], [false, 5]);
});

test("bonus: due by the 20th of the month", () => {
  assert.equal(Ustama.DUE_DAY, 20);
  assert.equal(Ustama.ustamaDue("2026-12-13"), "2026-12-20");
  assert.equal(Dates.shortDate(Ustama.ustamaDue("2026-12-13")), "20-dekabr");
  assert.deepEqual(["2026-12-01", "2026-12-17", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-31"].map(Ustama.daysToDue), [19, 3, 1, 0, -1, -11]);
});

test("bonus items: the general names keep their stages, the owner's items carry notes", () => {
  // NB is matched before the general "kontent" name it may carry
  assert.equal(Rules.itemKind("NB platforma kontentlari"), "nb");
  assert.equal(Rules.isNbItem("Talabalarning qayta o'zlashtirishi"), true);
  assert.equal(Rules.isNbItem("LMS uchun video kontent"), false);
  assert.deepEqual(Rules.defaultSteps("Kontent tayyorlash"), ["Tayyorlandi", "Tizimga yuklandi"]);
  assert.deepEqual(Rules.defaultSteps("Metodik ishlanma"), ["Tayyorlandi", "Joriy etildi", "Joylashtirildi"]);
  assert.match(Rules.itemNote("Ochiq dars o'tkazish"), /Oyiga 1 ta/);
  assert.match(Rules.itemNote("Xorijiy OTM metodlari"), /ochiq dars videosidan/);
  assert.match(Rules.itemNote("NB platforma kontentlari"), /20-sanaga yaqin/);
  assert.match(Rules.itemNote("Maqola"), /keyingi oyga/);
  assert.equal(Rules.itemNote("Metodik ishlanma"), "");
});

test("plans: a topic counts as taught once its lesson is over, unless it was only partly done", () => {
  const info = { subject: "Fan", group: "G" };
  const plans = [
    { date: "2026-11-10", para: 3, subject: "Fan", group: "G", topic: "Kirish", outcome: "" },
    { date: "2026-11-10", para: 4, subject: "Fan", group: "G", topic: "Sikllar", outcome: "partial" },
    { date: "2026-11-12", para: 3, subject: "Fan", group: "G", topic: "Massivlar", outcome: "" },
    { date: "2026-11-10", para: 5, subject: "Fan", group: "H", topic: "Funksiyalar", outcome: "" },
  ];
  assert.deepEqual([...Plans.coveredTopics(plans, info, [], "2026-11-11", "10:00")], ["kirish"]);
  const topics = { Fan: ["Kirish", "Sikllar", "Massivlar", "Funksiyalar"] };
  assert.equal(Plans.suggestTopic(plans, topics, info, [], "2026-11-11", "10:00"), "Sikllar");
  assert.equal(Plans.planStage({ topic: "", items: [], ready: false }), "none");
  assert.equal(Plans.planStage({ topic: "x", items: [], ready: false }), "planned");
  assert.equal(Plans.planStage({ topic: "", items: [], ready: true }), "ready");
});

test("load: closed groups count what they got; independent study is left out", () => {
  const data = { lessons: [
    { date: "2026-09-15", para: "6", subject: "Fan", type: "Amaliy", group: "A1_yopildi_20.09.2026" },
    { date: "2026-11-10", para: "6", subject: "Fan", type: "Amaliy", group: "B1" },
    { date: "2026-11-12", para: "6", subject: "Fan", type: "Amaliy", group: "B1" },
  ], unsaved: [{ date: "2026-11-10", para: "6", subject: "Fan", type: "Amaliy", group: "B1" }], fetched: { unsaved: 4e9 },
  load: { start: "2026-08-15", items: [
    { group: "A1_yopildi_20.09.2026", subject: "Fan", type: "Amaliy", hours: "16" },
    { group: "B1", subject: "Fan", type: "Amaliy", hours: "20" },
    { group: "B1", subject: "Fan", type: "Mustaqil ta'lim", hours: "40" },
  ] } };
  const L = Load.computeLoad(data, [], null, new Set(), sem, "2026-11-11", "12:00");
  const closed = L.lines.find((l) => l.closed), open = L.lines.find((l) => l.group === "B1");
  assert.deepEqual([closed.plan, closed.sitePlan, closed.done], [2, 16, 2]);
  assert.deepEqual([open.plan, open.done, open.noAtt, open.queued], [20, 0, 2, 1]);
  assert.deepEqual(L.independent, { Fan: 40 });
  assert.equal(L.lines[0].course, true, "the course line leads");
});

test("a site lesson is taken only if the site's list was read after it ended", () => {
  const l = (date, para) => ({ date, para: String(para), subject: "Fan", group: "G" });
  const read = (iso, hhmm) => T.lessonEnd({ date: iso, para: "1" }) - (9 * 60 + 50) * 60 + (Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))) * 60;
  const ctx = (fetchedAt, unsaved) => T.lessonContext([], { lessons: [], unsaved, fetched: fetchedAt ? { unsaved: fetchedAt } : undefined }, new Set(), {});
  const fresh = ctx(read("2026-11-11", "15:00"), [l("2026-11-03", 6)]);
  assert.equal(T.siteStatus(l("2026-11-11", 6), fresh, "2026-11-11", "15:00"), "coming");
  assert.equal(T.siteStatus(l("2026-11-11", 3), fresh, "2026-11-11", "15:00"), "taken");      // ended 12:50, read 15:00
  assert.equal(T.siteStatus(l("2026-11-11", 5), fresh, "2026-11-11", "17:00"), "unknown");    // ended 16:10, read 15:00
  assert.equal(T.siteStatus(l("2026-11-12", 3), fresh, "2026-11-13", "09:00"), "unknown");    // after the read
  assert.equal(T.siteStatus(l("2026-11-03", 6), fresh, "2026-11-11", "15:00"), "missing");
  // a lesson on the list stays missing however old the list is
  const old = ctx(read("2026-11-05", "08:00"), [l("2026-11-03", 6)]);
  assert.equal(T.siteStatus(l("2026-11-03", 6), old, "2026-11-30", "12:00"), "missing");
  // never read
  assert.equal(T.siteStatus(l("2026-11-03", 3), ctx(0, null), "2026-11-11", "15:00"), "unknown");
  assert.equal(T.siteStatus(l("2026-11-03", 3), ctx(0, []), "2026-11-11", "15:00"), "unknown");
});

test("load: hours whose attendance is not known yet are held, but not done", () => {
  const ls = (date) => ({ date, para: "6", subject: "Fan", type: "Amaliy", group: "B1" });
  const data = { lessons: [ls("2026-11-02"), ls("2026-11-05"), ls("2026-11-09")], unsaved: [ls("2026-11-02")],
    fetched: { unsaved: T.lessonEnd(ls("2026-11-06")) }, load: { start: "2026-08-15", items: [{ group: "B1", subject: "Fan", type: "Amaliy", hours: "20" }] } };
  const line = Load.computeLoad(data, [], null, new Set(), sem, "2026-11-11", "12:00").lines.find((l) => l.group === "B1");
  assert.deepEqual([line.noAtt, line.done, line.unknown, line.left], [2, 2, 2, 14]);
  const P = Load.loadPace(data, [], null, new Set(), sem, "2026-11-11", "12:00");
  assert.equal(P.lines.find((l) => l.group === "B1").done + 2 + 2, 6);
  assert.equal(Load.total(P.lines).unknown, 2);
});

test("two lessons on one para are a clash; one joint lesson for several groups is not", () => {
  const algo = { date: "2026-11-16", para: "4", subject: "Algoritmlash", type: "Amaliy", group: "A-1", room: "K4 / 306" };
  const cloud = { date: "2026-11-16", para: "4", subject: "Bulutli texnologiyalar", type: "Amaliy", group: "S5-KT-22", room: "K4 / 309" };
  const joint = [{ date: "2026-11-17", para: "6", subject: "Bulutli texnologiyalar", type: "Ma'ruza", group: "S5-KT-22", room: "K1 / 101" },
    { date: "2026-11-17", para: "6", subject: "Bulutli texnologiyalar", type: "Ma'ruza", group: "S8-KT-22", room: "K1 / 101" }];
  const ctx = T.lessonContext([], { lessons: [algo, cloud, ...joint] }, new Set(), {});
  const found = T.clashes(T.entriesFor(["2026-11-16", "2026-11-17"], ctx).filter((e) => e.kind === "site"));
  assert.deepEqual(found.map((c) => c.date + "|" + c.para + "|" + c.entries.length), ["2026-11-16|4|2"]);
  assert.equal(T.clashKey(found[0].entries[0]), "2026-11-16|4");
});

test("sirtqi detection matches SM7-KT-22, SM2-KT-22 and rejects non-sirtqi or empty", () => {
  for (const g of ["SM7-KT-22", "SM2-KT-22", "SM2-KT-22, SM7-KT-22", "S1-KT-22, SM2-KT-22"]) {
    assert.ok(Rules.isSirtqi(g), "expected sirtqi: " + g);
  }
  for (const g of ["", "K4-ATT-25", "14-OHI-26", "2-ATT-25", "SM7-KT-22, K4-ATT-25", "Sport1"]) {
    assert.ok(!Rules.isSirtqi(g), "expected non-sirtqi: " + g);
  }
});

test("loadPace measures SM7-KT-22 and SM2-KT-22 by their own 3-week session", () => {
  const Pace = require("../web/pace.js");
  const loadData = (lessons) => ({
    lessons,
    unsaved: [],
    fetched: { unsaved: 4e9 },
    load: {
      start: "2026-08-15",
      items: [
        { group: "SM2-KT-22, SM7-KT-22", subject: "Bulutli texnologiyalar", type: "Ma`ruza", hours: "16" },
        { group: "SM7-KT-22", subject: "Bulutli texnologiyalar", type: "Amaliyot", hours: "16" },
        { group: "SM2-KT-22", subject: "Bulutli texnologiyalar", type: "Amaliyot", hours: "16" },
      ],
    },
  });
  const lessons = [
    { date: "2026-11-30", para: "6", subject: "Bulutli texnologiyalar", type: "Ma`ruza", group: "SM2-KT-22, SM7-KT-22" },
    { date: "2026-12-01", para: "6", subject: "Bulutli texnologiyalar", type: "Amaliyot", group: "SM7-KT-22" },
    { date: "2026-12-02", para: "6", subject: "Bulutli texnologiyalar", type: "Amaliyot", group: "SM2-KT-22" },
  ];
  const before = Load.loadPace(loadData(lessons), [], null, new Set(), sem, "2026-11-25", "12:00");
  const sm7Before = before.lines.find((l) => l.group === "SM7-KT-22");
  const sm2Before = before.lines.find((l) => l.group === "SM2-KT-22");
  assert.equal(sm7Before.sirtqi, true);
  assert.equal(sm2Before.sirtqi, true);
  assert.deepEqual(sm7Before.window, { first: "2026-11-30", last: "2026-12-20" });
  assert.equal(sm7Before.frac, 0);
  assert.equal(Pace.summary([sm7Before], before.frac).expected, 0);
  assert.equal(Pace.summary([sm2Before], before.frac).expected, 0);

  // Without timetable lessons yet: still sirtqi with window === null and frac === 0
  const unscheduled = Load.loadPace(loadData([]), [], null, new Set(), sem, "2026-11-25", "12:00");
  const sm7None = unscheduled.lines.find((l) => l.group === "SM7-KT-22");
  assert.equal(sm7None.sirtqi, true);
  assert.equal(sm7None.window, null);
  assert.equal(sm7None.frac, 0);

  // Mid-session (Saturday of week 1 of the 3-week session): 6 / 18 working days
  const mid = Load.loadPace(loadData(lessons), [], null, new Set(), sem, "2026-12-05", "12:00");
  const sm7Mid = mid.lines.find((l) => l.group === "SM7-KT-22");
  assert.equal(sm7Mid.frac, 6 / 18);
});

test("groups that share a lecture share one session window", () => {
  const data = {
    unsaved: [], fetched: { unsaved: 4e9 },
    load: { start: "2026-08-15", items: [
      { group: "SM7-KT-22, SM2-KT-22", subject: "Bulutli", type: "Ma`ruza", hours: "16" },
      { group: "SM7-KT-22", subject: "Bulutli", type: "Amaliyot", hours: "16" },
      { group: "SM2-KT-22", subject: "Bulutli", type: "Amaliyot", hours: "16" },
    ] },
    lessons: [
      { date: "2026-11-30", para: "1", subject: "Bulutli", type: "Ma`ruza", group: "SM7-KT-22, SM2-KT-22" },
      { date: "2026-12-01", para: "1", subject: "Bulutli", type: "Amaliyot", group: "SM7-KT-22" },
      { date: "2026-12-18", para: "1", subject: "Bulutli", type: "Amaliyot", group: "SM2-KT-22" },   // only SM2's last practical is known
      { date: "2026-12-26", para: "1", subject: "Bulutli", type: "Amaliyot", group: "SM2-KT-22" },
    ],
  };
  const r = Load.loadPace(data, [], null, new Set(), sem, "2026-12-11", "12:00");
  const by = (g, type) => r.lines.find((l) => l.group === g && l.type === type);
  assert.deepEqual(by("SM7-KT-22", "Amaliy").window, by("SM2-KT-22", "Amaliy").window);
  assert.equal(by("SM7-KT-22", "Amaliy").frac, by("SM2-KT-22", "Amaliy").frac);
  assert.deepEqual(by("SM7-KT-22", "Amaliy").window, { first: "2026-11-30", last: "2026-12-26" });
});

test("groupByPeriod organizes full semester, chronological sirtqi waves, and unscheduled groups", () => {
  const lines = [
    { subject: "Algoritmlash", type: "Amaliy", group: "2-ATT-25", sirtqi: false, finished: false, closed: false, first: "2026-09-14" },
    { subject: "Tibbiyotda IT", type: "Amaliy", group: "23-OHI-26", sirtqi: false, finished: false, closed: true, first: "2026-09-19" },
    { subject: "Ma'lumotlar tuzilmasi", type: "Ma'ruza", group: "K4-ATT-25", sirtqi: false, finished: false, closed: false, first: "2026-09-16" },
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "S1-KT-22", sirtqi: true, finished: true, closed: false, first: "2026-09-15", window: { first: "2026-09-14", last: "2026-10-06" } },
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "S5-KT-22", sirtqi: true, finished: false, closed: false, first: "2026-11-10", window: { first: "2026-11-09", last: "2026-11-29" } },
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "SM2-KT-22", sirtqi: true, finished: false, closed: false, first: "2026-11-30", window: { first: "2026-11-30", last: "2026-12-20" } },
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "SM7-KT-22", sirtqi: true, finished: false, closed: false, first: "2026-12-01", window: { first: "2026-12-01", last: "2026-12-21" } },
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "S10-KT-22", sirtqi: true, finished: false, closed: false, first: "9999-12-31", window: null },
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "S4-KT-22", sirtqi: true, finished: true, closed: false, first: "2026-09-17", window: { first: "2026-09-14", last: "2026-10-04" } },
  ];
  // Add an unfinished older wave test separately too; first check main ordering on 2026-11-25
  const groups = Load.groupByPeriod(lines, sem, "2026-11-25");
  assert.deepEqual(groups.map((g) => [g.kind, g.title, g.state]), [
    ["semester", "Butun semestr", "active"],
    ["session", "Sentabr – Oktabr", "done"],
    ["session", "Noyabr", "active"],
    ["session", "Dekabr", "upcoming"],
    ["unscheduled", "Boshlanmagan", "unscheduled"],
  ]);
  // Closed groups go to the bottom of Butun semestr
  assert.deepEqual(groups[0].lines.map((l) => l.group), ["2-ATT-25", "K4-ATT-25", "23-OHI-26"]);
  // Nov 30 + Dec 1 waves clustered together
  assert.deepEqual(groups[3].lines.map((l) => l.group), ["SM2-KT-22", "SM7-KT-22"]);
  assert.equal(groups[3].first, "2026-11-30");
  assert.equal(groups[3].last, "2026-12-21");

  // A past sirtqi wave with remaining hours gets state === "past", not "done"
  const pastUnfinished = Load.groupByPeriod([
    { subject: "Bulutli texnologiyalar", type: "Amaliy", group: "S4-KT-22", sirtqi: true, finished: false, closed: false, first: "2026-09-17", window: { first: "2026-09-14", last: "2026-10-06" } },
  ], sem, "2026-11-25");
  assert.equal(pastUnfinished[0].state, "past");
});

test("load: the teacher's own planned hours replace the site's, closed groups included", () => {
  const data = { lessons: [], unsaved: [], load: { start: "2026-08-15", items: [
    { group: "S1-KT-22", subject: "Fan", type: "Amaliy", hours: "2" },
    { group: "A1_yopildi_20.09.2026", subject: "Fan", type: "Amaliy", hours: "16" },
  ] } };
  const plans = [{ line: "Fan|S1-KT-22|Amaliy", hours: 8 }, { line: "Fan|A1_yopildi_20.09.2026|Amaliy", hours: 4 }];
  const L = Load.computeLoad(data, [], null, new Set(), sem, "2026-11-11", "12:00", plans);
  const s1 = L.lines.find((l) => l.group === "S1-KT-22"), a1 = L.lines.find((l) => l.closed);
  assert.deepEqual([s1.plan, s1.sitePlan, s1.own, s1.left, s1.line], [8, 2, true, 8, "Fan|S1-KT-22|Amaliy"]);
  assert.deepEqual([a1.plan, a1.own], [4, true]);
  const plain = Load.computeLoad(data, [], null, new Set(), sem, "2026-11-11", "12:00");
  assert.equal(plain.lines.find((l) => l.group === "S1-KT-22").plan, 2);
});

test("load modes: substitute (sub) and exclude handle over-taught and skipped groups", () => {
  const ls = (date, group) => ({ date, para: "6", subject: "Fan", type: "Amaliy", group });
  const data = {
    lessons: [ls("2026-11-02", "G1"), ls("2026-11-05", "G1"), ls("2026-11-18", "G1"), ls("2026-11-03", "G2")],
    unsaved: [],
    fetched: { unsaved: 4e9 },
    load: {
      start: "2026-08-15",
      items: [
        { group: "G1", subject: "Fan", type: "Amaliy", hours: "30" },
        { group: "G2", subject: "Fan", type: "Amaliy", hours: "30" },
      ],
    },
  };
  const plans = [
    { line: "Fan|G1|Amaliy", hours: 2, mode: "sub", note: "1 marta o'rniga kirdim" },
    { line: "Fan|G2|Amaliy", hours: 0, mode: "exclude", note: "xato yuklama" },
  ];
  const P = Load.loadPace(data, [], 0, new Set(), sem, "2026-11-11", "12:00", plans);
  const g1 = P.lines.find((l) => l.group === "G1");
  assert.equal(P.lines.some((l) => l.group === "G2"), false);
  assert.equal(P.excludedLines.length, 1);
  assert.equal(P.excludedLines[0].group, "G2");
  assert.equal(P.excludedLines[0].note, "xato yuklama");
  assert.deepEqual([g1.plan, g1.done, g1.left, g1.over, g1.queued, g1.sub, g1.finished, g1.note], [2, 4, 0, 2, 0, true, true, "1 marta o'rniga kirdim"]);
  assert.equal(P.all.plan, 2);
  assert.equal(P.all.held, 4);
  assert.equal(P.all.left, 0);
});

// The site's words, synced 2026-12-14: an independent-study para (mustaqil ta'lim) has type "Mustaqil talim".
// No attendance is taken in it and its hours count nowhere, though the site lists it as unsaved.
test("an independent-study para has no attendance: never missing, unknown or next", () => {
  const self = (date, para) => ({ date, para: String(para), subject: "Ma`lumotlar tuzilmasi va algoritmlar", type: "Mustaqil talim", group: "K4-ATT-25" });
  const other = (date, para) => ({ date, para: String(para), subject: "Fan", type: "Ma`ruza", group: "G" });
  assert.equal(Rules.isIndependent(self("2026-12-14", 7)), true);
  assert.equal(Rules.isIndependent({ type: "Mustaqil ta'lim" }), true);
  assert.equal(Rules.isIndependent(other("2026-12-14", 6)), false);
  assert.equal(Rules.isIndependent({}), false);

  const data = { lessons: [self("2026-12-14", 7), other("2026-12-16", 6)], unsaved: [self("2026-12-14", 7), self("2026-12-07", 7), other("2026-12-09", 6)],
    fetched: { unsaved: T.lessonEnd(other("2026-12-14", 7)) - 3600 } };
  const ctx = T.lessonContext([], data, new Set(), { start: "2027-02-01", weeks: 15 });
  // the timetable still shows it, as what it is
  assert.equal(T.siteStatus(self("2026-12-14", 7), ctx, "2026-12-14", "22:00"), "independent");
  assert.equal(T.siteStatus(self("2026-12-14", 7), ctx, "2026-12-14", "09:00"), "independent");
  assert.equal(T.entriesFor(["2026-12-14"], ctx).length, 1);
  assert.equal(T.entriesFor(["2026-12-07"], ctx).length, 1, "a past one known only from the unsaved list stays on the timetable");
  // but it is not on the list of missing attendance, and a real lesson still is
  assert.deepEqual(ctx.unsavedList.map((l) => l.date), ["2026-12-09"]);
  assert.equal(ctx.unsaved.has("2026-12-14|7"), false);
  assert.equal(T.siteStatus(other("2026-12-09", 6), ctx, "2026-12-14", "22:00"), "missing");
  // the entries attendance is counted over leave it out
  const e = T.entriesFor(["2026-12-14"], ctx)[0];
  assert.equal(T.independent(e), true);
  assert.equal(T.independent({ kind: "course", date: "2026-12-14", para: 3 }), false);
  assert.equal(T.attendanceEntries(T.entriesFor(["2026-12-14", "2026-12-16"], ctx)).length, 1);
  // the lesson to go to next is never it
  assert.equal(T.nextEntry(ctx, "2026-12-14", "15:00").date, "2026-12-16");
});

test("load: an independent-study para adds no hours, held or missing", () => {
  const self = (date) => ({ date, para: "7", subject: "Fan", type: "Mustaqil talim", group: "B1" });
  const lec = (date) => ({ date, para: "6", subject: "Fan", type: "Ma`ruza", group: "B1" });
  const data = { lessons: [self("2026-11-02"), lec("2026-11-03"), self("2026-11-09")], unsaved: [self("2026-11-02"), self("2026-11-09")],
    fetched: { unsaved: T.lessonEnd(lec("2026-11-10")) },
    load: { start: "2026-08-15", items: [{ group: "B1", subject: "Fan", type: "Ma`ruza", hours: "20" }, { group: "B1", subject: "Fan", type: "Mustaqil talim", hours: "72" }] } };
  const L = Load.computeLoad(data, [], null, new Set(), sem, "2026-11-11", "12:00");
  const line = L.lines.find((l) => l.group === "B1");
  assert.deepEqual([line.type, line.done, line.noAtt, line.unknown], ["Ma'ruza", 2, 0, 0]);
  assert.equal(L.lines.filter((l) => l.group === "B1").length, 1, "no load line for independent study");
  assert.deepEqual(L.independent, { Fan: 72 });
  assert.equal(Load.total(L.lines.filter((l) => !l.course)).noAtt, 0);
});

// erasing a student asks for the full name; the server has the same rule (typedName in internal/store/erase.go)
test("a typed full name matches whatever its apostrophes and spaces, and nothing less", () => {
  assert.equal(Rules.typedName("  G'aniyev  O`tkir "), Rules.typedName("Gʻaniyev O‘tkir"));
  for (const wrong of ["", "Gʻaniyev", "gʻaniyev o‘tkir", "Ganiyev Otkir"]) assert.notEqual(Rules.typedName(wrong), Rules.typedName("Gʻaniyev O‘tkir"));
});
