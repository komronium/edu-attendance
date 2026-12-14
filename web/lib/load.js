"use strict";
// Teaching load: planned, held and remaining hours per subject, group and type, and the pace against
// the semester's calendar. Pure: the caller passes the semester, today and the clock.
(function (root) {
  const Pace = root.Pace || require("../pace.js");
  const Dates = root.Dates || require("./dates.js");
  const Rules = root.Rules || require("./rules.js");
  const Timetable = root.Timetable || require("./timetable.js");
  const { MONTHS, PARA_TIMES, shiftDay, capital } = Dates;
  const { COURSE, HOURS_PER_PARA, canonSubject, fmtType, isSirtqi, isIndependent } = Rules;
  const { lessonContext, entriesFor, paraOver, cancelKey, lessonEnd } = Timetable;

  const SESSION_MIN_DAYS = 21;   // a session is at least three weeks, even while the timetable shows less of it
  const splitGroups = (group) => (group || "").split(/,\s*/).map((g) => g.trim()).filter(Boolean);
  const lectureFirst = (l) => (/ma.ruza/i.test(l.type) ? 0 : 1);
  const utcDay = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const dayGap = (a, b) => Math.round((utcDay(b) - utcDay(a)) / 864e5);

  // a part-time session: the first to the last lesson in the timetable of any line of its groups, at
  // least three weeks long. Groups that share a line (a lecture) study in the same session, so they are
  // joined and get one window: otherwise a group whose later practicals are not in the timetable yet
  // would be measured on a shorter session than its neighbour and look behind.
  function sessionWindows(lines) {
    const parent = new Map();
    const find = (g) => { while (parent.get(g) !== g) { parent.set(g, parent.get(parent.get(g))); g = parent.get(g); } return g; };
    const add = (g) => { if (!parent.has(g)) parent.set(g, g); };
    const sirtqi = lines.filter((l) => l.sirtqi && l.last);
    for (const l of lines.filter((x) => x.sirtqi)) {
      const gs = splitGroups(l.group);
      gs.forEach(add);
      for (const g of gs.slice(1)) parent.set(find(g), find(gs[0]));
    }
    const span = new Map();
    for (const l of sirtqi) {
      const root = find(splitGroups(l.group)[0]);
      const w = span.get(root) || { first: l.first, last: l.last };
      span.set(root, { first: l.first < w.first ? l.first : w.first, last: l.last > w.last ? l.last : w.last });
    }
    return (l) => {
      const gs = splitGroups(l.group).filter((g) => parent.has(g));
      const w = gs.length ? span.get(find(gs[0])) : null;
      if (!w) return null;
      const minEnd = shiftDay(w.first, SESSION_MIN_DAYS - 1);
      return { first: w.first, last: w.last > minEnd ? w.last : minEnd };
    };
  }

  // the key of a load line for the teacher's own planned hours (plans: [{ line, hours, mode, note }])
  const lineKey = (item) => canonSubject(item.subject) + "|" + item.group + "|" + item.type;

  function computeLoad(data, sessions, coursePlan, cancelled, semester, t, now, plans) {
    const ownPlan = new Map((plans || []).map((p) => [p.line, p]));
    const load = data.load;
    const start = load.start || "";
    const key = (l) => l.date + "|" + Number(l.para);
    const unsaved = new Set(((data.unsaved) || []).filter((l) => l.date >= start).map(key));
    const seen = new Set((data.lessons || []).map(key));
    // an independent-study para adds no hours: it matches no load line, and is left out here so it never could
    const lessons = [...(data.lessons || []), ...((data.unsaved) || []).filter((l) => l.date >= start && !seen.has(key(l)))]
      .filter((l) => !isIndependent(l) && !cancelled.has(cancelKey(l.date, l.para, l.subject)));
    const ended = (l) => { const p = PARA_TIMES[Number(l.para)]; return l.date < t || (l.date === t && p && p[1] <= now); };
    // a held lesson missing from the unsaved list counts as taken only if the list was read after it ended
    const fetchedAt = (data.fetched && data.fetched.unsaved) || 0, listRead = Array.isArray(data.unsaved);
    const known = (l) => listRead && fetchedAt >= lessonEnd(l);

    const lines = [], excludedLines = [], independent = {};
    for (const item of load.items) {
      const subject = canonSubject(item.subject);
      if (isIndependent(item)) { independent[subject] = (independent[subject] || 0) + Number(item.hours); continue; }
      const mine = lessons.filter((l) => canonSubject(l.subject) === subject && l.group === item.group && l.type === item.type);
      const held = mine.filter(ended);
      const noAtt = held.filter((l) => unsaved.has(key(l))).length * HOURS_PER_PARA;
      const unknown = held.filter((l) => !unsaved.has(key(l)) && !known(l)).length * HOURS_PER_PARA;
      const done = held.length * HOURS_PER_PARA - noAtt - unknown;
      const heldHours = done + noAtt + unknown;
      // a closed group will not be taught any more, so what it got is its plan; the site's figure stays for the tooltip
      // the teacher's own figure, where the site's is wrong or was a substitute slot, comes before both
      const sitePlan = Number(item.hours), closed = /yopildi/i.test(item.group), line = lineKey(item);
      const entry = ownPlan.get(line), mode = (entry && entry.mode) || "", note = (entry && entry.note) || "";
      const group = item.group.replace(/_yopildi.*/i, "");
      if (mode === "exclude") {
        excludedLines.push({ line, own: true, excluded: true, mode: "exclude", note, subject, type: fmtType(item.type), group,
          plan: closed ? heldHours : sitePlan, sitePlan, done, noAtt, unknown, closed, queued: 0, left: 0, first: "9999-12-31", last: "", sirtqi: isSirtqi(group), finished: false });
        continue;
      }
      const own = entry ? Number(entry.hours) : null;
      const plan = own !== null ? own : closed ? heldHours : sitePlan;
      const left = Math.max(0, plan - heldHours);
      const over = Math.max(0, heldHours - plan);
      const rawQueued = closed ? 0 : mine.filter((l) => !ended(l)).length;
      const queued = mode === "sub" && left === 0 ? 0 : rawQueued;
      const first = mine.reduce((m, l) => (l.date < m ? l.date : m), "9999-12-31"), last = mine.reduce((m, l) => (l.date > m ? l.date : m), "");
      const row = { line, own: own !== null, subject, type: fmtType(item.type), group, plan, sitePlan, done, noAtt, unknown, closed, queued, left, first, last, sirtqi: isSirtqi(group), finished: !closed && plan > 0 && left === 0 };
      if (mode === "sub") { row.sub = true; row.mode = "sub"; row.finished = left === 0; }
      if (over > 0) row.over = over;
      if (note) row.note = note;
      lines.push(row);
    }
    // the group taught in this app is not in the site's load: finished lessons here, planned hours entered by hand
    const courseLine = lineKey({ subject: COURSE.subject, group: COURSE.group, type: COURSE.type });
    const courseEntry = ownPlan.get(courseLine);
    const courseMode = (courseEntry && courseEntry.mode) || "", courseNote = (courseEntry && courseEntry.note) || "";
    const courseDone = sessions.filter((s) => s.finished_at && s.date >= start).length * HOURS_PER_PARA;
    const coursePlanHours = coursePlan ?? (courseEntry && courseMode !== "exclude" ? Number(courseEntry.hours) : COURSE.planHours);
    const courseFirst = sessions.map((x) => x.date).filter((d) => d >= start).sort()[0] || "9999-12-31";
    const course = { subject: COURSE.subject, type: COURSE.type, group: COURSE.group, plan: coursePlanHours, done: courseDone, noAtt: 0, unknown: 0, course: true, left: Math.max(0, coursePlanHours - courseDone), first: courseFirst };
    // its timetable is generated week after week: count as far as the site's schedule reaches (at least two weeks), never past the hours left
    const ctx = lessonContext(sessions, data, cancelled, semester);
    const lastSite = (data.lessons || []).reduce((m, l) => (l.date > m ? l.date : m), shiftDay(t, 13));
    const ahead = [];
    for (let d = t; d <= lastSite && ahead.length < 60; d = shiftDay(d, 1)) ahead.push(d);
    course.queued = Math.min(Math.ceil(course.left / HOURS_PER_PARA),
      entriesFor(ahead, ctx).filter((e) => e.kind === "course" && !paraOver(e, t, now) && !(e.session && e.session.finished_at)).length);
    if (courseMode === "exclude") {
      course.line = courseLine; course.own = true; course.excluded = true; course.mode = "exclude";
      if (courseNote) course.note = courseNote;
      course.queued = 0; course.left = 0;
      excludedLines.push(course);
    } else {
      if (courseMode === "sub") { course.line = courseLine; course.own = true; course.sub = true; course.mode = "sub"; if (course.left === 0) course.queued = 0; course.finished = course.left === 0; }
      if (courseDone > coursePlanHours) course.over = courseDone - coursePlanHours;
      if (courseNote) { course.line = courseLine; course.own = true; course.note = courseNote; }
      lines.unshift(course);
    }
    // within a subject: by the month its group started, lectures before practicals, then by the first lesson
    const order = [...new Set(lines.map((l) => l.subject))];
    lines.sort((a, b) => order.indexOf(a.subject) - order.indexOf(b.subject) || a.first.slice(0, 7).localeCompare(b.first.slice(0, 7))
      || lectureFirst(a) - lectureFirst(b) || a.first.localeCompare(b.first) || a.group.localeCompare(b.group));

    const out = { lines, independent, course, coursePlanHours };
    if (excludedLines.length) out.excludedLines = excludedLines;
    return out;
  }

  const total = (list) => ({
    plan: list.reduce((n, l) => n + (l.plan || 0), 0), done: list.reduce((n, l) => n + l.done, 0),
    noAtt: list.reduce((n, l) => n + l.noAtt, 0), unknown: list.reduce((n, l) => n + (l.unknown || 0), 0), left: list.reduce((n, l) => n + (l.left || 0), 0), queued: list.reduce((n, l) => n + (l.queued || 0), 0),
  });

  const PARA_SLACK = 2;   // within one para of the calendar counts as on plan

  // where today's mark sits on a bar of the whole plan
  const needPct = (sum) => (sum.expected === null || !sum.plan ? null : 100 * sum.expected / sum.plan);

  // the teaching load measured against the semester's calendar; the home page shows its summary
  function loadPace(data, sessions, coursePlan, cancelled, semester, t, now, plans) {
    const base = computeLoad(data, sessions, coursePlan, cancelled, semester, t, now, plans);
    const S = Pace.semester(semester.start, semester.weeks, t), day = S.day, frac = S.frac;
    const sessionWindow = sessionWindows(base.lines);
    for (const l of base.lines) {   // a part-time group is measured on its own session
      const w = sessionWindow(l);
      if (l.sirtqi) { l.window = w; l.frac = w ? Pace.windowFraction(w.first, w.last, t) : 0; }
    }
    const all = Pace.summary(base.lines, frac);
    const lecturesFirst = (a, b) => /ma.ruza/i.test(b[0]) - /ma.ruza/i.test(a[0]);
    const types = [...Pace.byType(base.lines)].sort(lecturesFirst).map(([type, list]) => ({ type, sum: Pace.summary(list, frac), est: list.some((l) => l.course && l.plan) }));
    return { ...base, frac, day, days: S.total, daysLeft: S.left, week: S.week, weeks: S.weeks, end: S.end, all, types,
      weekly: Pace.weekly(all.held, all.left, day, S.total), est: base.course.plan ? "~" : "" };
  }

  function periodMonthLabel(first, last) {
    if (!first || !last || first > last) return "";
    const counts = new Map();
    for (let d = first; d <= last; d = shiftDay(d, 1)) {
      const ym = d.slice(0, 7);
      counts.set(ym, (counts.get(ym) || 0) + 1);
    }
    const all = [...counts.keys()].sort();
    const major = all.filter((ym) => counts.get(ym) >= 4);
    const chosen = major.length ? major : all;
    const name = (ym) => capital(MONTHS[Number(ym.slice(5, 7)) - 1]);
    return chosen.length === 1 ? name(chosen[0]) : name(chosen[0]) + " – " + name(chosen[chosen.length - 1]);
  }

  // Group load lines into study periods: full-semester groups first, then chronological sirtqi
  // session waves, then unscheduled sirtqi groups. Does not alter loadPace() output.
  function groupByPeriod(lines, semester, t) {
    const subjOrder = [...new Set(lines.map((l) => l.subject))];
    const bySessionOrder = (a, b) => (a.closed ? 1 : 0) - (b.closed ? 1 : 0)
      || subjOrder.indexOf(a.subject) - subjOrder.indexOf(b.subject)
      || lectureFirst(a) - lectureFirst(b)
      || (a.first || "").localeCompare(b.first || "")
      || a.group.localeCompare(b.group, undefined, { numeric: true });
    const full = [], scheduled = [], unscheduled = [];
    for (const l of lines) {
      if (!l.sirtqi) full.push(l);
      else if (l.window) scheduled.push(l);
      else unscheduled.push(l);
    }
    const out = [];
    if (full.length) {
      const semEnd = semester && semester.start && semester.weeks ? Pace.semester(semester.start, semester.weeks, semester.start).end : "";
      const done = full.every((l) => l.finished || l.closed);
      const state = done ? "done" : (semester && semester.start && t < semester.start ? "upcoming" : "active");
      out.push({
        key: "semester", kind: "semester", title: "Butun semestr",
        first: (semester && semester.start) || "", last: semEnd, state,
        lines: [...full].sort((a, b) => (a.closed ? 1 : 0) - (b.closed ? 1 : 0)),
      });
    }
    const clusters = [];
    const sortedScheduled = [...scheduled].sort((a, b) => a.window.first.localeCompare(b.window.first) || a.window.last.localeCompare(b.window.last));
    for (const l of sortedScheduled) {
      const cur = clusters[clusters.length - 1];
      if (cur && dayGap(cur.first, l.window.first) <= 10) {
        if (l.window.first < cur.first) cur.first = l.window.first;
        if (l.window.last > cur.last) cur.last = l.window.last;
        cur.lines.push(l);
      } else {
        clusters.push({ first: l.window.first, last: l.window.last, lines: [l] });
      }
    }
    for (const c of clusters) {
      c.lines.sort(bySessionOrder);
      const done = c.lines.every((l) => l.finished || l.closed);
      const state = done ? "done" : t < c.first ? "upcoming" : t <= c.last ? "active" : "past";
      out.push({
        key: "session:" + c.first, kind: "session", title: periodMonthLabel(c.first, c.last),
        first: c.first, last: c.last, state, lines: c.lines,
      });
    }
    if (unscheduled.length) {
      out.push({
        key: "unscheduled", kind: "unscheduled", title: "Boshlanmagan",
        first: "", last: "", state: "unscheduled",
        lines: [...unscheduled].sort(bySessionOrder),
      });
    }
    return out;
  }

  const Load = { SESSION_MIN_DAYS, sessionWindows, lineKey, computeLoad, total, PARA_SLACK, needPct, loadPace, groupByPeriod };
  if (typeof module !== "undefined" && module.exports) module.exports = Load; else root.Load = Load;
})(typeof self !== "undefined" ? self : this);
