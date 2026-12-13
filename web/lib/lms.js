"use strict";
// The site's LMS: which topics still need a video, and what of the LMS waits for the teacher.
(function (root) {
  // A topic's video: "bor" when the site has one, else the teacher's own plan for it:
  // "yozish" (to record, the default), "yozildi" (recorded, not yet uploaded) or "sirtqi" (taken from the extramural module).
  function videoState(module, topic, videos) {
    if (topic.video) return "bor";
    const mark = (videos || []).find((v) => v.module === module.id && v.topic === topic.n);
    return mark ? mark.state : "yozish";
  }

  // modules the teacher works on: a deleted one is not
  const liveModules = (lms) => ((lms && lms.modules) || []).filter((m) => m.state !== "del");

  // per module: topics by video state, topics returned by the reviewers, and topics planned but not yet made
  function moduleSummary(m, videos) {
    const topics = m.topic_list || [];
    const count = { bor: 0, yozish: 0, yozildi: 0, sirtqi: 0 };
    for (const t of topics) count[videoState(m, t, videos)]++;
    const plan = Number(m.plan) || 0;
    return {
      count,
      returned: topics.filter((t) => t.state === "returned").length,
      drafts: topics.filter((t) => t.state === "draft").length,
      unmade: Math.max(0, plan - topics.length),       // topics the plan asks for that do not exist yet
      noPlan: !plan,
    };
  }

  // [href, icon, text] in the shape of the home tasks: "alert" waits on the teacher now, "clock" can wait
  function lmsTasks(lms, videos) {
    if (!lms) return [];
    const n = (v) => Number(v) || 0, out = [];
    if (n(lms.pending)) out.push(["#/lms", "alert", "LMS: " + n(lms.pending) + " ta topshiriq tekshirilmagan"]);
    if (n(lms.unread)) out.push(["#/lms", "alert", "LMS: " + n(lms.unread) + " ta o'qilmagan xabar"]);
    let returned = 0, record = 0, upload = 0, sirtqi = 0, unmade = 0, noPlan = 0;
    for (const m of liveModules(lms)) {
      const s = moduleSummary(m, videos);
      returned += s.returned; record += s.count.yozish; upload += s.count.yozildi; sirtqi += s.count.sirtqi;
      unmade += s.unmade; noPlan += s.noPlan ? 1 : 0;
    }
    if (returned) out.push(["#/lms", "alert", "LMS: " + returned + " ta mavzu izoh bilan qaytarilgan"]);
    if (n(lms.requests)) out.push(["#/lms", "clock", "LMS: " + n(lms.requests) + " ta yozilish so'rovi"]);
    if (upload) out.push(["#/lms", "clock", upload + " ta video yozilgan, LMS ga yuklanmagan"]);
    if (record) out.push(["#/lms", "clock", record + " ta mavzuga video yozish kerak"]);
    if (sirtqi) out.push(["#/lms", "clock", sirtqi + " ta video sirtqi moduldan olinishi kerak"]);
    if (unmade) out.push(["#/lms", "clock", "LMS: " + unmade + " ta mavzu hali yaratilmagan"]);
    if (noPlan) out.push(["#/lms", "clock", "LMS: " + noPlan + " ta modulda mavzular soni belgilanmagan"]);
    return out;
  }

  // the teacher's subjects whose programme or syllabus is not on the site yet
  function subjectTasks(subjects) {
    const none = (v) => !(Number(v) > 0);
    const noProgramme = (subjects || []).filter((x) => none(x.programme)), noSyllabus = (subjects || []).filter((x) => none(x.syllabus));
    const names = (list) => list.map((x) => x.name).join(", ");
    return [
      noSyllabus.length ? ["#/lms", "clock", "Sillabus yo'q: " + names(noSyllabus)] : null,
      noProgramme.length ? ["#/lms", "clock", "Fan dasturi yo'q: " + names(noProgramme)] : null,
    ].filter(Boolean);
  }

  // the half-year a date falls in: autumn runs September to January, spring February to August, both
  // named by the study year's first year ("2026-kuz" is autumn 2026, "2026-bahor" is spring 2027)
  function currentTerm(t) {
    const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
    return m >= 9 ? y + "-kuz" : m === 1 ? (y - 1) + "-kuz" : (y - 1) + "-bahor";
  }

  // a module's half-year from its title: the group's year of entry (S1-ATT-24) and its semester number
  // (5-semestr); null when the title does not say
  function termOf(title) {
    const g = /\b[A-Z]*\d*-[A-Z]+-(\d{2})\b/.exec(title || ""), n = /(\d+)\s*-\s*semestr/i.exec(title || "");
    if (!g || !n) return null;
    const sem = Number(n[1]), year = 2000 + Number(g[1]) + Math.floor((sem - 1) / 2);
    return year + (sem % 2 ? "-kuz" : "-bahor");
  }

  // the bonus item "LMS video" is for a semester: every topic of this semester's modules made, with its video,
  // sent for review and approved on the site. Once approved it is done in each month of the semester;
  // "waiting" is sent and not yet approved. The stages are LMS_STEPS (RULE_STEPS.lms in rules.js).
  const LMS_STEPS = ["Semestrning barcha mavzulari yaratildi", "Har mavzuga video olindi", "Tasdiqqa yuborildi", "Tizimda tasdiqlandi"];
  function lmsBonus(lms, t) {
    const now = currentTerm(t);
    const mods = liveModules(lms).filter((m) => { const term = termOf(m.title); return !term || term === now; });
    const topics = mods.flatMap((m) => m.topic_list || []);
    const any = topics.length > 0;
    const done = [
      any && mods.every((m) => Number(m.plan) > 0 && (m.topic_list || []).length >= Number(m.plan)),
      any && topics.every((x) => x.video),
      any && topics.every((x) => x.state === "review" || x.state === "approved"),
      any && topics.every((x) => x.state === "approved"),
    ];
    let step = 0;
    while (step < done.length && done[step]) step++;
    return { state: step === done.length ? "approved" : step === done.length - 1 ? "waiting" : "open", step, done };
  }

  const Lms = { videoState, liveModules, moduleSummary, lmsTasks, subjectTasks, currentTerm, termOf, LMS_STEPS, lmsBonus };
  if (typeof module !== "undefined" && module.exports) module.exports = Lms; else root.Lms = Lms;
})(typeof self !== "undefined" ? self : this);
