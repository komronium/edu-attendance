---
name: "ustoz"
description: "Dark, warm and calm by default: a warm dark page with a darker side menu, cards one step lighter, hairline borders, no shadow; a terracotta accent, highlighted items in dark copper with peach text; one sans-serif (Inter) for everything. A light theme with the same roles."
colors:
  dark-page: "#1F1E1D"
  dark-sidebar: "#1A1918"
  dark-card: "#2B2A28"
  dark-border: "#3A3836"
  dark-text: "#ECE9E2"
  dark-text-secondary: "#A8A39A"
  dark-accent: "#DB8460"
  dark-selected: "#6B3423"
  dark-selected-text: "#F3C2A6"
  light-page: "#FAF9F5"
  light-sidebar: "#F3F1EB"
  light-card: "#FFFFFF"
  light-border: "#E6E2D9"
  light-text: "#28251F"
  light-text-muted: "#69625A"
  light-accent: "#A94F24"
  light-selected: "#F6E3D8"
  light-selected-text: "#6B3423"
  ok: "#86C796 / #2B6A3C"
  warn: "#E2B45C / #8A5200"
  bad: "#F2948A / #B0281F"
typography:
  heading: "the body font, 600 (no serif anywhere)"
  body: "\"Anthropic Sans Text\" where installed (system font, not served), else \"Inter\" — 400/500/600, tabular figures"
rounded:
  control: "12px"
  card: "16px"
  tab: "pill"
spacing: "8px system: 8 / 12 / 16 / 24 / 32"
motion: "fade or short slide, 150–200ms; none under prefers-reduced-motion"
icons: "Lucide, local SVG"
---

# ustoz: design

The values live in `web/css/tokens.css` and nowhere else; `web/UI-RULES.md` says how they are used (one badge
component with four tones, colour only for state, one primary action a page, narrow screens). This page is the
short version of why it looks the way it does.

## Character

A teacher's working notebook, read many times a day between lessons: dark, warm and calm, nothing that shouts
unless something needs doing. The page is a warm dark (`#1F1E1D`), the side menu a step darker (`#1A1918`),
cards and message blocks a step lighter (`#2B2A28`) with a 1px border that is barely there (`#3A3836`), and
there are no shadows. A light theme has the same roles in warm off-white and white.

## Layout

The side menu on the left (sections and search), the work in the middle, and, where a page needs it, a panel on
the right (Bugun, Kutayotgan). Below 820px the side menu goes away for one bar at the top.

## Colour

Neutrals are warm grey-browns. The accent is a warm terracotta (`#DB8460`; `#A94F24` in the light theme) for what
can be clicked: links, focus and the one primary button a page. What is highlighted, the current menu item and
the chosen tab, sits on a dark copper (`#6B3423`) in light peach (`#F3C2A6`). State has its own four tones
(`ok`, `warn`, `bad`, `neutral`); neither accent nor copper is a state, and red means only danger. Subject
colours are muted and appear only as a dot or the timetable card's left edge.

## Type

One sans-serif for everything, headings and the app's name included; no serif anywhere (the owner's choice).
Anthropic Sans Text where the device has it installed, else Inter, self-hosted (`web/fonts`, OFL), latin and
latin-ext only, which covers Uzbek's `oʻ`, `gʻ` and `ʼ`. Figures tabular where they line up.

## Space and shape

An 8px system (8 / 12 / 16 / 24 / 32), 24px inside a card on a desktop and 16px on a phone. Corners: 12px on
controls, 16px on cards and message blocks, pills for tabs and badges. Buttons are quiet: the primary one in the
accent, the rest ghost.

## Themes

Dark is the default. Sozlamalar offers Tungi (default), Kunduzgi and Avto (follows `prefers-color-scheme`).
Only the token values change; no component has its own dark rule.

## Honest status

The look never adds certainty the data does not have: a lesson whose attendance the app cannot know reads
"Noma'lum" in a neutral badge, not a green tick; an estimate carries `~`.
