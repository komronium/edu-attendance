# Workflow-first redesign: design

Status: draft, in progress. Phases 2 to 5 are partly done (see Status). Phase 1 (roll call) waits on the owner.
Date: 2026-11-29. Commit base: `943d6b7`.

## Intent and why

The owner uses the app every day as a trainee teacher: marking attendance in class on a laptop, checking the
day before a lesson, catching up at the desk, and checking the month-end bonus and KPI. They say daily use is
clumsy in all four. The app has been repainted about twelve times in three weeks. The owner chose to fix how
the four workflows behave rather than repaint again.

## Goals

- Roll call, the home page (Bugun), the timetable (Jadval), and navigation and reports each feel fast and
  obvious in real use.
- Nothing is silently wrong: stale or unknown data is visible.
- Works cleanly at laptop widths of 1280 and 1366 px, in light and dark.

## Non-goals

- No new visual identity, fonts, libraries, or build step. The CSP stays strict.
- No change to the backend, API routes, IDs, or the read-only stance toward digital.oxu.uz.
- No new visual language. The current tokens and components stay.

## Anti-goals

- Another full repaint, or a rewrite of `web/app.js` into modules before the workflows are fixed.
- Half-migrated classes or new style labels in the CSS.

## Constraints

- Vanilla JS in `web/app.js`; hand-written CSS in `web/app.css` (cascade layers) and `web/css/tokens.css`.
- Strict CSP: no inline scripts or styles, no third-party hosts.
- Uzbek copy. Confirmed, marked, estimated and unknown stay distinct, and colour is never the only signal.
- `make test` and `make e2e` (18 routes, 2 sizes, 2 themes, timetable at 5 widths, 15 flows) must pass.

## Approaches considered

- **A. Workflow-first (chosen).** Keep the look and tokens. Fix the four workflows in place, then refresh the
  docs. Cheapest and least churn. The owner picked this.
- **B. Full rewrite.** New visual language and CSS from scratch, per `.agent/rules/redesign.md`. Highest risk
  and churn, and the audit found no reason to change the visual direction.
- **C. Structure first.** Split `web/app.js` and add partial rendering, then redesign on top. Slower to show
  results. Partial re-rendering is still a known problem (audit UX-08), to be handled later if it still hurts.

## The design, by phase

**Phase 0: baseline (done).** `make e2e` with `E2E_SHOTS` captured 72 baseline screenshots. Triage found: Jadval
cards broke words mid-word at 1280 px; the Bugun alert list repeated the attendance gap; the roll call looked
dense and readable, with no clear problem visible in the screenshots.

**Phase 1: roll call (`lessonView`, `web/app.js`; roster CSS). Waiting on the owner.** The view already has
optimistic in-place toggling, a find box with Enter-to-mark, arrow-key navigation, two-column rosters for groups
over 16, and Ctrl+Enter to finish. The bulk "Hammasi keldi" action is a quiet link in the right rail. Scope
depends on what the owner says is clumsy.

**Phase 2: Bugun (`homeView`, `web/app.js`).** Done: the two missing-attendance alerts are one item,
"Davomat olinmagan: <course> · N ta dars; saytda · N ta dars". The urgent count drops from five to four.
Open: the sync state is shown in three places (header pill, sidebar footer, and the Keyinroq list). The header
pill and footer are kept; the list item is kept for a sync that was never set up.

**Phase 3: Jadval (`scheduleView`, `web/app.js`; timetable CSS).** Done in `web/app.css`:
- The "×" cancel button no longer reserves 21 px of the card's name. It appears only on hover or keyboard focus.
  Trade-off: it is invisible at rest.
- Cell padding goes from 5 px to 4 px. The period column stays at 112 px, because narrowing it clipped the times.
- At 1280 px, names break at word boundaries, and status and room are fully visible.
Checked at 1366 px: clean. Known limit at 1024 px: the seven-day grid is wider than the workspace, the Yaks
column is cut at the right edge, and some names run past their card borders. 1024 px is outside the goal, so
it is not fixed here. The e2e overflow checks did not catch it.

**Phase 4: navigation and reports.** Done: the load report's "Farq" numbers no longer wrap (`.load td.num`
gets `white-space: nowrap`). Checked: Ustama's month selector shows the year, and its history is collapsed. Not
done: splitting Sozlamalar into three jobs (audit UX-17). Not done: the audit's UX-13, bonus history years, since
the history is collapsed and the month selector already shows the year.

**Phase 5: docs.** Done: `DESIGN.md`, `PRODUCT.md`, `README.md` and `.impeccable/design.json` now say Inter
Variable, the sizes and radii from `tokens.css`, and the colour values from `tokens.css`. `design.json` now lists
`tokens.css` as its source. Not done: removing the legacy alias block and the stale section-header labels in
`app.css` and `tokens.css`. Done since: 35 unused alias tokens removed from `tokens.css` (checked by search
across `web/`, with no uses), and the stale header and section labels in `app.css` and `tokens.css` replaced.

## Calls made (not agreed by the owner)

- Phase 0 triage was done before the owner confirmed it, so Phase 1 is held until they answer.
- The docs refresh is in scope because stale docs drive churn.
- Changing the "×" to appear only on hover trades discoverability for a cleaner card. The owner can reverse it.

## Verification

- `make test`: 36 tests pass.
- `make e2e`: passes after each change, with screenshots saved to the scratchpad.
- Jadval at 1280 px and Bugun at 1280 px were checked by eye. The load report was checked at 1280 px.

## Left to the builder

- Phase 1, once the owner names what is clumsy in roll call.
- Whether to split Sozlamalar (UX-17).
- Jadval at 1024 px: the grid needs a narrower layout or a horizontal scroll inside the workspace.
- The remaining aliases in `tokens.css` (`--t-xs`, `--t-sm` and others) are still used; move them to the new
  names later.
