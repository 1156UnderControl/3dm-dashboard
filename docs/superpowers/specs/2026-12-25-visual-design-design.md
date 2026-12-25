# Visual design with the team's identity — design

Date: 2026-12-25 · Status: approved by the user in conversation (direction B "barra lateral", step page mockup "TA SHOW", approach "sim").

## Why

The app works but looks plain and generic: slate-gray Tailwind defaults, the title as plain text, no team identity, and, the user's first and strongest complaint, **text boxes that look bad and inconsistent**. The user wants it richer and with the Under Control identity, but **not "webcoded"**: no generic template look. Follow Apple's design guidance (the apple-design skill) and solid front-end practice.

Today: 46 raw `<input>`/`<textarea>`/`<select>` across 15 files, each with ad-hoc Tailwind classes (`rounded border px-2 py-1`, `h-7 … text-xs`, …), no shared label/focus/disabled/error treatment.

## Goals

1. **Text boxes, everywhere, first.** One field system for text, long text, number, date, select, used by every form, card editor, table cell, calculator and toolbar. Consistent size, label, focus, placeholder, disabled and error states; long text grows with its content; editing in a card happens in place without the text jumping.
2. **Alignment:** one centered content column, one spacing scale, cards and controls aligned to shared edges and heights, single-item screens centered (see "Alignment and layout").
3. An app shell with a sidebar (direction B): emblem and season at the top, Pipeline, the 14 steps grouped by stage with a status dot each, the current step highlighted; a ☰ menu on phones.
4. Brand: the round emblem (`Logo-Under-Vetor-Certo (1) 1.svg`) in the sidebar, login and favicon; colors from the logo.
5. Step page as in the approved mockup: compact toolbar (group, deadline, status chips; Copiar prompt; Apresentar as the one primary button), large title, "O que deve conter" card with a brand stripe, cards in blocks, rare actions in a "⋯" menu.
6. Later (PR 2): Pipeline with summary numbers and grouped lists; presentation mode with the emblem; 4.2 matrix and admin screens restyled.

## Non-goals

- Dark mode (tokens are ready for it; not built now).
- Component libraries (shadcn, Material, Radix themes…): they are what makes sites look "vibe-coded"; no new UI dependencies.
- Rewriting screens from scratch; changing data, behaviour or copy beyond what the layout needs.
- The articulated "robot-arm rail" of direction A (not chosen).

## Anti-goals

- A template look: no gradients, glassmorphism in content, neon accents, heavy shadows, cream-and-serif or black-and-acid palettes.
- Losing anything that works: live editing, presence, per-field saves, history, AI accept/reject, the 233 tests.
- Brand color everywhere: blue is for primary actions, selection, links, focus and progress only (Apple `branding`: brand color saved for primary actions and status).

## Approaches considered

(Chosen) **Own design system on the existing Tailwind**: tokens in one place, a new app shell, the existing components moved onto shared field/button/card primitives. (Rejected) a ready-made component library: generic look, new dependencies. (Rejected) rewriting the screens: risk to working behaviour for a gain the chosen path already gives.

## Tokens (Tailwind v4 `@theme` in `src/index.css`)

| Token | Value | Use / check |
|---|---|---|
| `--color-brand` | `#0060A5` | primary buttons, links, focus, selection, progress. White on it 6.4:1; it on white 6.4:1 |
| `--color-brand-hover` | `#004E87` | hover/pressed |
| `--color-ink` | `#1E120D` | logo dark; headings may use `#1d1d1f` |
| `--color-label` | `#1d1d1f` | body text |
| `--color-label-2` | `#3c3c43` at 73% on white ≈ `#5f5f64` | secondary text (≥ 4.5:1) |
| `--color-placeholder` | `#6e6e73` | placeholders (4.6:1 on white) |
| `--color-separator` | `rgb(60 60 67 / 0.29)` | field borders, hairlines |
| `--color-fill` | `#f2f2f7` | disabled fields, subtle fills, hover |
| `--color-grouped` | `#f5f5f7` | page background |
| `--color-sidebar` | `#ececef` | sidebar |
| status | green `#34c759` (dot only), brand (in progress), orange `#ff9500` (dot only), gray `#c7c7cc` | status dots always paired with the status text |
| radii | control 8px, card 12px, pill 999px | |
| shadow-card | `0 1px 2px rgb(0 0 0/.05), 0 0 0 1px rgb(0 0 0/.04)` | cards and grouped lists |
| type | system stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, …`); body 14px; titles 28px bold −0.02em; section 13px bold; captions 12px; `tabular-nums` for numbers | |

## Field system (PR 1 core)

One module, `src/ui/common/fields.tsx`, used by every control:

- **Sizes:** `md` 36px tall (forms, toolbars, card editors), `sm` 28px (tables, calculators, chips). On touch screens (`@media (pointer: coarse)`) `md` becomes 44px.
- **Box:** white background, 1px `--color-separator` border, 8px radius, 10px horizontal padding, 14px text (`sm` 13px), `--color-label` text, `--color-placeholder` placeholder.
- **Focus:** border `--color-brand` and a 3px ring `rgb(0 96 165 / 0.25)`; no layout shift.
- **Disabled / read-only:** `--color-fill` background, secondary text, no border emphasis.
- **Invalid:** red border (`#d70015`) and the message below in 12px red, linked with `aria-describedby`.
- **Label above** the box (13px semibold, `--color-label-2`), optional hint below (12px); labels are real `<label>` elements (or `aria-label` where the layout has no visible label, as in table cells).
- **Long text** grows with its content (CSS `field-sizing: content` where supported, a small autosize fallback otherwise), min 3 lines in forms, 1 line in cards.
- **Select** uses the same box with a custom chevron (`appearance: none`).
- **Number** fields use `tabular-nums`; right-aligned in tables.
- **In-place editing in cards:** the displayed text and its editor share font, size and line-height, so clicking a field turns it into a box around the same text without it moving.
- Components: `TextField`, `TextArea`, `NumberField`, `DateField`, `SelectField`, plus `fieldClass({ size, invalid })` for the rare raw control. They accept the normal input props.
- **Applied to all 46 controls** in the 15 files (forms in Members/Seasons/Groups/AI settings/Season setup; step header; cards via `FieldEditor`; tables via `ItemRow`; priority board; 4.2 matrix, calculators and sliders' neighbours; Ask the manual; Suggest instruction; image picker label). Checkboxes and range sliders get brand `accent-color` and focus ring, not the box.

## Alignment and layout (PR 1, applies everywhere)

Requested explicitly by the user: everything aligned, things centered where they should be, cards centered.

- **One content column.** Page content sits in a centered column (`max-w-5xl`, 24px side padding, 16px on phones) to the right of the sidebar; toolbars, titles, guidance, blocks and cards all share its left and right edges, so nothing pokes out or starts at a different x.
- **One spacing scale:** 4, 8, 12, 16, 24, 32px. Vertical rhythm: 24px between sections, 12px between a section title and its content, 8px between cards, 16px inside cards.
- **Cards fill the column** (same width as the toolbar and the guidance card); in presentation mode the two-column grid is centered in a wider column. Card internals: title, badges and actions on one baseline-aligned row; field labels and values left-aligned to the same inset.
- **Controls line up:** fields, buttons and chips in a row share one height (36px, or 28px in `sm` rows) and are vertically centered; labels sit above their field, left-aligned with it; groups of fields use a grid so edges align across rows.
- **Tables:** header and cells share padding; text left, numbers right (`tabular-nums`), checkboxes and grade inputs centered in their columns.
- **Centered where it is the only thing on screen:** the login card, empty states ("Nenhum…" with their action) and loading skeletons are centered horizontally in the content column; the login card also vertically.
- Icons and status dots are vertically centered with their text; the sidebar items share one left inset.

## App shell (PR 1)

- Left sidebar ≥ 900px (skill suggestion for the breakpoint): emblem + "Under Control" + season name (season switcher as a select in the sidebar), "Pipeline", then the stages as small uppercase group labels with their steps, each with a status dot and the step id + short title; current item highlighted in brand blue with white text; Grupos, IA and admin links (Membros, Temporadas) at the bottom; user email and "Sair".
- Below 900px: a top bar with ☰ (opens the sidebar as a sheet over the content), the emblem and the page title.
- The old top header and nav are removed.
- Login screen: emblem large, "Entrar com Google" as the primary button, centered on the grouped background.
- Favicon: the emblem (SVG), `index.html` title kept.

## Step page (PR 1)

- Toolbar: chips for Grupo, Prazo, Status (each opens its select / date in place; admins also see Concluir/Reabrir from the status chip menu), then Copiar prompt (secondary) and Apresentar (primary).
- Title "<id> <title>" 28px bold, id in secondary color; description below.
- "O que deve conter": white card with a 4px brand left stripe.
- Conclusão moves to the end of the page with the step's close/reopen action.
- Cards (ItemCards): 12px radius, card shadow, "⋯" menu with Excluir and Histórico; AI items keep ✓/✕ visible.

## PR 2 (later, same tokens)

Pipeline as grouped lists by stage with summary tiles (Concluídas X de 14, Próxima entrega, Itens da IA para revisar); presentation mode with the emblem and the new type; 4.2 matrix, calculators and admin lists restyled.

## Constraints

Static SPA, Tailwind v4, React 19; no new runtime dependencies (the emblem SVG is copied into `public/`). UI copy Portuguese. All text ≥ 4.5:1 contrast; 28px minimum targets on desktop, 44px on touch. Reduced motion respected (the sheet opens without animation when reduced). Each PR: lint, tests, build green; checked in the browser against the emulators before opening.

## Left to the builder

Exact spacing within the 4/8/12/16/24 scale; the autosize fallback; the ⋯ menu implementation (a small popover with keyboard support); which existing tests need new accessible names.

## PR 2 — Pipeline in rows (decided 2026-12-25, mockup option B)

The pipeline stops being kanban columns. Top: three summary tiles — "Etapas concluídas X de 14" with a progress bar, "Próxima entrega DD/MM · <step id>" (earliest deadline of an unfinished step), "Itens da IA para revisar N". Below: one white grouped block per stage, with the stage name, a progress bar and "X de N" in its header and a collapse toggle (`aria-expanded`); inside, one row per step linking to it: status dot (with hidden status text), "<id> <title>", group name, deadline ("DD/MM", or red "DD/MM · atrasada" when past and not concluded, or "sem prazo"), initials of people on the step now, and a purple "N da IA" badge when AI items await review. Same tokens as PR 1.

## Queued — dynamic pages per competition/person (user idea, 2026-12-25)

The filled spreadsheet has extra tabs the team creates on the fly: one per person for 1.3.2 ("Rafa", "Penna", "Maus", "Victor") and per competition ("1.3.2.1 Classificatórias da BRB"), each imagining the alliance's robots and the ideal robot for that event. The app should let the team create such pages dynamically. To be brainstormed after PR 2.
