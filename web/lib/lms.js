"use strict";
// The site's LMS: which topics still need a video, and what of the LMS waits for the teacher.
(function (root) {
  // The teacher's own topic plans (one per subject and form of study, kept only in this app) meet the site's
  // modules here, by name. A name is compared without its number ("1-mavzu.", "A3."), case, apostrophes and punctuation.
  const topicKey = (t) => (t || "").toLowerCase().replace(/[ʻʼ'`‘’]/g, "")
    .replace(/^\s*(?:\d+\s*-?\s*(?:mavzu|amaliy(?:\s+mashgulot)?)|a\s*-?\d+(?=[\s.:)–-])|\d+(?=\s*[.)]))/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // a module's form of study from its title: the word, else the group's code (S1-ATT-24, K1-ATT-25, 2-ATT-25)
  function formOf(title) {
    const word = /sirtqi|kechki|kunduzgi/i.exec(title || "");
    if (word) return word[0].toLowerCase();
    const g = /(?:^|[\s(,])([A-Z]*)\d+-[A-Z]+-\d{2}\b/i.exec(title || "");
    return !g ? "" : /^S/i.test(g[1]) ? "sirtqi" : /^K$/i.test(g[1]) ? "kechki" : g[1] ? "" : "kunduzgi";
  }

  const planOf = (module, plans) => {
    // a new module may have no subject yet ("· Kafedra"): its title starts with the subject, then the group
    const subject = topicKey((module.subject || "").split("·")[0]) || topicKey((module.title || "").split(/\(|\s[A-Z]*\d+-[A-Z]+-\d/)[0]);
    const form = formOf(module.title);
    return (plans || []).find((p) => p.form === form && topicKey(p.subject) === subject);
  };
  function plannedTopic(module, topic, plans) {
    const plan = planOf(module, plans), key = topicKey(topic.title);
    return plan && key ? plan.topics.find((x) => topicKey(x.title) === key) : undefined;
  }

  // a module's topics; one whose title is only a number ("1") is an empty draft, not a topic
  const topicsOf = (m) => (m.topic_list || []).filter((t) => !t.title || /\p{L}/u.test(t.title));

  // a planned topic as the site names its topics: its place in the plan, "2-mavzu. Nomi"
  const plannedName = (i, t) => ({ n: String(i + 1), title: i + 1 + "-mavzu. " + t.title });

  // The rows of a module in the plan's order: a topic of the site, or the planned one it does not have yet
  // ({ topic: null }), whose video is the plan's. The site's topics outside the plan come last.
  function moduleRows(m, videos, plans) {
    const topics = topicsOf(m), plan = planOf(m, plans);
    const row = (t, planned) => ({ n: t.n, title: t.title, video: videoState(m, t, videos, plans), topic: t, planned, plan });
    const met = new Set();
    const rows = (plan ? plan.topics : []).flatMap((p, i) => {
      const same = topics.filter((t) => topicKey(t.title) === topicKey(p.title));
      same.forEach((t) => met.add(t));
      return same.length ? same.map((t) => row(t, p)) : [{ ...plannedName(i, p), video: p.video, topic: null, planned: p, plan }];
    });
    return [...rows, ...topics.filter((t) => !met.has(t)).map((t) => row(t, null))];
  }

  // how many topics a module is to have: the count set on the site, else the teacher's plan; never less than it has
  function moduleTotal(m, plans) {
    const plan = planOf(m, plans);
    return Math.max(Number(m.plan) || (plan ? plan.topics.length : 0), topicsOf(m).length);
  }

  // plans whose module is not on the site yet
  const plansWithout = (lms, plans) => {
    const met = new Set(liveModules(lms).map((m) => planOf(m, plans)));
    return (plans || []).filter((p) => !met.has(p));
  };

  // the plan as it is typed, a topic on a line: "A3 Nomi", "3. Nomi" or just "Nomi" (numbered by its line)
  function parsePlan(text) {
    return text.split("\n").map((x) => x.trim()).filter(Boolean).map((line, i) => {
      const g = /^(?:A\s*-?\s*(\d{1,3})(?:\s*[.:)–-]+\s*|\s+)|(\d{1,3})\s*[.)]\s*)(\S.*)$/i.exec(line);
      return g ? { n: "A" + Number(g[1] || g[2]), title: g[3] } : { n: "A" + (i + 1), title: line };
    });
  }

  // A topic's video: "bor" when the site has one, else the teacher's own choice for it, else its planned topic's:
  // "yozish" (to record, the default), "yozildi" (recorded, not yet uploaded) or "sirtqi" (taken from the extramural module).
  // A video the plan counts as made is, on a module without it, one still to upload.
  function videoState(module, topic, videos, plans) {
    if (topic.video) return "bor";
    const mark = (videos || []).find((v) => v.module === module.id && v.topic === topic.n);
    if (mark) return mark.state;
    const planned = plannedTopic(module, topic, plans);
    return !planned ? "yozish" : planned.video === "bor" ? "yozildi" : planned.video;
  }

  // modules the teacher works on: a deleted one is not
  const liveModules = (lms) => ((lms && lms.modules) || []).filter((m) => m.state !== "del");

  // per module: topics by video state, topics returned by the reviewers, and topics planned but not yet made
  function moduleSummary(m, videos, plans) {
    const topics = topicsOf(m);
    const count = { bor: 0, yozish: 0, yozildi: 0, sirtqi: 0 };
    for (const t of topics) count[videoState(m, t, videos, plans)]++;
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
  function lmsTasks(lms, videos, plans) {
    if (!lms) return [];
    const n = (v) => Number(v) || 0, out = [];
    if (n(lms.pending)) out.push(["#/lms", "alert", "LMS: " + n(lms.pending) + " ta topshiriq tekshirilmagan"]);
    if (n(lms.unread)) out.push(["#/lms", "alert", "LMS: " + n(lms.unread) + " ta o'qilmagan xabar"]);
    let returned = 0, record = 0, upload = 0, sirtqi = 0, unmade = 0, noPlan = 0;
    for (const m of liveModules(lms)) {
      const s = moduleSummary(m, videos, plans);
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

  // the subjects of «Pedagog fanlari». Data saved before 17 December 2026 can hold the table's headings as a row.
  const realSubjects = (subjects) => (subjects || []).filter((x) => (x.name || "").trim() && x.name.trim() !== "Fan nomi");

  // the teacher's subjects whose programme or syllabus is not on the site yet
  function subjectTasks(subjects) {
    const none = (v) => !(Number(v) > 0);
    const list = realSubjects(subjects);
    const noProgramme = list.filter((x) => none(x.programme)), noSyllabus = list.filter((x) => none(x.syllabus));
    const names = (of) => of.map((x) => x.name).join(", ");
    return [
      noSyllabus.length ? ["#/fanlar", "clock", "Sillabus yo'q: " + names(noSyllabus)] : null,
      noProgramme.length ? ["#/fanlar", "clock", "Fan dasturi yo'q: " + names(noProgramme)] : null,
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

  const Lms = { topicKey, formOf, topicsOf, plannedName, moduleRows, moduleTotal, plansWithout, realSubjects, parsePlan, videoState, liveModules, moduleSummary, lmsTasks, subjectTasks, currentTerm, termOf, LMS_STEPS, lmsBonus };
  if (typeof module !== "undefined" && module.exports) module.exports = Lms; else root.Lms = Lms;
})(typeof self !== "undefined" ? self : this);
