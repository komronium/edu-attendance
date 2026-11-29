# Design

**The Answer Sheet**, shared with the owner's multilevel-prep app (chosen on 2026-11-29; spec in `docs/superpowers/specs/2026-11-29-answer-sheet-design.md`). Real answer sheets are printed in a dropout ink and filled in with graphite; the app works the same way. Operate mode: quiet and exact.

## Rule

One thing leads each screen: what to do next. Totals stay quiet. A number or a warning is said once, in full, on its own page; elsewhere it is one link.

## Principles

- **Two inks.** Dropout blue (`--form`, `--form-ink`) is the form layer: sheet titles, table headers, field labels, bubble outlines, links, focus. Graphite (`--ink`) is the teacher's layer: text, marks, the primary action, the selected segment. Green (`--status-success-*`): taken or confirmed. Amber: old or to do. Red: needs action now. Colour is never the only signal.
- **Bubbles are the one memorable element.** The nav's current page, the plan's step numbers, the week's days and every roll-call mark are bubbles: printed empty in form ink, filled in graphite. A bubble outlined red is a gap.
- **Sheets, not cards.** 1px rules, radius 3 / 4 / 6, no shadows (only floating menus and dialogs lift). A sheet's heading is ruled off. Related figures share one ruled strip.
- Subject colours (`--c1`..`--c8`) appear only in the timetable and the teaching load.

## Structure

A sticky 60 px top bar: the brand bubble; Bugun · Kutayotgan · Jadval · the course group | Yuklama · Ustama · Ilmiy KPI; sync (a dot; words only when it needs the teacher), search (Ctrl K) and *Yana* (Bildirishnomalar, Sozlamalar, sync now, theme, logout). Under 860 px the nav is a scrolling strip below the brand. Pages that share one tab get a `.subnav` row under the title.

- **Bugun:** *Bugungi reja* numbers today's lessons (or the next teaching day's); the first open step is the live row with the only primary button. Navbat and *Bu hafta* (six day bubbles) sit beside it; below, one ruled strip: Yuklama, Davomat, Ustama, Ilmiy KPI. Starting attendance takes its labelled button.
- **A lesson:** a compact roll bar (count, meter, Hammasi keldi, Baho, finish; topic and absent pills), then the roster; 18 students fit at 1366x768 below the fold of the head.
- **Kutayotgan:** everything that waits.

## Type

Onest, variable, self-hosted in `web/fonts/` (OFL). Sizes in `web/css/tokens.css`: title 32 at 650, head 19, body 15, small 14, micro 13, big figures 44. Figures are proportional; tabular only in number columns (Onest's tabular "1" sits wide).

## Components

- `.facts-strip` / `.fact`: totals as one ruled strip, each a link to its page.
- Roll call (`.roster`): present is a filled graphite bubble, absent an empty red one with the word *Kelmadi* on a tinted row; the absent pill restores with an undo icon. Arrows walk rows, Ctrl+Enter finishes, typing finds a name.
- Lesson status glyphs (after Linear's issue states), one family in `ICONS` used wherever a lesson's attendance state shows: `st-todo` empty circle, `st-active` half-filled (Olinmoqda, Tugatilmagan), `st-done` circle check (Olingan, N/M), `st-missed` circle cross (Olinmagan), `st-unknown` dashed circle (Noma'lum). The glyph plus the word carry the state; colour only adds to it.
- Jadval: past days' cards recede to 62% opacity (after Notion Calendar); hover, focus or a clash brings one back. Today and the days ahead carry the week.
- No progress rings anywhere: a figure is a number (`.month-big`, `.load-verdict`), a share is a straight bar (`.pace-bar`, `.meter`).
- Yuklama leads with one verdict (`.load-verdict`: `N soat orqadasiz`), one line of hours, and one pace bar; the per-group numbers live in the table. Ilmiy KPI's share of each cap is a meter in the table's *Cheklovdan* column.
- Ustama: when the month closes within three days with open items, a red `.notice-line` (`Oy ertaga yopiladi: …`) leads the page, and the same item leads home's Navbat.
- A clash is written in full only on Jadval; Reja and home say it in one line that links there.
- Avatars and the Og'zaki / Masala tags are neutral: colour on them read as a status.
- `.month-lead`: the lead of Ustama and Ilmiy KPI: one big figure and one sentence.
- `.notice-line` (`.bad`, `.warn`): one-line notices. A clash is `Ustma-ust: <when> <what>`; several fold into a list.
- `.subnav`: underline tabs for a shared top-bar tab, with a count pill where one matters.
- `.slot` (timetable card): a 3px subject-colour edge, 10% tint, 22% when taken; status is coloured text, no red ring. `.pace-bar`: a track with a 2px marker where the calendar says the plan should be.
- `.day-strip` (Ro'yxat): the next seven days with lessons as day buttons; the pressed one opens below.
- Plan rows say the action: `Rejalash`, never "no plan" on every row. States keep one name each: `Olingan`, `Olinmoqda`, `Tugatilmagan`, `Olinmagan`, `Noma'lum`; `Reja yo'q`, `Reja bor`, `Tayyor`.
- Dates read as `8-noyabr`; date inputs keep `kk.oo.yyyy`. Decimals use a point (`55.2%`). Estimates keep `~`.
- Toasts are dark with a red left edge for errors. Errors in a sheet appear in the sheet (`#sheet-error`).

## Honest status

Green means the site or the app confirmed it; red needs action now; amber is old or estimated; grey is not known. Nothing is green on inference alone. A site lesson that ended after the last read of the site's unsaved list is `Noma'lum` (grey, italic): it counts as held, not as taken. `.age-line` sits under the page head of every page fed by the site: nothing under two hours, a quiet line after that, a red one after a day (with *Sinxronlash*), and *Qisman yangilangan* when a sync failed in part.

## Teaching load pace

Total % to one decimal with a point, a verdict (`N soat orqadasiz` / `oldindasiz` / `Rejada` within one para), expected = plan × working days so far ÷ all working days. A week has six working days, Monday to Saturday. The semester is a start date and a number of weeks, set in Sozlamalar (default 14 September, 15 weeks = 90 working days). Part-time groups (S1-KT-22 …) are measured on their own session; closed groups count as expected and held in full; finished groups count normally. Any sum with the course estimate keeps `~`.

## Motion

120–180 ms state changes only. No entrance animation. Marking attendance is instant. Reduced motion is respected.
