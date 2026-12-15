"use strict";
// Ilmiy KPI: what it takes to reach the green threshold, mixing bands within their caps. The site lists
// one kind of work at a time, and most of them cannot get there alone because of the caps.
(function (root) {
  const num = (v) => { const m = String(v ?? "").replace(",", ".").match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
  // Scopus: 20 × the quartile's share; sole authorship
  const SCOPUS = [["Q4", 5], ["Q3", 10], ["Q2", 15], ["Q1", 20]];
  const isMoney = (b) => /xo.jalik/i.test(b.name);
  const isScopus = (b) => /scopus/i.test(b.name);

  const round2 = (v) => Math.round(v * 100) / 100;

  // where an uploaded work stands: "approved", "rejected", or "review" (not checked yet, so in no band's
  // count). Paper.State in internal/oxu/changes.go has the same rule.
  function paperState(status) {
    const s = status || "";
    return /\brad\b|qaytar|tasdiqlanma/i.test(s) ? "rejected" : /tasdiqlan/i.test(s) ? "approved" : "review";
  }

  // whose score a band goes to, by the regulation's "Hisoblash toifasi" (4.1, docs/ilmiy-kpi.md): only patents
  // and grants are the department's. The site files the three kinds of books (Str. D) under the department,
  // which the owner holds to be its mistake; its word counts only for a band the regulation does not name.
  const siteOwner = (b) => (b.str ? (/^[CD]$/.test(b.str) ? "dept" : "self") : /kafedra hisobiga/i.test(b.name) ? "dept" : "self");
  const ownerOf = (b) => (/patent|g[ʻʼ'`‘’]?rant/i.test(b.name) ? "dept"
    : /OAK|tezis|DGU|monografiya|darslik|qo.llanma|xo.jalik|scopus|himoya/i.test(b.name) ? "self" : siteOwner(b));
  const isBook = (name) => /monografiya|darslik|qo.llanma/i.test(name);
  const bandTitle = (name) => (name || "").replace(/\s*kafedra hisobiga\s*$/i, "");
  const plain = (x) => (x || "").toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/\s+/g, " ").trim();
  const bandKey = (name) => plain(bandTitle(name).replace(/\([^)]*\)/g, " "));
  const sameBand = (a, b) => { const x = bandKey(a), y = bandKey(b); return !!x && !!y && (x.startsWith(y) || y.startsWith(x)); };

  // the whole picture: each band with whose it is, what is approved, under review and rejected, and the
  // points the works under review can still bring to the teacher's K, sole authorship, within the cap
  function overview(kpi) {
    if (!kpi) return null;
    const papers = (kpi.papers || []).map((p) => ({ ...p, state: paperState(p.status) }));
    const rows = (kpi.bands || []).map((b) => {
      const inBand = (st) => papers.filter((p) => p.state === st && sameBand(p.band, b.name)).length;
      const cap = num(b.limit), score = num(b.score) || 0, weight = num(b.weight) || 0, owner = ownerOf(b), review = inBand("review");
      const room = cap === null ? null : Math.max(0, round2(cap - score));
      // a Scopus paper's points hang on its quartile, a contract's on its sum: unknown until approved
      const unknown = isScopus(b) || isMoney(b);
      const pending = owner === "dept" || unknown ? 0 : round2(Math.min(review * weight, room ?? Infinity));
      return { band: b, title: bandTitle(b.name), owner, misfiled: owner === "self" && siteOwner(b) === "dept", count: num(b.count) || 0, min: num(b.min) || 0, weight, score, cap, room, review, rejected: inBand("rejected"), pending, unknown: owner === "self" && unknown ? review : 0 };
    });
    const own = rows.filter((r) => r.owner === "self"), sum = (list, f) => round2(list.reduce((n, r) => n + r[f], 0));
    const total = (st) => papers.filter((p) => p.state === st).length;
    // one result goes up once, to its own band (the regulation, 11.2)
    const twice = papers.filter((p, i) => papers.findIndex((q) => plain(q.title) === plain(p.title)) === i &&
      papers.some((q) => q.state !== "rejected" && p.state !== "rejected" && plain(q.title) === plain(p.title) && !sameBand(q.band, p.band))).map((p) => p.title);
    return { k: num(kpi.k) ?? sum(own, "score"), threshold: num(kpi.threshold), rows, papers, twice,
      approved: total("approved"), review: total("review"), rejected: total("rejected"), pending: sum(own, "pending"), unknown: sum(own, "unknown") };
  }

  // bands still open in the teacher's own K: capped with room left after what is under review,
  // by the fewest works per point
  function openBands(kpi) {
    return overview(kpi).rows.filter((r) => r.owner === "self").map((r) => {
      const room = r.room === null ? 0 : round2(r.room - r.pending);
      return { name: r.band.name, weight: r.weight, room, units: r.weight ? Math.ceil(room / r.weight - 1e-9) : 0, money: isMoney(r.band) };
    }).filter((b) => b.room > 0 && b.weight > 0).sort((a, b) => b.weight - a.weight);
  }

  function greenPlan(kpi) {
    if (!kpi) return null;
    const k = num(kpi.k), threshold = num(kpi.threshold);
    if (k === null || threshold === null) return null;
    const gap = Math.max(0, round2(threshold - k)), pending = overview(kpi).pending;
    const toFind = Math.max(0, round2(gap - pending));   // what is under review is not asked for again
    const bands = openBands(kpi), capped = bands.filter((b) => !b.money), money = bands.find((b) => b.money) || null;
    const scopusOpen = (kpi.bands || []).some((b) => isScopus(b) && b.str === "B");
    // the smallest sole-author Scopus paper that covers a number of points
    const scopusFor = (pts) => (scopusOpen ? (SCOPUS.find(([, p]) => p >= pts - 1e-9) || null) : null);

    const paths = [];
    if (toFind > 0) {
      const fill = (list) => {
        const take = [];
        let left = toFind;
        for (const b of list) {
          if (left <= 0) break;
          const units = Math.ceil(Math.min(b.room, left) / b.weight - 1e-9), points = Math.min(b.room, units * b.weight);
          take.push({ name: b.name, units, points });
          left = round2(left - points);
        }
        return { take, left, points: round2(take.reduce((n, x) => n + x.points, 0)) };
      };
      // 1) the lighter capped bands first, the strongest first; a Scopus paper for what they cannot give,
      // or books instead of it
      const light = fill(capped.filter((b) => !isBook(b.name)));
      if (light.left <= 0) paths.push({ kind: "capped", items: light.take, points: light.points });
      else {
        const s = scopusFor(light.left);
        if (s) paths.push({ kind: "mixed", items: [...light.take, { name: "Scopus maqola " + s[0] + " (yakka mualliflikda)", units: 1, points: s[1] }], points: light.points + s[1] });
        const all = fill(capped);
        if (all.left <= 0) paths.push({ kind: "books", items: all.take, points: all.points });
      }
      // 2) one Scopus paper alone
      const solo = scopusFor(toFind);
      if (solo) paths.push({ kind: "scopus", items: [{ name: "Scopus maqola " + solo[0] + " (yakka mualliflikda)", units: 1, points: solo[1] }], points: solo[1] });
    }
    return { k, threshold, gap, pending, left: toFind, half: Math.round(threshold * 50) / 100, bands, plainRoom: capped.reduce((n, b) => n + b.room, 0), money, paths };
  }

  const KpiPlan = { greenPlan, openBands, overview, paperState, ownerOf, bandTitle };
  if (typeof module !== "undefined" && module.exports) module.exports = KpiPlan; else root.KpiPlan = KpiPlan;
})(typeof self !== "undefined" ? self : this);
