---
name: "ustoz"
description: "Linear / Attio Inset App Shell — architectural zinc rail framing a rounded pure-white desktop canvas, solid Obsidian focus deck, and sapphire accents."
colors:
  architectural-zinc-shell: "#F2F3F5"
  pure-canvas: "#FFFFFF"
  subtle-surface: "#F8F8FA"
  sunk-surface: "#F1F2F4"
  hover-surface: "#E9EAEF"
  frame-hairline: "#DCDDE3"
  subtle-hairline: "#E6E7EB"
  strong-border: "#D1D3DB"
  control-border: "#9EA2B0"
  obsidian-ink: "#111215"
  slate-secondary: "#3F424D"
  muted-ash: "#5C606E"
  sapphire-accent: "#254EDA"
  sapphire-brand: "#2F5BF0"
  sapphire-tint: "#EEF2FF"
  sapphire-border: "#C7D2FE"
  obsidian-spotlight: "#141519"
  obsidian-spotlight-surface: "#202229"
  obsidian-spotlight-border: "#2A2D36"
  obsidian-muted: "#B4B8C5"
  emerald-ok: "#046C4E"
  emerald-tint: "#ECFDF5"
  amber-warn: "#92400E"
  amber-tint: "#FEF3C7"
  crimson-bad: "#B91C1C"
  crimson-solid: "#C81E1E"
  crimson-tint: "#FEF2F2"
  dark-shell: "#09090B"
  dark-canvas: "#111215"
  dark-subtle: "#17191E"
  dark-frame: "#272A33"
  dark-text: "#F4F5F7"
  dark-text-secondary: "#C8CCD6"
  dark-muted: "#8E93A2"
  dark-sapphire-accent: "#819BFF"
  dark-obsidian-spotlight: "#181B23"
  spot-live-bg: "#172542"
  spot-live-fg: "#93C5FD"
  spot-warn-bg: "#2E2311"
  spot-warn-fg: "#FDE68A"
  spot-bad-bg: "#36171B"
  spot-bad-fg: "#FCA5A5"
  spot-ok-bg: "#102B22"
  spot-ok-fg: "#6EE7B7"
typography:
  display:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.375rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  figure:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.025em"
  count:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  compact-title:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  stat:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  subhead:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.32
    letterSpacing: "-0.015em"
  body:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  small:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
  label:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0em"
  micro:
    fontFamily: "\"Onest\", \"Onest Fallback\", ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0em"
rounded:
  hair: "2px"
  nano: "3px"
  xxs: "4px"
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "14px"
  full: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "20px"
  s6: "24px"
  s7: "32px"
  s8: "48px"
  card-pad: "18px"
components:
  button-primary:
    backgroundColor: "{colors.obsidian-ink}"
    textColor: "{colors.pure-canvas}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.pure-canvas}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "36px"
  button-spotlight-cta:
    backgroundColor: "{colors.pure-canvas}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "36px"
  card:
    backgroundColor: "{colors.pure-canvas}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.lg}"
    padding: "18px"
  focus-deck:
    backgroundColor: "{colors.obsidian-spotlight}"
    textColor: "{colors.pure-canvas}"
    rounded: "{rounded.lg}"
    padding: "20px 22px"
  input:
    backgroundColor: "{colors.pure-canvas}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "36px"
---

# Design System: ustoz

## Overview

**Creative North Star: "Architectural Zinc & Obsidian Command"**

`ustoz` is a desktop-first Uzbek university teacher workspace for Osiyo Xalqaro Universiteti (`digital.oxu.uz` data alongside the teacher's own classroom roll calls, plans, LMS video status, scientific KPI, and monthly bonus). The interface uses the **Linear / Attio Inset App Shell**: an architectural cool-zinc outer rail frames a single crisp, rounded, pure-white inset canvas window (`#FFFFFF` light / `#111215` dark) rather than full-bleed tinted chrome or boxed sub-cards.

Every viewport is governed by quiet clarity and fast triage. Instead of competing loud buttons, `Bugun` elevates exactly one active or upcoming lesson inside a solid Obsidian Focus Deck (`#141519` light / `#181B23` dark) with a single high-contrast white primary action, surrounded by calm zinc lists, a neutral 6-day week grid, and a unified 4-column Mercury-style metric strip.

**Key Characteristics:**
- **Framed Inset Workspace:** A `224px` minimal navigation rail rests directly on the zinc outer shell (`#F2F3F5` light / `#09090B` dark), enclosing a `14px`-rounded inset workspace window with a sticky `52px` context bar.
- **Single Obsidian Focal Anchor:** One solid dark spotlight card leads `Bugun` (`Davomatni tugatish` / `Davomatni boshlash`) with zero duplicate big primary CTAs in the schedule list beneath it.
- **Calm Architectural Hairlines:** Depth comes primarily from surface value steps and `1px` crisp borders (`#E6E7EB` inner, `#DCDDE3` window frame) rather than heavy drop shadows.
- **Honest Tabular Numerals:** All figures stay crisp in self-hosted `Onest` with `tabular-nums` reserved strictly for numeric columns, percentages, counts, and metrics.

## Colors

Neutral architectural zinc carries 90% of the viewport so Obsidian ink, sapphire-indigo interaction markers, and strict AA semantic states stand out immediately.

### Primary
- **Sapphire Accent** (`{colors.sapphire-accent}` in light; `{colors.dark-sapphire-accent}` `#819BFF` in dark): Reserved exclusively for interactive links, active rail icons, active subnav indicators, chart bars, and `:focus-visible` outlines (`#2F5BF0` brand fill ring).
- **Obsidian Ink** (`{colors.obsidian-ink}` in light; `{colors.dark-text}` in dark): Primary readable text, headings, filled roll-call checkmarks, and standard primary buttons (`O'tkazib bo'lmas` high-contrast solid actions).

### Neutral
- **Architectural Zinc Shell** (`{colors.architectural-zinc-shell}` light / `{colors.dark-shell}` dark): Outer window field (`body`, `.app-shell`) holding the left navigation rail.
- **Pure Canvas & Elevated Surfaces** (`{colors.pure-canvas}` light / `{colors.dark-canvas}` dark): Inset workspace background and default card surface, supported by `{colors.subtle-surface}` (`#F8F8FA`) for quiet panels, hover states (`#E9EAEF`), and sunken segmented tracks (`#F1F2F4`).
- **Hairline Frames & Borders**: `{colors.subtle-hairline}` (`#E6E7EB`) for internal table dividers and cards; `{colors.frame-hairline}` (`#DCDDE3` light / `{colors.dark-frame}` dark) for the inset workspace window border and selected sidebar pill.
- **Text Hierarchy**: `{colors.obsidian-ink}` primary text, `{colors.slate-secondary}` secondary copy, and `{colors.muted-ash}` (`#5C606E` light / `{colors.dark-muted}` `#8E93A2` dark) metadata and breadcrumb hierarchy.
- **Semantic States**: Green `{colors.emerald-ok}` on `{colors.emerald-tint}` (`Tasdiqlandi`, `Olingan`), Amber `{colors.amber-warn}` on `{colors.amber-tint}` (`Tugatilmagan`, `Jarayonda`, stale warning), and Crimson `{colors.crimson-bad}` / `{colors.crimson-solid}` on `{colors.crimson-tint}` (`Olinmagan`, unread badge, urgent queue).
- **Subject Palette (`--c1`..`--c8`)**: Used solely as subtle left accents, tiny lesson dots, and timetable slot fills inside `Jadval`, `Yuklama`, and `Bugungi darslar`. Student avatars and `Og'zaki` / `Masala` pills remain neutral zinc.

### Named Rules
**The One Primary Accent Rule.** Sapphire indigo (`{colors.sapphire-accent}`) stays strictly under 10% of any viewport for interactive cues, links, and active states; never tint large navigation blocks or full-card backgrounds in saturated blue.
**The Solid Spotlight Rule.** The Obsidian Focus Deck (`{colors.obsidian-spotlight}`) is strictly flat and opaque dark ink with pure white CTA ink—never use decorative gradients, mesh noise, or blur glow behind primary actions.

## Typography

**Display & Body Font:** Self-hosted variable `Onest` (`web/fonts/onest-latin.woff2`, `onest-latin-ext.woff2`, `onest-symbols.woff2`, OFL), paired with metric-matched `Onest Fallback` (`Arial` / `Liberation Sans` / `Helvetica`, `107.51%` size adjust). No third-party font CDNs are permitted under strict CSP.

**Character:** Geometric warmth with native support for the Uzbek modifier apostrophe (`ʻ`), balancing crisp UI scan speed in dense academic tables with strong display figure authority.

### Hierarchy
- **Display Figures** (`700`, `2.375rem`, line-height `1.1`, tabular): Large hero verdict figures (`Yuklama`, `Ustama`, `Ilmiy KPI`).
- **Metric Strip Numbers** (`700`, `1.375rem`, line-height `1.15`, letter-spacing `-0.02em`, tabular): Unified 4-column figures on `Bugun` (`33.1%`, `94.4%`, `0%`, `6.00`).
- **Page Headline (`h1`)** (`700`, `1.625rem`, line-height `1.15`, letter-spacing `-0.025em`): Single visible `<h1>` per page inside `main`.
- **Card / Section Title (`h2`)** (`600`, `1rem`, line-height `1.32`, letter-spacing `-0.015em`): Card headings, sheet dialog titles.
- **Body** (`400`, `0.9375rem`, line-height `1.5`): Roster names, topic text, settings guidance, capped at `68ch` measure on readable copy.
- **Label / Micro** (`500`–`600`, `0.8125rem` / `0.75rem`, minimum font size `12px`): Breadcrumbs (`0.875rem`), nav groups, table headers, keyboard shortcut hints, and status badges.

### Named Rules
**The `12px` Floor Rule.** No rendered UI text—badges, shortcut badges, timestamps, or chart labels—drops below `0.75rem` (`12px`).
**The Tabular Figures Rule.** Apply `font-variant-numeric: tabular-nums` on table `.num` cells, percentages, hours, and `Bugun` metric values while keeping prose numbers proportional.

## Layout

Desktop-first two-column inset application grid spanning minimum `100vh`:
- **Outer Shell Grid (`.app-shell`):** `grid-template-columns: 224px minmax(0, 1fr)` with `10px 10px 10px 0` outer padding over `{colors.architectural-zinc-shell}`. At viewports `<= 1340px`, the rail tightens to `208px` so `1280×720` workspaces preserve full canvas headroom. On viewports `<= 860px`, it collapses cleanly to `60px` icon-rail mode or stacked mobile drawer fallback.
- **Left Navigation Rail (`.sidebar`):** Sticky full-height column carrying brand lockup (`ustoz` + `OXU`), `Kundalik` (`Bugun`, `Kutayotgan` badge, `Jadval`, `2-ATT-25` count), `Hisobotlar` (`Yuklama`, `Ustama`, `Ilmiy KPI`, `LMS`), and pinned bottom footer (`Sozlamalar`, teacher profile chip, logout action).
- **Inset Workspace Window (`.workspace`):** Full-height pure-white card (`border-radius: 14px`, `1px solid {colors.frame-hairline}`) topped by a sticky `52px` glass-tinted context bar (`backdrop-filter: blur(10px)`): breadcrumb (`ustoz / Page`) left; command search (`Qidirish… Ctrl K`), live sync pill + refresh icon, notifications bell with unread dot, and theme toggle icon right.
- **Main Container (`main`):** Centered `max-width: 1220px`, `padding: 24px 28px 64px`, vertical stack gap `20px`.
  - **`Bugun` Asymmetric Workspace:** `.lead` (`1.55fr / 1fr`, gap `18px`) places Focus Deck + `Bugungi darslar` on the left and `Navbat` + `Bu hafta` (`repeat(6, minmax(0, 1fr))` Monday–Saturday pulse tiles) on the right, anchored below by the full-width 4-column Mercury `.facts-strip`.
  - **Container Adaptation:** `@container detail (max-width: 1040px)` stacks detail rails; `@container lesson (max-width: 760px)` stacks the two-column classroom roll-call roster.

## Elevation & Depth

Surfaces rely on tonal hierarchy and `1px` structural borders at rest; shadows are strictly quiet structural hairlines or reserved for floating overlays.

### Shadow Vocabulary
- **Window & Inset Frame (`--shadow-inset`):** `0 1px 3px rgb(9 9 11 / .05)` on `.workspace` in light mode (`none` heavy elevation in dark mode).
- **Active Nav Pill / Segment (`--shadow-pill`):** `0 1px 2px rgb(9 9 11 / .07)` lifting the active sidebar link or segmented toggle tab cleanly above the rail.
- **Floating Dialogs, Toasts & Command Palette (`--shadow-overlay`):** `0 22px 48px -12px rgb(9 9 11 / .24), 0 0 0 1px rgb(9 9 11 / .06)` paired with `dialog::backdrop` scrim (`rgb(9 9 11 / .46)` + `4px` blur) and zero redundant outer CSS border (`border: 0`) so overlays never double-edge.

### Named Rules
**The Flat-By-Default Rule.** Rest cards, tables, metric cells, and focus decks carry `0` drop shadow, relying solely on `1px solid` borders and value separation.

## Shapes

Concentric nested corners scale smoothly from inside out:
- **Outer Workspace Window (`{rounded.xl}` = `14px`):** Rounds the main `.workspace` container inside the `10px` shell gutter.
- **Cards, Focus Deck & Metric Strip (`{rounded.lg}` = `12px`):** Primary content containers inside `main`.
- **Medium Containers (`{rounded.md}` = `10px`):** Theme thumbnail selectors, toast notifications, segmented control trays.
- **Interactive Controls & Nav Items (`{rounded.sm}` = `8px`):** Buttons, inputs, select fields, context-bar triggers, list hover states (`min-height: 32px`–`36px` comfortable desktop targets).
- **Tight Chips & Micro Keys (`{rounded.xs}` = `6px`):** Brand icon badge, `.kbd-sm`, roster checkboxes, bar-chart tracks.
- **Pills (`{rounded.full}` = `999px`):** Status chips, unread sidebar counts, semester progress pill, neutral avatars.

## Components

### Buttons
Minimal tactile buttons with `140ms` color/border transitions and `scale(.985)` active press feedback:
- **Shape:** `{rounded.sm}` (`8px`), `min-height: 36px` (`32px` for `.small` and context-bar buttons).
- **Primary:** Solid `{colors.obsidian-ink}` fill with pure white ink in light mode (inverted light ink on `#111215` in dark mode), bold weight `600`; inside `.focus-deck`, inverted pure white `{colors.pure-canvas}` fill with `#111215` ink.
- **Secondary / Default:** `{colors.pure-canvas}` surface, `1px solid {colors.strong-border}` border, shifting to `{colors.subtle-surface}` and darker border on hover.
- **Ghost (`.quiet`):** Transparent rest state, tinting to `{colors.hover-surface}` on hover.
- **Mini Table Actions (`.step-edit`):** Subtle bordered pill buttons (`min-height: 28px`, `{colors.subtle-surface}` background, `1px solid {colors.subtle-hairline}`) cleanly separating interactive controls (`Bajarib bo'lmaydi`, `Bosqichlar`) from status chips above them.

### Chips & Status Pills
Compact pill tags (`{rounded.full}`, `12px`, `font-weight: 600`) pairing semantic fill + border + glyph:
- `ok`: Emerald ink & tint (`Tasdiqlandi`, `Olingan`, `Saytda`).
- `warn`: Amber ink & tint (`Jarayonda`, `Tugatilmagan`).
- `bad`: Crimson ink & tint (`Olinmagan`, `Shoshilinch`).
- Neutral chip: `{colors.subtle-surface}` fill with `1px` subtle border (`Bajarilmagan`, `Bajarib bo'lmaydi`).

### Cards / Containers
- **Default Card (`.card`):** `{colors.pure-canvas}`, `1px solid {colors.subtle-hairline}`, `{rounded.lg}` (`12px`), `padding: 18px`. Flush data-table cards (`.card.flush`) clip overflowing corners cleanly around sticky `thead` headers (`position: sticky; top: 52px`).
- **Triage Lists (`.tasks`):** `1px` top dividers (`li + li`), centered icon + flexible label + muted right chevron (`forward`) revealing hover translation (`+2px`).

### Inputs / Fields
- **Style:** `height: 36px`, `{rounded.sm}` (`8px`), `1px solid {colors.strong-border}`, `{colors.pure-canvas}` background. Custom date fields format visually as `dd.mm.yyyy` (`tabular-nums`) with a calendar trigger icon inside the right padding.
- **Focus:** `2px solid {colors.sapphire-brand}` outline (`outline-offset: -1px` on inputs, `+2px` on external controls).

### Navigation
- **Sidebar Rail Items:** `34px` height, `8px` radius, `9px` icon-text gap. Hover tints to `#E9EAEF`; active `[aria-current="page"]` renders a raised `{colors.pure-canvas}` pill (`1px solid #DCDDE3` + `--shadow-pill`) with sapphire active icon (`{colors.sapphire-accent}`).
- **Subnav Tabs:** Underline tabs (`40px` height) with a `2px` sapphire-brand bottom indicator on the active tab.

### Solid Obsidian Focus Deck & Mercury Metric Strip
- **Focus Deck (`.focus-deck`):** Dark card (`#141519` light / `#181B23` dark, `1px solid #2A2D36`, `20px 22px` padding) holding status pill, lesson time/para, room icon, `1.375rem` bold course title, meta subtitle, optional progress meter, and one prominent white CTA.
- **Mercury Metric Strip (`.facts-strip`):** Single seamless `12px`-rounded card partitioned into 4 equal vertical cells by `1px solid {colors.subtle-hairline}` dividers—each cell links directly to `Yuklama`, `Davomat`, `Ustama`, or `Ilmiy KPI` with a label, subtle trailing chevron, bold tabular figure, mini bar, and single note line.

## Do's and Don'ts

### Do:
- **Do** keep one unambiguous focal primary CTA per screen (the Focus Deck CTA on `Bugun`, `+ Yangi ish` on `Ilmiy KPI`, save/finish inside `Dars`); secondary schedule steps use `.small` buttons.
- **Do** preserve strict AA contrast on all text, borders, breadcrumb separators, and dark-mode surfaces (`min` contrast >= `4.5:1` for small text, >= `3:1` for large text and UI chrome).
- **Do** pass every external subject/topic string through `cleanText()` so Uzbek apostrophes normalize reliably without raw backticks.
- **Do** keep pure inline `<svg>` stroke icons in `ICONS` and avoid third-party styles, inline `style="..."` attributes (Strict CSP allows custom `--var` property updates via JS only), or unapproved external hosts.

### Don't:
- **Don't** add gradients, glow shadows (`box-shadow` with accent color on dark backgrounds), decorative kickers/eyebrows, or thick coloured left accent bars on rounded cards.
- **Don't** nest full bordered cards unnecessarily inside cards when `1px` dividers (`.tasks li + li`, `.facts-strip .fact + .fact`) suffice.
- **Don't** place bordered utility icons inside `@layer layout` before base `button` rules; keep `.ctx-icon`, `.cmd-trigger`, and `.sync-pill` after base button resets in `@layer components`.
- **Don't** invent green status on inferred attendance; preserve honest `Noma'lum` and `Davomatsiz` distinctions.

---

## Honest status

Green means the site or the app confirmed it; red needs action now; amber is old or estimated; grey is not known. Nothing is green on inference alone. A site lesson that ended after the last read of the site's unsaved list is `Noma'lum` (grey, italic): it counts as held, not as taken. `.age-line` sits under the page head of every page fed by the site: nothing under two hours, a quiet line after that, a red one after a day (with *Sinxronlash*), and *Qisman yangilangan* when a sync failed in part.

## Teaching load pace

Total % to one decimal with a point, a verdict (`N soat orqadasiz` / `oldindasiz` / `Rejada` within one para), expected = plan × working days so far ÷ all working days. A week has six working days, Monday to Saturday. The semester is a start date and a number of weeks, set in Sozlamalar (default 14 September, 15 weeks = 90 working days). Part-time groups (S1-KT-22 …) are measured on their own session; closed groups count as expected and held in full; finished groups count normally. Any sum with the course estimate keeps `~`.

## Motion

120–180 ms state changes using `--ease-out` (`cubic-bezier(.2, .8, .2, 1)`). Subtly staged `@starting-style` fades on toasts and dialogs only; no blocking entrance animations on routes or roster tables. Marking attendance is instant; `prefers-reduced-motion` zeros transitions cleanly.
