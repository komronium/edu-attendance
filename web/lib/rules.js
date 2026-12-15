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

  // an independent-study para (mustaqil ta'lim): the site's lesson type reads "Mustaqil talim" (synced 2026-12-14).
  // No attendance is taken in it and its hours count nowhere, though the site lists it as unsaved. Lesson.Independent in Go says the same.
  const isIndependent = (l) => /mustaqil/i.test((l && l.type) || "");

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
  // a full name typed to confirm: case counts, the kind of apostrophe and the spaces do not. typedName in internal/store/erase.go says the same.
  const typedName = (x) => (x || "").replace(/[ʻʼ`‘’]/g, "'").trim().split(/\s+/).join(" ");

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

  // the two groups that get an extra one-hour mentor (ustoz-shogird) lesson each month: the owner's own
  // course group, then another teacher's
  const MENTOR_GROUPS = ["2-ATT-25", "1-ATT-25"];

  // the monthly bonus items the owner has rules for, by the site's name; the fines that share a word are not them
  function itemKind(title) {
    const t = title || "";
    if (/jarima|yuritilmasligi|o.tkazmaganlik/i.test(t)) return null;
    if (isForeignItem(t)) return "foreign";
    if (/ochiq dars/i.test(t)) return "open";
    if (isNbItem(t)) return "nb";
    if (/\bLMS\b/i.test(t)) return "lms";
    if (/maqola/i.test(t)) return "article";
    if (/shogird|shogirt/i.test(t)) return "mentor";
    return null;
  }

  // the owner's stages for the items above; they are not edited on the page. The LMS item's are the site's,
  // the same as LMS_STEPS in lms.js
  const RULE_STEPS = {
    open: ["Dars o'tildi", "Kuzatuvchi o'qituvchi qatnashdi", "Videoga olindi", "Bayonnoma yozildi (qo'lda)", "Rahbarlar imzoladi", "Tizimga yuklandi", "Lavhalar izoh bilan Telegram guruhiga tashlandi"],
    foreign: ["Ochiq dars videosi montaj qilindi", "Kafedra mas'uliga berildi", "Instagramga qo'yildi", "4000+ ko'rish yig'ildi", "Havola Google Sheets jadvaliga qo'shildi"],
    nb: ["Talabalar NB ni daftarda qayta topshirdi", "Maxsus jadval to'ldirildi (manba: qarzlar ro'yxati)", "Rahbariyat ko'rib chiqdi"],
    article: ["Yozildi", "Jurnalga topshirildi", "Chop etildi", "Tizimga mahalliy OAK maqola sifatida yuklandi"],
    mentor: MENTOR_GROUPS.map((g) => g + ": ustoz-shogird darsi o'tildi (75%+)"),
    lms: ["Semestrning barcha mavzulari yaratildi", "Har mavzuga video olindi", "Tasdiqqa yuborildi", "Tizimda tasdiqlandi"],
  };

  // starting stages, in the owner's words; an item without rules can have its list edited on the page
  function defaultSteps(title) {
    const kind = itemKind(title);
    if (kind) return RULE_STEPS[kind];
    if (/kontent/i.test(title)) return ["Tayyorlandi", "Tizimga yuklandi"];
    if (/metod/i.test(title)) return ["Tayyorlandi", "Joriy etildi", "Joylashtirildi"];
    if (/shogird|shogirt/i.test(title)) return ["Rejalashtirildi", "Bajarildi", "Tizimga yuklandi"];
    return [];
  }

  // the stages the page shows: the rules' for the owner's items, else the saved list or the default
  const stepsFor = (title, custom) => itemKind(title) ? defaultSteps(title) : (custom || {})[title] ?? defaultSteps(title);

  // one line under an item on the Ustama page: what the owner said it takes; "" for the rest
  function itemNote(title) {
    switch (itemKind(title)) {
      case "open": return "Oyiga 1 ta ochiq dars yetadi.";
      case "foreign": return "O'sha ochiq dars videosidan. Havola qo'shilgach, universitet ko'rib chiqadi.";
      case "nb": return "ATT guruhlari NB ni daftarda topshiradi, tizimga kiritilmaydi. Jadval 20-sanaga yaqin to'ldiriladi: shu kungacha yana NB kelishi mumkin.";
      case "article": return "Tizimga yuklangan 1 ta mahalliy OAK maqola joriy va keyingi oyga hisoblanadi.";
      case "mentor": return "Har guruhga oyiga 1 soat, talabalarning 75%+ qatnashishi kerak. +5% uchun ikkalasi; bittasi ham o'tilmasa −5%.";
      case "lms": return "Semestrlik band: semestr resurslari videolari bilan tasdiqlansa, semestr oxirigacha har oy bajarilgan.";
    }
    return "";
  }

  // graded by others at the end of the month: nothing the teacher can tick
  const GRADED_BY_OTHERS = /ma.suliyati|moddiy texnik|rektor ustamasi/i;

  const SKIPPED = -1;   // a progress value: the item cannot be done this month

  const Rules = { COURSE, HOURS_PER_PARA, canonSubject, fmtRoom, fmtType, isIndependent, isSirtqi, normTitle, sameWork, plainName, typedName, workSteps, defaultSteps, stepsFor, itemKind, MENTOR_GROUPS, isNbItem, isForeignItem, itemNote, GRADED_BY_OTHERS, SKIPPED };
  if (typeof module !== "undefined" && module.exports) module.exports = Rules; else root.Rules = Rules;
})(typeof self !== "undefined" ? self : this);
