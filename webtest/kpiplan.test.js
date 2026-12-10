"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const KpiPlan = require("../web/lib/kpiplan.js");

// the owner's cabinet as of December 2026
const kpi = { k: "2.00", threshold: "17.00", bands: [
  { name: "Mahalliy OAK maqola", str: "A", weight: "1", score: "2.00", limit: "to'ldi (2)" },
  { name: "Xorijiy OAK (Scopus'dan tashqari)", str: "A", weight: "3", score: "0.00", limit: "3" },
  { name: "Respublika anjumani tezisi", str: "A", weight: "0.5", score: "0.00", limit: "0.5" },
  { name: "Xalqaro anjuman tezisi", str: "A", weight: "1", score: "0.00", limit: "2" },
  { name: "Patent (IAP, FAP, SAP)", str: "C", weight: "2", score: "0.00", limit: "2" },
  { name: "DGU (EHM uchun dastur va ma'lumotlar bazasi)", str: "A", weight: "2", score: "0.00", limit: "2" },
  { name: "Monografiya", str: "D", weight: "5", score: "0.00", limit: "5" },
  { name: "Xo'jalik shartnomasi (1 mln so'm = 1 ball)", str: "A", weight: "1", score: "0.00", limit: "10" },
  { name: "Scopus maqola (20 x kvartil koeff / mualliflar)", str: "B", weight: "20", score: "0.00", limit: "—" },
] };

test("the green plan fills capped bands first and covers the rest with the smallest Scopus paper", () => {
  const p = KpiPlan.greenPlan(kpi);
  assert.equal(p.gap, 15);
  assert.equal(p.half, 8.5);
  assert.equal(p.plainRoom, 7.5, "a full band and the department's bands give nothing");
  assert.equal(p.money.room, 10);
  const mixed = p.paths.find((x) => x.kind === "mixed");
  assert.deepEqual(mixed.items.map((x) => [x.name.split(" (")[0], x.units, x.points]), [
    ["Xorijiy OAK", 1, 3], ["DGU", 1, 2], ["Xalqaro anjuman tezisi", 2, 2], ["Respublika anjumani tezisi", 1, 0.5], ["Scopus maqola Q3", 1, 10]]);
  assert.deepEqual(p.paths.find((x) => x.kind === "scopus").items[0].name, "Scopus maqola Q2 (yakka mualliflikda)");
});

test("a small gap is covered by capped bands alone, and nothing is planned once green", () => {
  const near = KpiPlan.greenPlan({ ...kpi, k: "13.00" });
  assert.equal(near.paths[0].kind, "capped");
  assert.deepEqual(near.paths[0].items.map((x) => x.units), [1, 1]);   // Xorijiy OAK 3 + DGU 1 of 2 = 4
  assert.equal(KpiPlan.greenPlan({ ...kpi, k: "18.00" }).paths.length, 0);
  assert.equal(KpiPlan.greenPlan({ bands: [] }), null, "without the site's K there is no plan");
});
