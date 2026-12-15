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

// works as the site listed them on 2026-12-15: uploaded ones wait for a check and are in no band's count
const papers = [
  { title: "MCP xavfsizligi", band: "Xalqaro anjuman tezisi", status: "Yuklandi" },
  { title: "Temir yo‘l", band: "Xalqaro anjuman tezisi", status: "Yuklandi" },
  { title: "TEMIR YO'L", band: "Respublika anjumani tezisi", status: "Yuklandi" },
  { title: "Uchinchi", band: "Xalqaro anjuman tezisi", status: "Yuklandi" },
  { title: "Phishing", band: "Mahalliy OAK maqola", status: "Tasdiqlandi" },
  { title: "Kitob", band: "Monografiya", status: "Yuklandi" },
  { title: "Eski", band: "Patent", status: "Rad etildi" },
];
const live = { ...kpi, papers, bands: kpi.bands.map((b) => (b.name === "Monografiya" ? { ...b, name: "Monografiya kafedra hisobiga" } : b)) };

test("a work's state: only a real approval is one", () => {
  for (const s of ["Tasdiqlandi", "Tasdiqlangan"]) assert.equal(KpiPlan.paperState(s), "approved", s);
  for (const s of ["Rad etildi", "Qaytarildi", "Tasdiqlanmadi", "Tasdiqlanmagan"]) assert.equal(KpiPlan.paperState(s), "rejected", s);
  for (const s of ["Yuklandi", "Ko'rib chiqilmoqda", "Tasdiqlash kutilmoqda", "", undefined]) assert.equal(KpiPlan.paperState(s), "review", String(s));
});

test("each band is the teacher's own or the department's, as the site counts it", () => {
  const own = (name, str) => KpiPlan.ownerOf({ name, str });
  assert.deepEqual([own("DGU", "A"), own("Scopus", "B"), own("Patent", "C"), own("Darslik", "D")], ["self", "self", "dept", "dept"]);
  assert.equal(own("Darslik kafedra hisobiga"), "dept", "a snapshot without the Str. column");
  assert.equal(KpiPlan.bandTitle("Mahalliy (davlat) g'rant kafedra hisobiga"), "Mahalliy (davlat) g'rant");
});

test("the overview counts works under review by band, and their points within the caps", () => {
  const o = KpiPlan.overview(live), row = (re) => o.rows.find((r) => re.test(r.title));
  assert.deepEqual([o.k, o.threshold, o.approved, o.review, o.rejected], [2, 17, 1, 5, 1]);
  assert.deepEqual([row(/Xalqaro anjuman/).review, row(/Xalqaro anjuman/).pending], [3, 2], "three uploaded, the cap is 2");
  assert.equal(row(/Respublika/).pending, 0.5);
  assert.equal(o.pending, 2.5, "the department's monograph adds nothing to the teacher's K");
  assert.equal(row(/Monografiya/).review, 1, "a band is matched without the site's 'kafedra hisobiga'");
  assert.equal(row(/Patent/).rejected, 1);
  assert.deepEqual([row(/Mahalliy OAK/).cap, row(/Mahalliy OAK/).room], [2, 0], "a full cap reads \"to'ldi (2)\"");
  assert.deepEqual(o.twice, ["Temir yo‘l"], "one result uploaded to two bands");
  assert.equal(KpiPlan.overview({ bands: kpi.bands }).k, 2, "without the site's K the own bands are added up");
  assert.equal(KpiPlan.overview(null), null);
});

test("points that cannot be known are not promised", () => {
  const o = KpiPlan.overview({ ...kpi, papers: [{ title: "a", band: "Scopus maqola", status: "Yuklandi" }, { title: "b", band: "Xo'jalik shartnomasi", status: "Yuklandi" }] });
  assert.equal(o.pending, 0);
  assert.equal(o.unknown, 2);
});

test("the green plan does not ask again for what is already under review", () => {
  const p = KpiPlan.greenPlan(live);
  assert.deepEqual([p.gap, p.pending, p.left], [15, 2.5, 12.5]);
  assert.ok(!p.paths.some((x) => x.items.some((i) => /tezis/.test(i.name))));
});
