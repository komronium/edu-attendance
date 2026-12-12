"use strict";
// The owner's course and the rules that read meaning out of the site's names. Hard-coding what is
// true only for the owner is accepted (PRODUCT.md); it is kept here, in one place.
(function (root) {

  // the course group's fixed classes: Monday-Thursday, timetable paras 3 and 4.
  // The lessons table stores them as para 1 and 2 of the day, so slotOf maps stored para -> timetable para.
  const COURSE = { subject: "Algoritmlash", type: "Amaliy", group: "2-ATT-25", planHours: 200 /* estimate: the group is not in the site's load */, days: [1, 2, 3, 4], slotOf: { 1: 3, 2: 4 }, room: "K4 / 309" };

  const HOURS_PER_PARA = 2;    // checked against the site: 8 lessons = a 16-hour line

  // the load spells some subjects "Name(Other name)" while the schedule uses the name in brackets
  function canonSubject(name) { const m = /\(([^()]+)\)\s*$/.exec(name || ""); return (m ? m[1] : name || "").trim(); }

  // "4-o'quv bino, 306-informatika xonasi" -> "K4 / 306"
  function fmtRoom(r) { const m = /^(\d+)-o.quv bino,\s*([\d/]+)/.exec(r || ""); return m ? "K" + m[1] + " / " + m[2] : r || ""; }

  function fmtType(t) { return /amaliy/i.test(t) ? "Amaliy" : /ma.ruza/i.test(t) ? "Ma'ruza" : t || ""; }

  // part-time (sirtqi) groups, named S1-KT-22, SM7-KT-22 and so on, study in a session of a few weeks, not the whole semester
  const isSirtqi = (group) => {
    const parts = (group || "").split(/,\s*/).map((g) => g.trim()).filter(Boolean);
    return parts.length > 0 && parts.every((g) => /^S[A-Z]?\d/i.test(g));
  };

  const normTitle = (t) => (t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  function sameWork(a, b) {
    const x = normTitle(a), y = normTitle(b);
    return x === y || (Math.min(x.length, y.length) >= 15 && (x.includes(y) || y.includes(x)));
  }

  // names compared the way they are typed: no case, no apostrophe variants
  const plainName = (x) => x.toLowerCase().replace(/[ʻʼ'`‘’]/g, "").trim();

  // stages a work goes through before it can be uploaded; editable per item
  function workSteps(band) {
    if (/patent|dgu/i.test(band)) return ["Hujjatlar tayyorlandi", "Topshirildi", "Guvohnoma olindi"];
    if (/monografiya|darslik|qo.llanma/i.test(band)) return ["Yozildi", "Taqrizdan o'tdi", "Chop etildi"];
    if (/maqola|tezis|anjuman/i.test(band)) return ["Yozildi", "Topshirildi", "Qabul qilindi", "Chop etildi"];
    return ["Boshlandi", "Tayyor"];
  }

  // the owner's own items, matched by name: NB is the students' retakes of missed classes (qayta o'zlashtirish),
  // and "Xorijiy OTM metodlari" is the open lesson's video on Instagram. Checked before the general names below.
  const isNbItem = (title) => /\bNB\b|qayta o.zlashtir/i.test(title || "");
  const isForeignItem = (title) => /xorijiy/i.test(title || "");

  // starting stages, in the owner's words; each item's list can be edited on the page. The open lesson's
  // "O'tildi", "Bayonnoma" and "Tizimga yuklandi" stages tick themselves from the site's open lessons.
  function defaultSteps(title) {
    if (/maqola/i.test(title)) return ["Yozildi", "Topshirildi", "Tizimga yuklandi"];
    if (/ochiq dars/i.test(title)) return ["Rejalashtirildi", "O'tildi: kuzatuvchi o'qituvchi kirdi, videoga olindi", "Bayonnoma yozildi", "Mudirlar imzoladi", "Tizimga yuklandi", "Lavhalar yozuv bilan Telegram guruhiga tashlandi"];
    if (isForeignItem(title)) return ["Ochiq dars videosi montaj qilindi", "Kafedra mas'uliga berildi", "Instagramga qo'yildi, havola olindi", "4000+ ko'rish yig'ildi", "Havola Google Sheets'ga qo'shildi"];
    if (isNbItem(title)) return ["Talabalar NB ni daftarda topshirdi", "Maxsus jadval (sheets) to'ldirildi", "Rahbariyatga topshirildi"];
    if (/kontent/i.test(title)) return ["Tayyorlandi", "Tizimga yuklandi"];
    if (/metod/i.test(title)) return ["Tayyorlandi", "Joriy etildi", "Joylashtirildi"];
    if (/shogird|shogirt/i.test(title)) return ["Rejalashtirildi", "Bajarildi", "Tizimga yuklandi"];
    return [];
  }

  // one line under an item on the Ustama page: what the owner said it takes; "" for the rest
  function itemNote(title) {
    if (/ochiq dars/i.test(title)) return "Oyiga 1 ta ochiq dars yetadi.";
    if (isForeignItem(title)) return "O'sha ochiq dars videosidan. Havola qo'shilgach, universitet ko'rib chiqadi.";
    if (isNbItem(title)) return "Jadvalni muddatga yaqin to'ldiring: shu kungacha yana NB kelishi mumkin.";
    return "";
  }

  // graded by others at the end of the month: nothing the teacher can tick
  const GRADED_BY_OTHERS = /ma.suliyati|moddiy texnik|rektor ustamasi/i;

  const SKIPPED = -1;   // a progress value: the item cannot be done this month

  const Rules = { COURSE, HOURS_PER_PARA, canonSubject, fmtRoom, fmtType, isSirtqi, normTitle, sameWork, plainName, workSteps, defaultSteps, isNbItem, isForeignItem, itemNote, GRADED_BY_OTHERS, SKIPPED };
  if (typeof module !== "undefined" && module.exports) module.exports = Rules; else root.Rules = Rules;
})(typeof self !== "undefined" ? self : this);
