"use strict";
// Open lessons as the site's "Ochiq, sayyor, binar dars e'loni" list shows them: which one still waits
// for its report, and how far the month's bonus item "Ochiq dars" has got without ticking it by hand.
(function (root) {

  // a lesson the site approved whose time has passed; `over` says whether today's para has ended
  function isHeld(o, t, over) {
    if (!o || !/tasdiq/i.test(o.status || "")) return false;
    return o.date < t || (o.date === t && (over ? over(o) : false));
  }

  const newestFirst = (a, b) => (b.date || "").localeCompare(a.date || "") || (Number(b.para) || 0) - (Number(a.para) || 0);

  // only the latest open lesson of this month needs a report: the bonus asks for it this month only, and
  // an earlier month's bonus is settled. The newest held one, if its report is not written yet
  function reportDue(list, t, over) {
    const last = (list || []).filter((o) => (o.date || "").startsWith(t.slice(0, 7)) && isHeld(o, t, over)).sort(newestFirst)[0];
    return last && !last.written ? last : null;
  }

  // what a stage of the bonus item means, read from its name; null when only the teacher can know it
  function stageKind(name) {
    const n = name || "";
    if (/telegram|instagram|guruhga/i.test(n)) return null;
    if (/bayonnoma|imzo|tizimga|yuklan|yukla/i.test(n)) return "report";   // the heads sign before the upload
    if (/o.tildi|o.tkazildi|o.tdi/i.test(n)) return "held";
    if (/rejalash|e.lon/i.test(n)) return "announced";
    return null;
  }

  const isOpenLessonItem = (title) => /ochiq dars/i.test(title || "") && !/jarima/i.test(title || "");

  // the item's stages for the month, each on its own: done[n] if the teacher ticked it (bit n of `bits`) or the
  // site shows it (auto[n]: the lesson announced, held, its report written). The site fills only the stages it
  // shows: the others are done in any order, and a later one says nothing about the ones before it.
  function openLessonStages(steps, bits, list, month, t, over) {
    const mine = (list || []).filter((o) => (o.date || "").startsWith(month) && !/rad|bekor/i.test(o.status || ""));
    const held = mine.filter((o) => isHeld(o, t, over));
    const has = { announced: mine.length > 0, held: held.length > 0, report: held.some((o) => o.written) };
    const auto = (steps || []).map((s) => !!has[stageKind(s)]);
    const done = auto.map((a, n) => a || !!((bits || 0) & (1 << n)));
    return { done, auto, count: done.filter(Boolean).length };
  }

  const OpenLessons = { isHeld, reportDue, stageKind, isOpenLessonItem, openLessonStages };
  if (typeof module !== "undefined" && module.exports) module.exports = OpenLessons; else root.OpenLessons = OpenLessons;
})(typeof self !== "undefined" ? self : this);
