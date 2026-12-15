"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../web/lib/openlessons.js");

// the site's list as of December 2026: two approved lessons, the newer one without its report
const list = [
  { code: "1354523", type: "Maxsus kurslar uchun ochiq dars", date: "2026-12-10", para: "3", group: "2-ATT-25", status: "Tasdiqlangan", written: false },
  { code: "1183828", type: "Ochiq dars", date: "2026-11-23", para: "7", group: "K4-ATT-25", status: "Tasdiqlangan", written: false },
  { code: "1100001", type: "Ochiq dars", date: "2026-11-17", para: "3", group: "2-ATT-25", status: "Tasdiqlangan", written: true },
];
const steps = ["Rejalashtirildi", "O'tildi", "Telegramga yuborish", "Bayonnoma yozish", "Tizimga yuklash"];

test("only the latest held open lesson waits for its report", () => {
  assert.equal(O.reportDue(list, "2026-12-12").code, "1354523");
  // once it is written, the older unwritten one is not asked for
  const written = list.map((o) => o.code === "1354523" ? { ...o, written: true } : o);
  assert.equal(O.reportDue(written, "2026-12-12"), null);
  // a lesson still ahead is not held: the latest held one before it counts
  const ahead = [{ code: "9", date: "2026-12-20", para: "3", status: "Tasdiqlangan", written: false }, ...list];
  assert.equal(O.reportDue(ahead, "2026-12-12").code, "1354523");
  // today's lesson is held only once its para is over; before that December has none held, and
  // November's report is not asked for: last month's bonus is settled
  assert.equal(O.reportDue(list, "2026-12-10", () => false), null);
  assert.equal(O.reportDue(list, "2026-12-10", () => true).code, "1354523");
  // a lesson the site has not approved is not counted
  assert.equal(O.reportDue([{ date: "2026-12-01", para: "1", status: "Kutilmoqda", written: false }], "2026-12-12"), null);
  assert.equal(O.reportDue(undefined, "2026-12-12"), null);
});

test("only this month's open lesson waits for its report: the bonus needs it for this month only", () => {
  // in January, December's unwritten report is not asked for
  assert.equal(O.reportDue(list, "2027-01-05"), null);
  const jan = [{ code: "2", date: "2027-01-04", para: "3", status: "Tasdiqlangan", written: false }, ...list];
  assert.equal(O.reportDue(jan, "2027-01-05").code, "2");
});

test("stage names are read for what the site can show", () => {
  assert.deepEqual(steps.map(O.stageKind), ["announced", "held", null, "report", "report"]);
  assert.equal(O.stageKind("Tizimga yuklandi"), "report");
  assert.equal(O.isOpenLessonItem("Ochiq dars o'tkazish"), true);
  assert.equal(O.isOpenLessonItem("Maqola"), false);
});

test("the bonus item's stages: the site fills the ones it shows, the teacher's ticks the rest, each on its own", () => {
  // December: the lesson was held, the report is not written; Telegram is the teacher's own step
  const dec = O.openLessonStages(steps, 0, list, "2026-12", "2026-12-12");
  assert.equal(dec.count, 2);
  assert.deepEqual(dec.auto, [true, true, false, false, false]);
  // the report on the site fills the report stages only: the teacher's stage before them stays as it was
  const written = list.map((o) => o.code === "1354523" ? { ...o, written: true } : o);
  assert.deepEqual(O.openLessonStages(steps, 0, written, "2026-12", "2026-12-12").done, [true, true, false, true, true]);
  assert.equal(O.openLessonStages(steps, 0b100, written, "2026-12", "2026-12-12").count, 5);
  // the teacher's own ticks are never taken back, and a later one does not tick the ones before it
  assert.equal(O.openLessonStages(steps, 0b1111, [], "2026-12", "2026-12-12").count, 4);
  assert.deepEqual(O.openLessonStages(steps, 0b10000, [], "2026-12", "2026-12-12").done, [false, false, false, false, true]);
  // the default stages finish from the site alone
  assert.equal(O.openLessonStages(["Rejalashtirildi", "O'tildi", "Tizimga yuklandi"], 0, written, "2026-12", "2026-12-12").count, 3);
  // another month's lessons do not count; an announced lesson still ahead is only planned
  assert.equal(O.openLessonStages(steps, 0, list, "2027-01", "2027-01-05").count, 0);
  const ahead = [{ date: "2027-01-20", para: "3", status: "Tasdiqlangan", written: false }];
  assert.equal(O.openLessonStages(steps, 0, ahead, "2027-01", "2027-01-05").count, 1);
});

test("the default open-lesson stages: the site shows held and the report, the rest are the teacher's", () => {
  const R = require("../web/lib/rules.js");
  const steps = R.defaultSteps("Ochiq dars o'tkazish");
  assert.deepEqual(steps.map(O.stageKind), ["held", null, null, "report", "report", "report", null]);
  // held, report not written: only "Dars o'tildi"
  assert.equal(O.openLessonStages(steps, 0, list, "2026-12", "2026-12-12").count, 1);
  // the report on the site means it was written, signed and uploaded; the observer, the video and the
  // Telegram clips stay the teacher's
  const written = list.map((o) => o.code === "1354523" ? { ...o, written: true } : o);
  assert.equal(O.openLessonStages(steps, 0, written, "2026-12", "2026-12-12").count, 4);
  assert.equal(O.openLessonStages(steps, 0b1000110, written, "2026-12", "2026-12-12").count, 7);
});
