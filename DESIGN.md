# Design

Category standard, executed straight. The bar named by the owner: Apple Calendar and Reminders, Vercel, Stripe. No metaphors or themed worlds. The full reasoning, screens and build order are in `docs/REDESIGN.md` (2026-11-14); this file is what the code follows.

## Rule

One thing leads each screen: what to do next. Totals stay quiet. A number or a warning is said once, in full, on its own page; elsewhere it is one link.

## Structure

Three panes (direction C, chosen from mockups on 2026-11-29; spec in `docs/superpowers/specs/2026-11-29-three-pane-design.md`):

1. **Sidebar** (216 px; icons only at 1100 px and below; a scrolling top row under 760 px): brand, search (Ctrl K), then Kutayotgan (urgent count) · Bugun · Jadval · (Guruh) the course group with its debt count · (Hisobot) Yuklama, Ustama, Ilmiy KPI, and at the foot Sozlamalar, sync status and button, notifications, theme, logout.
2. **List pane** (360 px, `web/list.js`), only on Bugun, a lesson and a student: Hozir, Keyingi (or the next teaching day), Olinmagan, Kutayotgan ishlar, Tugagan; on a student, the group's students. A row only opens; starting attendance is an explicit *Boshlash* button, never a row click. Arrows walk rows.
3. **Detail**: the page itself. Beside the list it is narrow, so side rails drop below (`@container detail`).

Bugun's page is the next lesson's card and the facts strip; today's lessons and the queue are in the list. `#/kutayotgan` is the whole queue. Pages that share one sidebar item get a `.subnav` row under the title.

A page is: title with one context line and at most one primary button; the age line if the site's data is old; the lead; the main object; folded detail.

## Colour

Tokens live in `web/css/tokens.css`, light and dark; the dark values are written once under `data-theme="dark"`, which `theme.js` sets before first paint (saved choice, else the system). Components use token names, never literals.

| Token | Job |
|---|---|
| `--bg` / `--bg-side` / `--bg-sunk` / `--bg-raise` | page; top bar; hover, tracks, table header, segments; floating surfaces |
| `--line` / `--line-strong` / `--control` | hairlines; button borders; input and select borders (3:1 or better) |
| `--text` / `--muted` | text (17.9:1 / 6.0:1 on white) |
| `--accent` / `--ink` | indigo: the primary button, selection, current item, meters (`#4B57C8` light, `#8E96F0`/`#5560CF` dark) |
| `--link` | inline links |
| `--bg-list` / `--bg-selected` | the list pane; the selected row |
| `--ok` / `--warn` / `--bad` and `*-soft` | taken or confirmed; old or estimated; needs action now |
| `--c1`..`--c8` | subject colours: only the timetable and the teaching load |

Red is only for what can be acted on now. A problem is one `.notice-line` (icon, lead word, where), never a tinted banner; ten identical problems are one count. Colour is never the only signal: an icon or a word goes with it.

## Type, space, shape

Geist (variable, self-hosted in `web/fonts/geist-variable.woff2`, OFL). Sizes in `web/css/tokens.css`: `--t-metric` 38, `--t-title` 24 at weight 600 and -0.045em, `--t-stat` 24, `--t-head` 18, `--t-body` 14, `--t-small` and `--t-label` 13, `--t-micro` 12; bold is weight 650. Figures are proportional by default (Inter, the previous face, widened hyphens under `tnum`), and tabular digits are set only on numbers that stack or tick (`td.num`, big figures, counters; the list sits under `.mono` in `app.css`). Codes, times and rooms use the UI face, not monospace; `--font-mono` is only for `.kbd-sm`. A 4px grid (`--s1`..`--s8`). Radii 6 / 8 / 12 / 16, and full for pills and counters. Light is a #FAFAFA page with white surfaces and #EAEAEA hairlines; dark is black with #111 surfaces. Cards are flat: a hairline and no shadow. The primary button is black in light and near-white in dark. Notices (`.notice-line`, `.missing`) are surface lines with a coloured icon and lead word, never tinted banners.

The one memorable element is the list beside the page: the day stays in view while a lesson is open. Surfaces are flat with hairlines; the sidebar is a light grey in light and near-black in dark.

## Components

- `.facts-strip` / `.fact`: totals as one quiet row of five linked figures under the home slab (Yuklama, Bu hafta, Davomat, Ustama, Ilmiy KPI). No charts or rings on home; a figure turns amber or red only when its page needs action.
- Lesson status glyphs (after Linear's issue states), one family in `ICONS` used wherever a lesson's attendance state shows: `st-todo` empty circle, `st-active` half-filled (Olinmoqda, Tugatilmagan), `st-done` circle check (Olingan, N/M), `st-missed` circle cross (Olinmagan), `st-unknown` dashed circle (Noma'lum). The glyph plus the word carry the state; colour only adds to it.
- Jadval: past days' cards recede to 62% opacity (after Notion Calendar); hover, focus or a clash brings one back. Today and the days ahead carry the week.
- Text density follows Linear, Vercel and Stripe (13-15 px app text): `--t-body` is 14 px.
- No progress rings anywhere: a figure is a number (`.month-big`, `.load-verdict`), a share is a straight bar (`.pace-bar`, `.meter`).
- Yuklama leads with one verdict (`.load-verdict`: `N soat orqadasiz`), one line of hours, and one pace bar; the per-group numbers live in the table. Ilmiy KPI's share of each cap is a meter in the table's *Cheklovdan* column.
- Ustama: when the month closes within three days with open items, a red `.notice-line` (`Oy ertaga yopiladi: …`) leads the page, and the same item leads home's Navbat.
- A clash is written in full only on Jadval; Reja and home say it in one line that links there.
- Avatars and the Og'zaki / Masala tags are neutral: colour on them read as a status.
- `.month-lead`: the lead of Ustama and Ilmiy KPI: one big figure and one sentence.
- `.notice-line` (`.bad`, `.warn`): one-line notices. A clash is `Ustma-ust: <when> <what>`; several fold into a list.
- `.subnav`: underline tabs for a shared top-bar tab, with a count pill where one matters.
- A lesson (`.lesson`): a compact roll bar (count, meter, Hammasi keldi, Baho, finish; topic and absent pills), then the roster, so 18 students fit at 1366x768.
- Roll call (`.roster`): a present student is a quiet check (green icon, grey word); the absent pill restores with an undo icon; an absent one is red with the word *Kelmadi*; the grade column is drawn only when someone has a grade or the teacher turns it on; two columns from 1200px for groups over 16. Arrows walk rows, Ctrl+Enter finishes.
- `.today-card` (home lead): the next lesson with its one action.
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
