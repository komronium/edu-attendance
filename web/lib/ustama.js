"use strict";
// The monthly bonus: which of the month's items are still open, and the month's figure.
(function (root) {
  const Dates = root.Dates || require("./dates.js");
  const Rules = root.Rules || require("./rules.js");
  const OpenLessons = root.OpenLessons || require("./openlessons.js");
  const Lms = root.Lms || require("./lms.js");
  const { periodKey } = Dates;
  const { GRADED_BY_OTHERS, SKIPPED, itemKind, defaultSteps } = Rules;

  // the month's items are due by the 20th of the month (the owner's rule, not the site's); after the 20th the
  // days are negative: the month's deadline has passed and its open items wait for the next month's list
  const DUE_DAY = 20;
  const ustamaDue = (t) => t.slice(0, 8) + String(DUE_DAY);
  const daysToDue = (t) => DUE_DAY - Number(t.slice(8, 10));

  // the month's own items that are neither ticked nor graded yet, and the days left to finish them (by the 20th)
  function ustamaOpen(data, marks, month, progress, t) {
    const periods = (data && data.periods) || [];
    const sitePeriod = periods.find((p) => periodKey(p.label) === month), template = sitePeriod || periods[periods.length - 1];
    const ticked = new Set(marks.filter((m) => m.period === month).map((m) => m.item));
    // the mentor lessons can always be held: an old "cannot be done" mark does not put them aside
    const skipped = new Set((progress || []).filter((p) => p.period === month && p.step === SKIPPED && itemKind(p.item) !== "mentor").map((p) => p.item));
    const open = ((template && template.items) || []).filter((i) => Number(i.max) > 0 && !GRADED_BY_OTHERS.test(i.title) && !ticked.has(i.title) && !skipped.has(i.title) && !(sitePeriod && i.graded > 0));
    return { count: open.length, points: open.reduce((n, i) => n + Number(i.max), 0), days: daysToDue(t) };
  }

  // the month's figure as the Ustama page heads it: approved by the site once it has opened the month, else what the ticked items would bring
  function ustamaFigure(data, marks, month) {
    const periods = (data && data.periods) || [];
    const sitePeriod = periods.find((p) => periodKey(p.label) === month), template = sitePeriod || periods[periods.length - 1];
    const items = (template && template.items) || [];
    const ticked = new Set(marks.filter((m) => m.period === month).map((m) => m.item));
    const pending = items.filter((i) => Number(i.max) > 0 && !GRADED_BY_OTHERS.test(i.title) && ticked.has(i.title) && !(sitePeriod && i.graded > 0)).reduce((n, i) => n + Number(i.max), 0);
    const approved = sitePeriod ? items.reduce((n, i) => n + (Number(i.value) || 0), 0) : 0;
    return { onSite: !!sitePeriod, known: items.length > 0, approved, pending, value: sitePeriod ? approved : pending };
  }

  // the mentor item's progress is a pair of flags, one per group in MENTOR_GROUPS (bit 0 the first group):
  // the groups are held in any order. At least one held keeps off the -5% fine; the bonus wants both.
  function mentorState(step) {
    const bits = step > 0 ? step : 0;
    const held = Rules.MENTOR_GROUPS.map((_, n) => !!(bits & (1 << n)));
    const count = held.filter(Boolean).length;
    return { held, count, risk: count === 0 };
  }
  const mentorToggle = (step, n) => (step > 0 ? step : 0) ^ (1 << n);

  // an item's ticked stages as bits (bit n is stage n), from its progress row, of its n stages. Each stage is
  // ticked on its own (`stages`); a row saved before that has only `step`, and its first `step` stages are
  // the ticked ones, so 4/7 stays 4/7
  function stageBits(row, n) {
    if (!row) return 0;
    if (row.stages !== undefined && row.stages !== null) return row.stages;
    return row.step > 0 ? (1 << Math.min(row.step, n)) - 1 : 0;
  }
  const stageToggle = (bits, n) => (bits || 0) ^ (1 << n);
  const bitsOn = (bits) => { let c = 0; for (let b = bits || 0; b; b &= b - 1) c++; return c; };

  const nextMonth = (key) => { const [y, m] = key.split("-").map(Number); return m === 12 ? (y + 1) + "-01" : y + "-" + String(m + 1).padStart(2, "0"); };

  // the local OAK article on the site that counts for the month: one uploaded in it or in the month before;
  // `next` is the first month it no longer covers
  function articleCover(papers, month) {
    const found = (papers || []).filter((p) => /mahalliy\s+OAK\s+maqola/i.test(p.band || "") && p.date)
      .filter((p) => p.date.slice(0, 7) === month || nextMonth(p.date.slice(0, 7)) === month)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!found) return null;
    const from = found.date.slice(0, 7);
    return { title: found.title, date: found.date, from, next: nextMonth(nextMonth(from)) };
  }

  // the month's ticks as the rules read them: the site settles the open lesson (all its stages), the article
  // (one of this month or the last) and the LMS item (approved for the semester). The LMS item is the site's
  // alone: a tick of the teacher's does not count for it. `over` says whether an open lesson's para has ended.
  function effectiveMarks(data, marks, progress, month, t, over) {
    const items = ((data && data.periods) || []).flatMap((p) => p.items || []).map((i) => i.title);
    const titles = (kind) => [...new Set(items.filter((x) => itemKind(x) === kind))];
    const out = (marks || []).filter((m) => !(m.period === month && itemKind(m.item) === "lms"));
    const ticked = new Set(out.filter((m) => m.period === month).map((m) => m.item));
    const add = (item) => { if (!ticked.has(item)) { ticked.add(item); out.push({ period: month, item, site: true }); } };
    for (const title of titles("open")) {
      const reached = (progress || []).find((p) => p.period === month && p.item === title);
      if (reached && reached.step === SKIPPED) continue;
      const steps = defaultSteps(title);
      if (OpenLessons.openLessonStages(steps, stageBits(reached, steps.length), data && data.open_lessons, month, t, over).count === steps.length) add(title);
    }
    if (articleCover(data && data.kpi && data.kpi.papers, month)) titles("article").forEach(add);
    if (month === t.slice(0, 7) && Lms.lmsBonus(data && data.lms, t).state === "approved") titles("lms").forEach(add);
    return out;
  }

  const Ustama = { DUE_DAY, ustamaDue, daysToDue, ustamaOpen, ustamaFigure, mentorState, mentorToggle, stageBits, stageToggle, bitsOn, nextMonth, articleCover, effectiveMarks };
  if (typeof module !== "undefined" && module.exports) module.exports = Ustama; else root.Ustama = Ustama;
})(typeof self !== "undefined" ? self : this);
