"use strict";
// Ilmiy KPI: what it takes to reach the green threshold, mixing bands within their caps. The site lists
// one kind of work at a time, and most of them cannot get there alone because of the caps.
(function (root) {
  const num = (v) => { const m = String(v ?? "").replace(",", ".").match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
  // Scopus: 20 × the quartile's share; sole authorship
  const SCOPUS = [["Q4", 5], ["Q3", 10], ["Q2", 15], ["Q1", 20]];
  const isMoney = (b) => /xo.jalik/i.test(b.name);
  const isScopus = (b) => /scopus/i.test(b.name);

  // bands still open in the teacher's own K: capped (A) with room left, by the fewest works per point
  function openBands(kpi) {
    return (kpi.bands || []).filter((b) => b.str === "A").map((b) => {
      const cap = num(b.limit), score = num(b.score) || 0, weight = num(b.weight) || 0;
      const room = cap === null ? 0 : Math.max(0, Math.round((cap - score) * 100) / 100);
      return { name: b.name, weight, room, units: weight ? Math.ceil(room / weight - 1e-9) : 0, money: isMoney(b) };
    }).filter((b) => b.room > 0 && b.weight > 0).sort((a, b) => b.weight - a.weight);
  }

  function greenPlan(kpi) {
    if (!kpi) return null;
    const k = num(kpi.k), threshold = num(kpi.threshold);
    if (k === null || threshold === null) return null;
    const gap = Math.max(0, Math.round((threshold - k) * 100) / 100);
    const bands = openBands(kpi), plain = bands.filter((b) => !b.money), money = bands.find((b) => b.money) || null;
    const scopusOpen = (kpi.bands || []).some((b) => isScopus(b) && b.str === "B");
    // the smallest sole-author Scopus paper that covers a number of points
    const scopusFor = (pts) => (scopusOpen ? (SCOPUS.find(([, p]) => p >= pts - 1e-9) || null) : null);

    const paths = [];
    if (gap > 0) {
      // 1) fill the capped bands first, the strongest first; a Scopus paper for what they cannot give
      const take = [];
      let left = gap;
      for (const b of plain) {
        if (left <= 0) break;
        const pts = Math.min(b.room, left), units = Math.ceil(pts / b.weight - 1e-9);
        take.push({ name: b.name, units, points: Math.min(b.room, units * b.weight) });
        left = Math.round((left - Math.min(b.room, units * b.weight)) * 100) / 100;
      }
      if (left <= 0) paths.push({ kind: "capped", items: take, points: take.reduce((n, x) => n + x.points, 0) });
      else {
        const s = scopusFor(left);
        if (s) paths.push({ kind: "mixed", items: [...take, { name: "Scopus maqola " + s[0] + " (yakka mualliflikda)", units: 1, points: s[1] }], points: take.reduce((n, x) => n + x.points, 0) + s[1] });
      }
      // 2) one Scopus paper alone
      const solo = scopusFor(gap);
      if (solo) paths.push({ kind: "scopus", items: [{ name: "Scopus maqola " + solo[0] + " (yakka mualliflikda)", units: 1, points: solo[1] }], points: solo[1] });
    }
    return { k, threshold, gap, half: Math.round(threshold * 50) / 100, bands, plainRoom: plain.reduce((n, b) => n + b.room, 0), money, paths };
  }

  const KpiPlan = { greenPlan, openBands };
  if (typeof module !== "undefined" && module.exports) module.exports = KpiPlan; else root.KpiPlan = KpiPlan;
})(typeof self !== "undefined" ? self : this);
