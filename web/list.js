// The middle column: the day's lessons and what is waiting, beside the page they open (Bugun, a lesson, a
// student). It never starts anything by itself: a row opens, and only a labelled button starts attendance.
const listPane = document.getElementById("list");
const PANE_ROUTES = /^(?:#\/?)?$|^#\/dars\/\d+$|^#\/talaba\/\d+$/;
let listGen = 0;

async function renderList() {
  const hash = location.hash || "#/";
  const gen = ++listGen;
  const wanted = PANE_ROUTES.test(hash);
  document.body.classList.toggle("has-list", wanted);
  listPane.hidden = !wanted;
  let m;
  try {
    m = await dayModel();
  } catch (err) { return; }   // the page itself says what went wrong
  if (gen !== listGen) return;
  const badge = document.getElementById("inbox-badge");
  badge.textContent = String(m.urgent.length); badge.hidden = !m.urgent.length;
  if (!wanted) return;
  const top = listPane.scrollTop;
  const student = /^#\/talaba\/(\d+)$/.exec(hash);
  listPane.replaceChildren(...(student ? studentList(m, Number(student[1])) : dayList(m, hash)).filter(Boolean));
  listPane.scrollTop = top;
}

function listHead(title, note) { return h("div", { class: "list-head" }, h("h2", { text: title }), note ? h("span", { class: "muted", text: note }) : null); }
function group(title, count, rows, more) {
  if (!rows.length) return null;
  return h("section", { class: "list-group", "aria-label": title },
    h("h3", {}, title, h("span", { class: "num", text: String(count) })),
    h("ul", { class: "plain rows" }, rows), more || null);
}
const GLYPH_WORD = { "st-done": "Olingan", "st-missed": "Olinmagan", "st-active": "Davom etmoqda", "st-todo": "Kutilmoqda", "st-unknown": "Noma'lum" };
function glyph(name, tone) { return h("span", { class: "row-glyph " + (tone || ""), title: GLYPH_WORD[name] }, icon(name), h("span", { class: "sr-only", text: GLYPH_WORD[name] })); }

// one lesson as a row; href opens it, action is the explicit button beside it
function lessonItem({ stateName, tone, para, title, meta, href, external, onOpen, current, action, label }) {
  const inner = [glyph(stateName, tone), h("span", { class: "row-id num", text: para + "-p" }),
    h("span", { class: "row-t" }, h("b", { text: title }), h("small", { text: meta }))];
  const main = href
    ? h("a", { class: "row-main", href, "aria-current": current ? "page" : null, target: external ? "_blank" : null, rel: external ? "noopener" : null }, inner)
    : onOpen ? h("button", { type: "button", class: "row-main", "aria-label": label, onclick: onOpen }, inner)
      : h("div", { class: "row-main" }, inner);
  return h("li", { class: "row" + (current ? " on" : "") }, main, action || null);
}

function courseItem(m, e, hash, whenText) {
  const s = e.session, over = paraOver(e, m.t, m.now), times = PARA_TIMES[e.para];
  const running = e.date === m.t && times && times[0] <= m.now && m.now <= times[1];
  const when = whenText || (times ? times[0] : "");
  const base = { para: e.para, title: COURSE.subject, meta: [when, COURSE.group, COURSE.room].filter(Boolean).join(" · ") };
  const label = shortDate(e.date) + ", " + e.para + "-para";
  if (s) return lessonItem({ ...base, stateName: s.finished_at ? "st-done" : "st-active", tone: s.finished_at ? "ok" : over ? "bad" : "now",
    meta: s.finished_at ? [when, s.came + "/" + s.total + " keldi"].join(" · ") : base.meta, href: "#/dars/" + s.id, current: hash === "#/dars/" + s.id });
  const start = (e.date === m.t && (running || over)) || e.date < m.t;
  return lessonItem({ ...base, stateName: over ? "st-missed" : "st-todo", tone: over ? "bad" : running ? "now" : "",
    onOpen: start ? null : () => openPlan(e, route), label: label + ": dars rejasi",
    action: start ? h("button", { type: "button", class: "row-act", "aria-label": label + ": davomatni boshlash", text: "Boshlash", onclick: () => startCourse(e) }) : null });
}
function siteItem(m, e, whenText) {
  const l = e.lesson, st = Timetable.siteStatus(l, m.ctx, m.t, m.now), times = PARA_TIMES[e.para];
  const name = st === "taken" ? "st-done" : st === "missing" ? "st-missed" : st === "unknown" ? "st-unknown" : "st-todo";
  return lessonItem({ stateName: name, tone: st === "taken" ? "ok" : st === "missing" ? "bad" : "", para: e.para, title: cleanText(l.subject),
    meta: [whenText || (times ? times[0] : ""), cleanText(l.group), cleanText(fmtRoom(l.room))].filter(Boolean).join(" · "),
    href: l.url ? SITE + l.url : null, external: true });
}
const entryItem = (m, e, hash, whenText) => e.kind === "site" ? siteItem(m, e, whenText) : courseItem(m, e, hash, whenText);

function dayList(m, hash) {
  const today_ = m.entries.slice();
  const isNow = (e) => {
    const times = PARA_TIMES[e.para];
    return (times && times[0] <= m.now && m.now <= times[1]) || (e.kind === "course" && e.session && !e.session.finished_at);
  };
  const now = today_.filter(isNow);
  const later = today_.filter((e) => !isNow(e) && !paraOver(e, m.t, m.now));
  const done = today_.filter((e) => !isNow(e) && paraOver(e, m.t, m.now) && (e.kind === "site" || (e.session && e.session.finished_at)));
  // nothing left today: the next teaching day instead
  let nextTitle = "Keyingi", nextRows = later.map((e) => entryItem(m, e, hash));
  if (!now.length && !later.length) {
    for (let i = 1; i <= 7; i++) {
      const d = shiftDay(m.t, i), list = entriesFor([d], m.ctx).sort((a, b) => a.para - b.para);
      if (!list.length) continue;
      nextTitle = i === 1 ? "Ertaga" : capital(longDay(d).split(", ").reverse().join(", "));
      nextRows = list.map((e) => entryItem(m, e, hash));
      break;
    }
  }
  const missing = [
    // a lesson already shown as running is not listed twice
    ...m.gapList.filter((e) => !now.some((n) => n.kind === e.kind && n.date === e.date && n.para === e.para)).map((e) => ({ date: e.date, row: () => courseItem(m, e, hash, shortDate(e.date)) })),
    ...m.siteGaps.map((l) => ({ date: l.date, row: () => lessonItem({ stateName: "st-missed", tone: "bad", para: Number(l.para), title: cleanText(l.subject),
      meta: [shortDate(l.date), cleanText(l.group), "saytda"].filter(Boolean).join(" · "), href: l.url ? SITE + l.url : "#/jadval", external: !!l.url }) })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const recent = m.sessions.filter((s) => s.finished_at && s.date < m.t).sort((a, b) => b.date.localeCompare(a.date) || b.started_at - a.started_at).slice(0, 3)
    .map((s) => lessonItem({ stateName: "st-done", tone: "ok", para: COURSE.slotOf[s.para] || s.para, title: COURSE.subject, meta: [shortDate(s.date), s.came + "/" + s.total + " keldi"].join(" · "), href: "#/dars/" + s.id, current: hash === "#/dars/" + s.id }));
  const current = /^#\/dars\/(\d+)$/.exec(hash);
  const open = current && m.sessions.find((s) => s.id === Number(current[1]));
  // a lesson opened from elsewhere still has its row in the column
  const extra = open && open.date !== m.t && !m.sessions.filter((s) => s.finished_at && s.date < m.t).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).includes(open)
    ? [lessonItem({ stateName: open.finished_at ? "st-done" : "st-active", tone: open.finished_at ? "ok" : "bad", para: COURSE.slotOf[open.para] || open.para, title: COURSE.subject, meta: shortDate(open.date), href: "#/dars/" + open.id, current: true })] : [];
  // the missing-attendance queue item is the Olinmagan group itself
  const waiting = [...m.urgent, ...m.later].filter((x) => !x[2].startsWith("Davomat olinmagan"));
  const doneToday = done.map((e) => entryItem(m, e, hash));
  return [
    listHead("Bugun", capital(longDay(m.t))),
    group("Ochilgan dars", extra.length, extra),
    group("Hozir", now.length, now.map((e) => entryItem(m, e, hash))),
    group(nextTitle, nextRows.length, nextRows),
    group("Olinmagan", missing.length, missing.slice(0, 5).map((x) => x.row()),
      missing.length > 5 ? h("a", { class: "list-more", href: "#/jadval", text: "Yana " + (missing.length - 5) + " ta · jadvalda" }) : null),
    group("Kutayotgan ishlar", waiting.length, waiting.slice(0, 4).map(([href, ic, text]) => h("li", { class: "row" }, h("a", { class: "row-main", href },
      h("span", { class: "row-glyph " + (ic === "alert" ? "bad" : "") }, icon(ic === "alert" ? "alert" : ic === "check" ? "check" : "clock")), h("span", { class: "row-t wide" }, h("b", { text }))))),
      waiting.length > 4 ? h("a", { class: "list-more", href: "#/kutayotgan", text: "Hammasini ko'rish" }) : null),
    group("Tugagan", doneToday.length + recent.length, [...doneToday, ...recent]),
    !now.length && !nextRows.length && !missing.length && !waiting.length ? h("p", { class: "all-clear" }, icon("check"), "Hammasi joyida") : null,
  ];
}

function studentList(m, id) {
  const active = m.students.filter((x) => x.active).sort((a, b) => a.name.localeCompare(b.name));
  return [
    listHead(COURSE.group, active.length + " ta talaba"),
    h("ul", { class: "plain rows students-rows" }, active.map((x) => h("li", { class: "row" + (x.id === id ? " on" : "") },
      h("a", { class: "row-main", href: "#/talaba/" + x.id, "aria-current": x.id === id ? "page" : null },
        studentAvatar(x.name, "sm"),
        h("span", { class: "row-t" }, h("b", { text: x.name }), h("small", { text: x.lessons ? pct(100 * (x.lessons - x.missed) / x.lessons) + " davomat" : "dars yo'q" })),
        x.owed ? h("span", { class: "row-tag num", text: x.owed + " qarz" }) : null)))),
  ];
}

// arrows walk the column's rows
listPane.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = [...listPane.querySelectorAll("a.row-main, button.row-main, .row-act")], i = all.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
});
