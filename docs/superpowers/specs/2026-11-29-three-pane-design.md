# Three-pane redesign (direction C): design

Status: approved by the owner on 2026-11-29 (picked from three mockups: A work desk, B lists, C three panes).

## Intent
The owner finds earlier restyles too similar. Rebuild the structure: sidebar, list pane, detail pane, so a lesson
opens beside the day's list instead of replacing the page (references: Linear, Akiflow, Things 3).

## Approaches considered
A. Icon rail, to-do column, permanent week canvas, drawer: cramped at 1366 px. B. Things-like single column:
simple, but roll call and timetable stay separate pages. C (chosen). Three panes.

## Design
- Sidebar: Kutayotgan, Bugun, Jadval, the course group, Yuklama, Ustama, Ilmiy KPI, Sozlamalar; search, sync,
  notifications, theme and logout at the bottom. It collapses to icons at 1100 px and below.
- List pane (only on Bugun, a lesson, a student): Hozir / Keyingi, Olinmagan, Kutayotgan ishlar, Tugagan; on a
  student page, the group's students. Rows link; starting attendance is an explicit button, never a row click.
- Detail pane: the existing views. The lesson view gets a top roll bar (count, topic, finish) instead of a side rail.
- Indigo accent for selection and primary actions; light and dark follow the system; Geist stays.
- New route #/kutayotgan: everything pending in one page. No backend or API change.

## Non-goals
Backend, routes' behaviour, data, copy rules (confirmed / marked / estimated / unknown stay distinct).

## Verification
make test, make e2e (kutayotgan added to ROUTES), screenshots at 1280 and 1440 in both themes.
