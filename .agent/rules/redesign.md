# UI Redesign Override Rules

When the user asks for a redesign, overhaul, or UI revamp:
1. DO NOT apply minimal-diff / surgical CSS tweaks. Rewrite the full HTML/component layout structure, spacing scale, typography hierarchy, and CSS architecture from scratch while preserving existing backend logic, routes, IDs, and event handlers.
2. NEVER leave legacy classes, inline styles, or half-migrated sections behind.
3. Implement all interactive states explicitly: hover, active, focus-visible, disabled, empty state, and loading state.
4. Do NOT compress output or skip sections with comments like "keep rest unchanged".
5. Before marking a task complete, verify the rendered page visually using the Browser Agent and fix any alignment, contrast, or spacing defects.
