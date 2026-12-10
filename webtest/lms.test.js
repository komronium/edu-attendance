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
