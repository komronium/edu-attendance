"use strict";
// The owner's rules for each monthly bonus item (Ustama): its stages, and what the site settles by itself.
const test = require("node:test");
const assert = require("node:assert/strict");
const Rules = require("../web/lib/rules.js");
const Ustama = require("../web/lib/ustama.js");
const Lms = require("../web/lib/lms.js");
const O = require("../web/lib/openlessons.js");

// the site's item names as of December 2026
const T = {
  open: "Ochiq dars",
  openFine: "Ochiq dars (jarima)",
  foreign: "Xorijiy OTMlarda qo'llaniladigan zamonaviy dars o'tish metodlaridan foydalanib OXU da joriy etish, Instagram/Youtube da joylashtirish",
  nb: "NB platforma uchun kontentlar",
  nbFine: "NB platformasi/LMS platformasi yuritilmasligi",
  article: "Maqola",
  mentor: "(Ustoz-shogirt) talaba shaxsiy rivojlanishi/O'qituvchilar o'rtasida ustoz-shogird hamkorligi",
  mentorFine: "Ustoz-shogirtlik faoliyatini o'tkazmaganlik",
  lms: "LMS dasturi uchun sifatli video kontentlar",
};

test("each owner's item is known by its site name, the fines are not", () => {
  assert.deepEqual([T.open, T.foreign, T.nb, T.article, T.mentor, T.lms].map(Rules.itemKind), ["open", "foreign", "nb", "article", "mentor", "lms"]);
  assert.deepEqual([T.openFine, T.nbFine, T.mentorFine, "Rektor ustamasi"].map(Rules.itemKind), [null, null, null, null]);
  assert.equal(O.isOpenLessonItem(T.openFine), false);
});

test("the stages follow the owner's words, in order", () => {
  assert.deepEqual(Rules.defaultSteps(T.open), ["Dars o'tildi", "Kuzatuvchi o'qituvchi qatnashdi", "Videoga olindi", "Bayonnoma yozildi (qo'lda)",
    "Rahbarlar imzoladi", "Tizimga yuklandi", "Lavhalar izoh bilan Telegram guruhiga tashlandi"]);
  assert.deepEqual(Rules.defaultSteps(T.foreign), ["Ochiq dars videosi montaj qilindi", "Kafedra mas'uliga berildi", "Instagramga qo'yildi",
    "4000+ ko'rish yig'ildi", "Havola Google Sheets jadvaliga qo'shildi"]);
  assert.deepEqual(Rules.defaultSteps(T.nb), ["Talabalar NB ni daftarda qayta topshirdi", "Maxsus jadval to'ldirildi (manba: qarzlar ro'yxati)", "Rahbariyat ko'rib chiqdi"]);
  assert.deepEqual(Rules.defaultSteps(T.article), ["Yozildi", "Jurnalga topshirildi", "Chop etildi", "Tizimga mahalliy OAK maqola sifatida yuklandi"]);
  assert.deepEqual(Rules.defaultSteps(T.mentor), ["2-ATT-25: ustoz-shogird darsi o'tildi (75%+)", "1-ATT-25: ustoz-shogird darsi o'tildi (75%+)"]);
  assert.deepEqual(Rules.defaultSteps(T.lms), Lms.LMS_STEPS);
  // the stages the page shows are the rules', whatever list was saved for the item before
  assert.equal(Rules.stepsFor(T.open, { [T.open]: ["rejalashtirildi", "telegram"] }), Rules.defaultSteps(T.open));
  assert.deepEqual(Rules.stepsFor("Metodik ishlanma", { "Metodik ishlanma": ["A"] }), ["A"]);
});

test("open lesson: the site's report fills its own stages only; the rest are the teacher's, each on its own", () => {
  const steps = Rules.defaultSteps(T.open);
  const held = [{ date: "2026-12-10", para: "3", status: "Tasdiqlangan", written: false }];
  assert.equal(O.openLessonStages(steps, 0, held, "2026-12", "2026-12-12").count, 1);
  const written = [{ ...held[0], written: true }];
  const r = O.openLessonStages(steps, 0, written, "2026-12", "2026-12-12");
  assert.equal(r.count, 4);
  assert.deepEqual(r.auto, [true, false, false, true, true, true, false]);
  assert.equal(O.openLessonStages(steps, 0b1000110, written, "2026-12", "2026-12-12").count, 7);
});

test("the stage 7 tick alone: 4/7 saved before becomes 5/7, stages 5 and 6 stay unticked", () => {
  const steps = Rules.defaultSteps(T.open);
  assert.equal(steps.length, 7);
  // a row saved before the stages were ticked one by one: its first 4 stages, still 4/7
  const old = { period: "2026-12", item: T.open, step: 4 };
  const bits = Ustama.stageBits(old, steps.length);
  assert.equal(Ustama.bitsOn(bits), 4);
  assert.equal(O.openLessonStages(steps, bits, [], "2026-12", "2026-12-12").count, 4);
  // ticking stage 7 ticks it alone
  const after = Ustama.stageToggle(bits, 6);
  const r = O.openLessonStages(steps, after, [], "2026-12", "2026-12-12");
  assert.equal(r.count, 5);
  assert.deepEqual(r.done, [true, true, true, true, false, false, true]);
  // taking a stage back takes it alone
  assert.deepEqual(O.openLessonStages(steps, Ustama.stageToggle(after, 1), [], "2026-12", "2026-12-12").done, [true, false, true, true, false, false, true]);
  // the bonus counts only when all seven are done: 5/7 is not ticked, 7/7 is
  const data = { periods: [{ items: [{ title: T.open }] }], open_lessons: [] };
  const ticked = (stages) => Ustama.effectiveMarks(data, [], [{ ...old, stages }], "2026-12", "2026-12-12", () => true).some((m) => m.item === T.open);
  assert.equal(ticked(after), false);
  assert.equal(ticked(0b1111111), true);
  // a row with stages: its stages, not its step
  assert.equal(Ustama.stageBits({ step: 5, stages: after }, 7), after);
  assert.equal(Ustama.stageBits({ step: -1 }, 7), 0);
});

test("mentor lessons: two groups, each on its own; none held is the -5% fine", () => {
  assert.deepEqual(Ustama.mentorState(0), { held: [false, false], count: 0, risk: true });
  assert.deepEqual(Ustama.mentorState(2), { held: [false, true], count: 1, risk: false });
  assert.deepEqual(Ustama.mentorState(3), { held: [true, true], count: 2, risk: false });
  // the old "cannot be done" mark is read as nothing held: the item can always be done
  assert.deepEqual(Ustama.mentorState(Rules.SKIPPED), { held: [false, false], count: 0, risk: true });
  assert.equal(Ustama.mentorToggle(0, 1), 2);
  assert.equal(Ustama.mentorToggle(3, 0), 2);
});

test("article: one uploaded local OAK article covers its month and the next", () => {
  const papers = [
    { title: "B", band: "Mahalliy OAK maqola", date: "2026-11-24", status: "Tasdiqlandi" },
    { title: "A", band: "Mahalliy OAK maqola", date: "2026-09-25", status: "Tasdiqlandi" },
    { title: "C", band: "Xalqaro anjuman tezisi", date: "2026-12-12", status: "Yuklandi" },
  ];
  assert.deepEqual(Ustama.articleCover(papers, "2026-11"), { title: "B", date: "2026-11-24", from: "2026-11", next: "2027-01" });
  assert.deepEqual(Ustama.articleCover(papers, "2026-12"), { title: "B", date: "2026-11-24", from: "2026-11", next: "2027-01" });
  assert.equal(Ustama.articleCover(papers, "2027-01"), null);
  assert.equal(Ustama.articleCover(papers, "2026-10").title, "A");
  assert.equal(Ustama.nextMonth("2026-12"), "2027-01");
});

const topic = (n, state, video) => ({ n: String(n), state, video, resources: 5 });
const lms = (topics, plan, title) => ({ modules: [{ id: "1", title: title || "Fan (S1-ATT-24) (5-semestr)", state: "faol", plan: String(plan), topic_list: topics }] });

test("LMS: a semester item, read from the site: approved closes it, sent waits", () => {
  const t = "2026-12-13";
  const all = (state, video = true) => [1, 2, 3].map((n) => topic(n, state, video));
  assert.deepEqual(Lms.lmsBonus(lms(all("approved"), 3), t), { state: "approved", step: 4, done: [true, true, true, true] });
  assert.deepEqual(Lms.lmsBonus(lms(all("review"), 3), t), { state: "waiting", step: 3, done: [true, true, true, false] });
  assert.equal(Lms.lmsBonus(lms(all("draft", false), 3), t).step, 1);
  assert.equal(Lms.lmsBonus(lms(all("approved"), 6), t).state, "open");   // the plan asks for more topics
  assert.equal(Lms.lmsBonus(lms([], 0), t).step, 0);
  // another semester's module does not count: K1-ATT-25 4-semestr is spring 2027
  const both = lms(all("approved"), 3);
  both.modules.push({ id: "2", title: "Fan (kechki) K1-ATT-25 4-semestr", state: "draft", topic_list: [topic(1, "draft", false)] });
  assert.equal(Lms.lmsBonus(both, t).state, "approved");
  assert.equal(Lms.lmsBonus(both, "2027-02-10").state, "open");
  assert.equal(Lms.termOf("Fan (S1-ATT-24) (5-semestr)"), "2026-kuz");
  assert.equal(Lms.termOf("Fan K1-ATT-25 4-semestr"), "2026-bahor");
  assert.equal(Lms.currentTerm("2027-01-15"), "2026-kuz");
  assert.equal(Lms.currentTerm("2027-03-01"), "2026-bahor");
  assert.equal(Lms.lmsBonus(null, t).state, "open");
});

const period = (label, items) => ({ label, items });
const item = (title, max) => ({ title, max: String(max), min: "0", value: "", graded: 0, criteria: [] });

test("the month's ticks: what the site settles is ticked, the owner's own LMS tick is not trusted", () => {
  const data = {
    periods: [period("2026 — Noyabr", [item(T.open, 5), item(T.article, 5), item(T.lms, 5), item(T.mentor, 5), item(T.nb, 5)])],
    kpi: { papers: [{ title: "B", band: "Mahalliy OAK maqola", date: "2026-11-24", status: "Tasdiqlandi" }] },
    lms: lms([topic(1, "review", true)], 1),
    open_lessons: [{ date: "2026-12-10", para: "3", status: "Tasdiqlangan", written: true }],
  };
  const manual = [{ period: "2026-12", item: T.lms }, { period: "2026-12", item: T.nb }];
  const got = (m, progress = []) => Ustama.effectiveMarks(data, m, progress, "2026-12", "2026-12-13").filter((x) => x.period === "2026-12").map((x) => x.item).sort();
  // the article of November covers December; the LMS waits for approval; the open lesson lacks its Telegram stage
  assert.deepEqual(got(manual), [T.article, T.nb].sort());
  assert.deepEqual(got(manual, [{ period: "2026-12", item: T.open, step: 7 }]), [T.article, T.nb, T.open].sort());
  data.lms = lms([topic(1, "approved", true)], 1);
  assert.deepEqual(got([]), [T.article, T.lms].sort());
  // the mentor item cannot be put aside: its old skip mark does not take it out of the open items
  const open = Ustama.ustamaOpen(data, Ustama.effectiveMarks(data, [], [], "2026-12", "2026-12-13"), "2026-12",
    [{ period: "2026-12", item: T.mentor, step: Rules.SKIPPED }, { period: "2026-12", item: T.nb, step: Rules.SKIPPED }], "2026-12-13");
  assert.deepEqual(open, { count: 2, points: 10, days: 7 });   // the open lesson and the mentor lessons
});
