# The Answer Sheet in attendance: design

Status: approved by the owner on 2026-11-29 ("take the design from ../multilevel-prep", full scope).

## Intent
One design language across the owner's two apps: the visual system and shell of multilevel-prep
(its DESIGN.md, "The Answer Sheet"), applied to attendance.

## Approaches considered
A. Full: its top bar, sheets, inks, bubbles and Onest; the three panes go. (Chosen.)
B. Look only, keeping the three panes. Rejected by the owner.

## Design
- Two inks: dropout blue (form: card titles, table headers, labels, bubble outlines, focus) and graphite
  (the teacher's layer: text, marks, primary action, selection). Green: taken or confirmed. Amber: old or
  to do. Red: needs action now.
- Sheets: 1px rules, radius 3/4/6, no shadows except floating menus. Paper #F6F7F5, sheet white.
- Shell: 60px top bar, nav items with a bubble filled on the current page, Ctrl K, sync status, a More menu.
- Bugun: "Bugungi reja" with numbered bubbles, the first open step live with the only primary button; Navbat
  and Bu hafta (day bubbles) beside it; one ruled strip of figures.
- Roll call: each student's mark is a bubble: filled graphite = keldi, empty red = kelmadi.
- Onest (self-hosted, OFL). Sero Pro is not used: it is a commercial face.

## Non-goals
Backend, API, routes, data rules.

## Verification
make test, make e2e (plan-sheet flows replace the list-pane flows), screenshots in both themes.
