"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Lms = require("../web/lib/lms.js");

const lms = {
  pending: "2", unread: "0", requests: "1",
  modules: [
    { id: "1552", state: "faol", plan: "6", topic_list: [
      { n: "1", state: "approved", video: true }, { n: "2", state: "approved", video: false },
      { n: "3", state: "returned", video: false }, { n: "4", state: "draft", video: false }] },
    { id: "1537", state: "draft", plan: "", topic_list: [{ n: "1", state: "draft", video: false }] },
    { id: "9", state: "del", plan: "", topic_list: [{ n: "1", state: "draft", video: false }] },
  ],
};
const videos = [{ module: "1552", topic: "2", state: "sirtqi" }, { module: "1552", topic: "3", state: "yozildi" }, { module: "1537", topic: "2", state: "yozildi" }];

test("a topic's video: the site's first, then the teacher's mark, else to record", () => {
  const m = lms.modules[0];
  assert.equal(Lms.videoState(m, m.topic_list[0], [{ module: "1552", topic: "1", state: "yozildi" }]), "bor");
  assert.equal(Lms.videoState(m, m.topic_list[1], videos), "sirtqi");
  assert.equal(Lms.videoState(m, m.topic_list[3], videos), "yozish");
  assert.equal(Lms.videoState(lms.modules[1], lms.modules[1].topic_list[0], videos), "yozish", "a mark of another topic does not apply");
});

test("a module's summary counts topics planned but not yet made", () => {
  const s = Lms.moduleSummary(lms.modules[0], videos);
  assert.deepEqual(s.count, { bor: 1, yozish: 1, yozildi: 1, sirtqi: 1 });
  assert.equal(s.returned, 1);
  assert.equal(s.unmade, 2);
  assert.equal(s.noPlan, false);
  assert.equal(Lms.moduleSummary(lms.modules[1], videos).noPlan, true);
});

test("LMS tasks: grading and returned topics now, videos and plans later; a deleted module says nothing", () => {
  const tasks = Lms.lmsTasks(lms, videos);
  const text = (icon) => tasks.filter((t) => t[1] === icon).map((t) => t[2]);
  assert.deepEqual(text("alert"), ["LMS: 2 ta topshiriq tekshirilmagan", "LMS: 1 ta mavzu izoh bilan qaytarilgan"]);
  assert.deepEqual(text("clock"), ["LMS: 1 ta yozilish so'rovi", "1 ta video yozilgan, LMS ga yuklanmagan", "2 ta mavzuga video yozish kerak",
    "1 ta video sirtqi moduldan olinishi kerak", "LMS: 2 ta mavzu hali yaratilmagan", "LMS: 1 ta modulda mavzular soni belgilanmagan"]);
  assert.deepEqual(Lms.lmsTasks(null, []), []);
});

test("subjects without a syllabus or a programme are named", () => {
  const subjects = [{ name: "Bulutli", programme: "0", syllabus: "0" }, { name: "Algoritmlar", programme: "1", syllabus: "0" }, { name: "Tayyor", programme: "2", syllabus: "1" }];
  assert.deepEqual(Lms.subjectTasks(subjects).map((t) => t[2]), ["Sillabus yo'q: Bulutli, Algoritmlar", "Fan dasturi yo'q: Bulutli"]);
  assert.deepEqual(Lms.subjectTasks(undefined), []);
});

// ---- the teacher's own topic plans
const plans = [
  { code: "KA1406", form: "kechki", subject: "Kiberxavfsizlik asoslari", topics: [
    { n: "A1", title: "Kiberxavfsizlikning asosiy tushunchalari", video: "sirtqi" }, { n: "A2", title: "Axborot xavfsizligini ta'minlash darajalari", video: "yozildi" },
    { n: "A4", title: "Simmetrik kriptotizimlar", video: "yozish" }] },
  { code: "KA1406", form: "sirtqi", subject: "Kiberxavfsizlik asoslari", topics: [{ n: "A1", title: "Kiberxavfsizlikning asosiy tushunchalari", video: "bor" }] },
];
const subject = "Kiberxavfsizlik asoslari · Aniq fanlar kafedrasi";
const site = (title, topics) => ({ id: "7", title, subject, state: "draft", plan: "", topic_list: topics.map((t, i) => ({ n: String(i + 1), title: t, state: "draft", video: false })) });
const kechki = site("Kiberxavfsizlik asoslari (kechki) K1-ATT-25 4-semestr",
  ["1-mavzu. KIBERXAVFSIZLIKNING asosiy tushunchalari", "2-mavzu: Axborot xavfsizligini ta’minlash  darajalari", "Boshqa mavzu"]);

test("topic names meet without their number, case and apostrophes", () => {
  for (const t of ["1-mavzu. Ta'minlash", "12 - mavzu: TA‘MINLASH", "A3. Taʼminlash", "A3 ta'minlash", "3) Ta'minlash", "2-amaliy mashg'ulot. Ta'minlash"]) assert.equal(Lms.topicKey(t), "taminlash", t);
  assert.equal(Lms.topicKey("3D grafika"), "3d grafika");
  assert.equal(Lms.topicKey("1-mavzu. 3D grafika"), "3d grafika");
});

test("a module's form of study comes from its title", () => {
  assert.equal(Lms.formOf("Fan (S1-ATT-24) (5-semestr)"), "sirtqi");
  assert.equal(Lms.formOf("Fan (SM7-KT-22)"), "sirtqi");
  assert.equal(Lms.formOf("Fan K1-ATT-25 4-semestr"), "kechki");
  assert.equal(Lms.formOf("Fan (2-ATT-25) (4-semestr)"), "kunduzgi");
  assert.equal(Lms.formOf("Fan (Kunduzgi)"), "kunduzgi");
  assert.equal(Lms.formOf("Fan"), "");
});

test("a module's topics take the video of the planned topic of that name and form", () => {
  const st = (m, i, v) => Lms.videoState(m, m.topic_list[i], v || [], plans);
  assert.deepEqual([0, 1, 2].map((i) => st(kechki, i)), ["sirtqi", "yozildi", "yozish"]);
  assert.equal(st(kechki, 0, [{ module: "7", topic: "1", state: "yozish" }]), "yozish", "the teacher's choice on the module wins");
  const unknown = site("Kiberxavfsizlik asoslari", ["Kiberxavfsizlikning asosiy tushunchalari"]);
  assert.equal(st(unknown, 0), "yozish", "no form, no match");
  assert.equal(st({ ...kechki, subject: "Boshqa fan · Kafedra" }, 0), "yozish", "another subject");
  for (const title of ["Kiberxavfsizlik asoslari (K1-ATT-25) (4-semestr)", "Kiberxavfsizlik asoslari K1-ATT-25 4-semestr", kechki.title])
    assert.equal(st({ ...kechki, title, subject: "· Aniq fanlar kafedrasi" }, 0), "sirtqi", "the site names no subject: " + title);
  assert.equal(st({ ...kechki, title: "Kiberxavfsizlik (K1-ATT-25)", subject: "· Kafedra" }, 0), "yozish", "another subject by its title");
  const sirtqi = site("Kiberxavfsizlik asoslari (S1-ATT-24)", ["1-mavzu. Kiberxavfsizlikning asosiy tushunchalari"]);
  assert.equal(st(sirtqi, 0), "yozildi", "made, but not on this module");
  assert.deepEqual(Lms.moduleSummary(kechki, [], plans).count, { bor: 0, yozish: 1, yozildi: 1, sirtqi: 1 });
  assert.ok(Lms.lmsTasks({ modules: [kechki] }, [], plans).some((t) => t[2] === "1 ta mavzuga video yozish kerak"));
});

test("a module's rows: named and numbered as on the site, in the plan's order, then topics outside the plan", () => {
  const rows = (m) => Lms.moduleRows(m, [], plans).map((r) => [r.n, r.title, r.video, !!r.topic]);
  const second = { ...kechki, topic_list: [{ n: "7", title: "Boshqa mavzu" }, { n: "2", title: "2-mavzu. Axborot xavfsizligini ta'minlash darajalari" }] };
  assert.deepEqual(rows(second), [["1", "1-mavzu. Kiberxavfsizlikning asosiy tushunchalari", "sirtqi", false], ["2", "2-mavzu. Axborot xavfsizligini ta'minlash darajalari", "yozildi", true],
    ["3", "3-mavzu. Simmetrik kriptotizimlar", "yozish", false], ["7", "Boshqa mavzu", "yozish", true]]);
  assert.deepEqual(rows({ ...kechki, subject: "Boshqa fan · Kafedra", topic_list: null }), [], "no plan, no topic");
  const last = Lms.moduleRows(second, [], plans)[2];
  assert.deepEqual([last.plan, last.planned], [plans[0], plans[0].topics[2]]);
});

test("a topic with no name, only a number, is not shown or counted", () => {
  const m = { ...kechki, topic_list: [{ n: "1", title: "1", state: "draft", video: false }] };
  assert.deepEqual(Lms.topicsOf(m), []);
  assert.equal(Lms.moduleRows(m, [], plans).length, 3);
  assert.deepEqual(Lms.moduleSummary(m, [{ module: "7", topic: "1", state: "sirtqi" }], plans).count, { bor: 0, yozish: 0, yozildi: 0, sirtqi: 0 });
  assert.ok(!Lms.lmsTasks({ modules: [m] }, [], plans).some((t) => /video/.test(t[2])));
});

test("a module's topic total: the site's count, else the plan's, never less than it has", () => {
  assert.equal(Lms.moduleTotal({ ...kechki, plan: "6" }, plans), 6);
  assert.equal(Lms.moduleTotal({ ...kechki, topic_list: kechki.topic_list.slice(0, 1) }, plans), 3);
  assert.equal(Lms.moduleTotal({ ...kechki, plan: "2" }, plans), 3);
  assert.equal(Lms.moduleTotal({ ...kechki, title: "Fan", topic_list: [] }, plans), 0);
});

test("plans of no live module are told apart", () => {
  assert.deepEqual(Lms.plansWithout({ modules: [kechki] }, plans).map((p) => p.form), ["sirtqi"]);
  assert.deepEqual(Lms.plansWithout({ modules: [{ ...kechki, state: "del" }] }, plans).length, 2);
  assert.deepEqual(Lms.plansWithout(null, plans).length, 2);
});

test("a row of the subject table with no name, or the table's own heading, is not a subject", () => {
  const real = { id: "121", name: "Bulutli", programme: "0", syllabus: "1" };
  const list = [real, { id: "id", name: "Fan nomi", programme: "Fan dastur", syllabus: "Silabus" }, { id: "5", name: " ", programme: "0", syllabus: "0" }];
  assert.deepEqual(Lms.realSubjects(list), [real]);
  assert.deepEqual(Lms.realSubjects(undefined), []);
  assert.deepEqual(Lms.subjectTasks(list), [["#/fanlar", "clock", "Fan dasturi yo'q: Bulutli"]]);
});

test("a plan is typed a topic on a line", () => {
  assert.deepEqual(Lms.parsePlan("A1 Kirish\n\n a3. Tarmoq: asoslar\n7) Parol\nAxborot\n3D grafika"), [{ n: "A1", title: "Kirish" }, { n: "A3", title: "Tarmoq: asoslar" },
    { n: "A7", title: "Parol" }, { n: "A4", title: "Axborot" }, { n: "A5", title: "3D grafika" }]);
});
