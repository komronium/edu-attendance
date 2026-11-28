"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Q = require("../web/lib/questions.js");

const LIVE_TOPICS = [
  "Python dasturlash tiliga kirish va dasturlash muhiti",
  "Python tilida sodda dasturlar tuzish",
  "O‘zgaruvchilar va ma’lumot turlari",
  "Ma’lumotlarni kiritish va chiqarish",
  "Taqqoslash amallari va shart operatori",
  "Ko‘p tarmoqli shart operatori",
  "Mantiqiy amallar va murakkab shartlar",
  "Tarmoqlanuvchi algoritmlarni tuzish",
  "for sikli va range() funksiyasi",
  "range() funksiyasining parametrlari",
  "Siklik algoritmlarda yig‘indini hisoblash",
  "Shartli siklik hisoblash algoritmlari",
  "Siklik algoritmlarda sanash",
  "n ta sonni kiritish va qayta ishlash",
  "Siklik algoritmlarni mustahkamlash",
  "Algoritmik masalalarni yechish va tahlil qilish",
  "Eng katta va eng kichik qiymatni aniqlash algoritmlari",
  "Bayroq usuli yordamida shartni tekshirish",
  "Sonning bo‘luvchilari va tub sonlarni aniqlash",
  "while sikl operatori",
  "while sikli yordamida hisoblash algoritmlari",
  "while sikliga doir algoritmik masalalar",
  "Sonning raqamlari bilan ishlash algoritmlari",
  "while siklida ma’lumotlarni ketma-ket kiritish va qayta ishlash",
  "Ichma-ich sikllar va ularning tuzilmasi",
  "Ichma-ich sikllar yordamida shakllar hosil qilish",
  "Qidirish algoritmlari: bayroq usuli va break operatori",
  "Satr belgilarini sikl yordamida tahlil qilish",
  "Sonlarga doir kompleks masalalar",
  "Satrlarga doir algoritmik masalalar",
  "Ro‘yxatlar va elementlarga indeks orqali murojaat",
  "Ro‘yxat elementlarini o‘zgartirish va sikl yordamida qayta ishlash",
  "Ro‘yxat metodlari va o‘rnatilgan funksiyalar",
  "Ro‘yxat elementlarini indekslar orqali qayta ishlash va saralash",
  "Ro‘yxatni kiritish va hosil qilish usullari",
  "Ro‘yxatlarga doir amaliy masalalar",
  "Satrlar: indekslash va kesmalar",
  "Satr metodlari",
  "Satrlarni ajratish va qidirish metodlari",
  "Satrlarni tekshirish metodlari",
  "Satrlarni formatlab chiqarish",
  "Satrlarga doir amaliy masalalar",
  "Satrli ma’lumotlarni qayta ishlash",
  "Qidirish algoritmlari va so‘zlar bilan ishlash",
  "Chiqarishni sozlash va ro‘yxatdan element o‘chirish",
  "To‘plamlar (set)",
  "Lug‘atlar (dict)",
  "Ma’lumotlar tuzilmalariga doir amaliy mashg‘ulot",
  "Ma’lumotlar tuzilmalariga doir amaliy masalalar",
  "Funksiyalarni e’lon qilish va parametrlar",
  "Funksiyadan qiymat qaytarish: return operatori",
  "Lokal o‘zgaruvchilar va funksiyani siklda chaqirish",
  "Standart qiymatli parametrlar",
  "math moduli: matematik funksiyalar",
  "random moduli: tasodifiy sonlarni hosil qilish",
  "Funksiyalar va modullarni mustahkamlash",
  "Funksiyalar va modullarga doir amaliy masalalar",
  "MS Word matn muharririda hujjat yaratish va matnni formatlash",
  "MS Wordda xatboshilarni formatlash va ro'yxatlar bilan ishlash",
  "MS Wordda jadvallar bilan ishlash",
  "MS Wordda grafik obyektlar va blok-sxemalar bilan ishlash",
  "MS Wordda grafik obyektlar bilan ishlash",
  "MS Wordd sahifa parametrlari va rasmlar bilan ishlash",
  "MS Wordda matnli hujjatlarni kompleks rasmiylashtirish",
  "Contest Next Round",
  "MS PowerPointda taqdimot yaratish va slaydlararo o’tishlar",
  "MS PowerPointda obyektlarni animatsiyalash",
  "MS PowerPointda giperhavolalar va boshqaruv tugmalari",
  "MS PowerPointda triggerlar yordamida interaktiv test yaratish",
  "MS Power Pointda trigger bilan ishlash",
  "excel 1",
  "excel 2",
  "MS Excelda ma'lumotlarni saralash va filtrlash",
  "MS Excelda diagrammalar bilan ishlash",
];

const DEMO_TOPICS = [
  "Kirish. Kurs maqsadi",
  "O'zgaruvchilar va turlar",
  "Shart operatorlari",
  "Sikllar",
  "Funksiyalar",
  "Ro'yxatlar va lug'atlar",
  "Fayllar bilan ishlash",
  "Xatolarni ushlash",
  "Rekursiya",
  "Saralash algoritmlari",
  "Qidiruv algoritmlari",
  "Yakuniy loyiha",
];

test("normTopic folds apostrophes consistently", () => {
  const variants = [
    "O'zgaruvchilar va ma'lumot turlari",
    "O‘zgaruvchilar va ma’lumot turlari",
    "Oʻzgaruvchilar va maʼlumot turlari",
    "O`zgaruvchilar va ma`lumot turlari",
  ];
  const expected = "ozgaruvchilar va malumot turlari";
  for (const v of variants) {
    assert.equal(Q.normTopic(v), expected);
    assert.equal(Q.topicKey(v, 9), expected);
  }
});

test("every live production and demo topic resolves to a dedicated entry", () => {
  for (const topic of [...LIVE_TOPICS, ...DEMO_TOPICS]) {
    const res = Q.resolve(topic, 1, {});
    assert.equal(res.fallback, false, "fallback for topic: " + topic);
    assert.equal(res.empty, false, "empty for topic: " + topic);
    assert.ok(res.oral.length >= 4, "need >=4 oral questions for " + topic);
    assert.ok(res.tasks.length >= 3, "need >=3 tasks for " + topic);
  }
});

test("Word lists and PowerPoint spacing disambiguate cleanly from Python topics", () => {
  assert.equal(Q.resolve("MS Wordda xatboshilarni formatlash va ro'yxatlar bilan ishlash", 64, {}).bankId, "word-lists");
  assert.equal(Q.resolve("MS Power Pointda trigger bilan ishlash", 75, {}).bankId, "ppt-trigger");
  assert.equal(Q.resolve("for sikli va range() funksiyasi", 9, {}).bankId, "py-for-range");
  assert.equal(Q.resolve("Lokal o‘zgaruvchilar va funksiyani siklda chaqirish", 57, {}).bankId, "py-local-loop");
  assert.equal(Q.resolve("while sikli yordamida hisoblash algoritmlari", 21, {}).bankId, "py-while");
  assert.equal(Q.resolve("Satrlarga doir algoritmik masalalar", 30, {}).bankId, "py-strings");
});

test("empty, unknown, custom override and pick() work accurately", () => {
  const empty = Q.resolve("", 77, {});
  assert.equal(empty.key, "session:77");
  assert.equal(empty.empty, true);
  assert.equal(empty.fallback, true);
  assert.ok(empty.oral.length >= 2 && empty.tasks.length >= 2);

  const unk = Q.resolve("Kvant hisoblash asoslari", 99, {});
  assert.equal(unk.fallback, true);
  assert.equal(unk.empty, false);
  assert.match(unk.oral[0], /Kvant hisoblash asoslari/);

  const customKey = Q.topicKey("while sikl operatori", 20);
  const custom = Q.resolve("while sikl operatori", 20, {
    [customKey]: { oral: ["Custom oral 1"], tasks: ["Custom task 1"] },
  });
  assert.equal(custom.custom, true);
  assert.deepEqual(custom.oral, ["Custom oral 1"]);
  assert.deepEqual(custom.tasks, ["Custom task 1"]);

  const pool = Q.resolve("Sikllar", 4, {});
  const p1 = Q.pick(pool, 10, 0, 2, 2);
  const p2 = Q.pick(pool, 10, 1, 2, 2);
  const pOther = Q.pick(pool, 11, 0, 2, 2);
  assert.equal(p1.oral.length, 2);
  assert.equal(p1.tasks.length, 2);
  assert.equal(p1.hasMore, true);
  assert.notDeepEqual([...p1.oral, ...p1.tasks], [...p2.oral, ...p2.tasks], "offset changes selection");
  assert.notDeepEqual(p1.oral, pOther.oral, "seed changes oral selection");
  assert.notDeepEqual(p1.tasks, pOther.tasks, "seed changes task selection");
});
