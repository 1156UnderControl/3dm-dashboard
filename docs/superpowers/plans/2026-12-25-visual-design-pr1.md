# Visual Design PR 1 (fields, alignment, shell, step page) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every text box in the app uses one well-designed field system; the app gets a sidebar shell with the Under Control emblem, a branded login and favicon, aligned layout, and the approved step page (toolbar chips, large title, guidance card, ⋯ menu on cards).

**Architecture:** Tokens live in `src/index.css` (Tailwind v4 `@theme`). `src/ui/common/fields.tsx` provides the field components and `fieldClass`; every existing control moves onto them, and a source-scanning test keeps raw controls out. The `Layout` in `routes.tsx` becomes `AppShell` (`src/ui/shell/`). The step page gets `StepToolbar` replacing the form-like header.

**Tech Stack:** React 19, TypeScript, Tailwind v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-visual-design-design.md` (PR 1 parts: Tokens, Field system, Alignment and layout, App shell, Step page)

## Global Constraints

- No `Co-Authored-By` trailer. Branch `feat/visual-design` from `main`; push and open a PR.
- No new runtime dependencies; the emblem SVG is copied to `public/emblem.svg` from the user's zip (`Logo-Under-Vetor-Certo (1) 1.svg`).
- UI copy in Portuguese. Accessible names of existing actions stay the same (`Concluir etapa`, `Reabrir`, `Confirmar reabertura`, `Status`, `Copiar prompt`, `Apresentar`, `Excluir`, `Histórico`, `Aceitar`, `Rejeitar`), so behaviour tests keep working.
- Brand blue `#0060A5` only for primary actions, selection, links, focus and progress.
- Text ≥ 4.5:1; targets ≥ 28px desktop, 44px touch (`@media (pointer: coarse)`).
- Before push: `npm run lint` (no errors), `npm test`, `npm run build`; then a browser check against the emulators.

## Review Focus

1. Long text in a card field (several paragraphs): the editor grows with the content instead of scrolling inside a 2-line box. Test in Task 1 (`TextArea grows with its content`).
2. A field with a validation message (e.g. Members e-mail invalid): the message is announced and linked to the field. Test in Task 1 (`invalid field links its message`).
3. A raw `<input>`/`<textarea>`/`<select>` added later with ad-hoc classes: the guard test fails. Test in Task 2 (`no raw text controls outside the field system`).
4. Phone width: the sidebar is hidden and ☰ opens it as a sheet. Choosing a step closes the sheet, and Esc closes it. Test in Task 3 (`menu sheet closes on navigation and Esc`).
5. Member (not admin) on the step page: the status chip offers no Concluir/Reabrir. An archived season shows the chips read-only. Test in Task 4 (`toolbar chips respect role and archive`).

---

### Task 1: Tokens and the field system

**Files:**
- Modify: `src/index.css` (add `@theme` tokens; the focus ring uses `--color-brand`)
- Create: `src/ui/common/fields.tsx`, `src/ui/common/fieldClass.ts`, `src/ui/common/fields.test.tsx`

**Interfaces:**
- Tokens (names exactly): `--color-brand #0060A5`, `--color-brand-hover #004E87`, `--color-ink #1E120D`, `--color-label #1d1d1f`, `--color-label-2 #5f5f64`, `--color-placeholder #6e6e73`, `--color-separator rgb(60 60 67 / 0.29)`, `--color-fill #f2f2f7`, `--color-grouped #f5f5f7`, `--color-sidebar #ececef`, `--color-danger #d70015`, `--radius-control 8px`, `--radius-card 12px`, `--shadow-card 0 1px 2px rgb(0 0 0 / .05), 0 0 0 1px rgb(0 0 0 / .04)`. They are available as Tailwind utilities (`bg-brand`, `text-label-2`, `rounded-card`, `shadow-card`…).
- `fieldClass.ts`: `export type FieldSize = 'md' | 'sm'` and `export function fieldClass(opts?: { size?: FieldSize; invalid?: boolean; extra?: string }): string`.
  - Box: white, 1px separator border, `rounded-control`, `px-2.5`, text label, placeholder color.
  - Height: `md` is `min-h-9 text-sm` (44px on coarse pointers via a `.field-touch` rule in CSS); `sm` is `min-h-7 text-[13px]`.
  - Focus: `focus:border-brand focus:ring-3 focus:ring-brand/25 focus:outline-none`.
  - Disabled: `disabled:bg-fill disabled:text-label-2`.
  - Invalid: `border-danger`.
- `fields.tsx` exports `TextField`, `NumberField`, `DateField`, `TextArea`, `SelectField`. Each accepts the native element props plus `{ label?: string; hint?: string; error?: string; size?: FieldSize }`.
  - With `label`, the component renders a `<label>` (13px semibold, label-2) above the control and wires `htmlFor`/`id` via `useId`.
  - `error` renders `<p role="alert">` below in danger color, and the control gets `aria-invalid` and `aria-describedby`.
  - `TextArea`: auto-grows. Style `field-sizing: content` with `min-height` = `rows` lines, plus a fallback that sets `style.height = scrollHeight` on input. `rows` defaults to 3.
  - `SelectField`: `appearance-none`, chevron as a background SVG, padding-right for it.
  - `NumberField`: `tabular-nums`, `inputMode="decimal"`.

- [ ] **Step 1: Write the failing tests** in `fields.test.tsx`:
  - `TextField with label wires the label`: `getByLabelText('E-mail')` is the input.
  - `invalid field links its message`: `error="E-mail inválido"` → `getByRole('alert')` has the text; the input has `aria-invalid="true"` and an `aria-describedby` equal to the alert's id.
  - `TextArea grows with its content`: render with 1 row; fire input with 10 lines; the element's inline `style.height` is set (fallback path).
  - `fieldClass sizes`: `fieldClass({ size: 'sm' })` contains `min-h-7`; the default contains `min-h-9`; `{ invalid: true }` contains `border-danger`.
  - `SelectField renders options and a label`.
- [ ] **Step 2:** Run `npx vitest run src/ui/common/fields.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement the tokens and the components.
- [ ] **Step 4:** Run the file. Expected: PASS.
- [ ] **Step 5:** Commit `feat: design tokens and a shared field system`.

### Task 2: Every control on the field system

**Files:**
- Modify the controls in:
  - `src/routes.tsx` (the season select moves in Task 3, so only touch it there)
  - `src/ui/Admin/{AiSettings,Groups,Members,SeasonSetup,Seasons}.tsx`
  - `src/ui/Step/{AiTools,DecisionMatrix,FieldEditor,ItemCards,PriorityBoard,SimplicityCalculator,StepHeader}.tsx`
- Create: `src/ui/common/noRawControls.test.ts`

**Interfaces:**
- Consumes: `fields.tsx`, `fieldClass` (Task 1).
- `FieldEditor` keeps its props and uses the field components with `size` from a new optional prop `size?: FieldSize` (default `'md'`). `ItemRow` passes `size="sm"`. In cards, the editor gets `className` so its font and line-height match the displayed text (spec "In-place editing").

- [ ] **Step 1: Write the failing guard test** `no raw text controls outside the field system`. It reads every `src/**/*.tsx` that is not a test file and not `src/ui/common/fields.tsx`. The test fails for any `<textarea`, any `<select`, or an `<input` whose tag does not contain `type="checkbox"`, `type="range"`, `type="file"` or `className={fieldClass(`. Use a regex over the source, with a multi-line tag match. The failure message lists `file:line`.
- [ ] **Step 2:** Run `npx vitest run src/ui/common/noRawControls.test.ts`. Expected: FAIL, listing the existing raw controls.
- [ ] **Step 3:** Move each control to `TextField`/`TextArea`/`NumberField`/`DateField`/`SelectField`, or to `fieldClass(...)` for the compact ones. Use the existing `aria-label`s as is.
  - **Forms** (Members, Seasons, Groups, AI settings keys and model, Season setup ranges): `size="md"`, with visible labels where the layout has room. The Members e-mail shows `error="E-mail inválido"` when the submitted value has no `@`.
  - **Tables, calculators, priority cards, 4.2 inputs, sliders' neighbours:** `size="sm"`.
  - Checkboxes, ranges and file inputs keep native controls with `accent-brand` and the focus ring.
- [ ] **Step 4:** Run `npm test`. Expected: PASS, including the guard. Fix any test that queried old structure, without changing accessible names.
- [ ] **Step 5:** Commit `feat: every text box uses the shared field system`.

### Task 3: App shell with the sidebar, login and favicon

**Files:**
- Create: `public/emblem.svg` (copy), `src/ui/shell/AppShell.tsx`, `src/ui/shell/Sidebar.tsx`, `src/ui/shell/Sidebar.test.tsx`
- Modify: `src/routes.tsx` (replace `Layout` with `AppShell`), `src/App.tsx` (drop the header), `src/auth/AuthGate.tsx` (login and denial screens), `index.html` (favicon `/emblem.svg`), `src/App.test.tsx`, `src/auth/AuthGate.test.tsx` (mock `useSteps`)

**Interfaces:**
- `Sidebar({ sid, seasons, steps, current, isAdmin, email, onNavigate })`. Here `steps` is `StepState[]` from `useSteps(sid)`, `current` is the pathname, and `onNavigate?` is called after a link click (it closes the sheet).
- `AppShell` renders the sidebar at ≥900px (`min-[900px]:` utilities), or a top bar below 900px. The top bar has a ☰ button (`aria-label="Abrir menu"`), the emblem and the page title. The button opens the sidebar in a sheet (`role="dialog"`, `aria-label="Menu"`) that Esc or a click outside closes. The main content sits in the centered column `mx-auto w-full max-w-5xl px-4 sm:px-6 py-6`.

Sidebar content (top to bottom):
- `img[src="/emblem.svg"][alt=""]` with "Under Control" and the season name.
- The season `SelectField` (`aria-label="Temporada"`, `size="sm"`).
- "Pipeline".
- For each stage, its uppercase label (`1 · ANÁLISE DO JOGO`…) and its steps as links `/s/<sid>/step/<id>`. Each link shows a status dot and `<id> <title>`, has `aria-current="page"` when current, and carries a visually hidden status text (`(Concluído)` etc.) so the dot isn't color-only.
- At the bottom: Grupos, IA, and for admins Membros and Temporadas; then the user email and "Sair".
- The current item uses `bg-brand text-white`.

Login (signed out): a centered card (vertically and horizontally) with the emblem at 96px, "3DM · Under Control 1156", the text "Entre com a conta Google da equipe." and the primary button "Entrar com Google". The denial screen uses the same card.

- [ ] **Step 1: Write the failing tests**
  - Sidebar `lists stages and steps with status and marks the current one`:
    - with steps state 1.2 `concluido`, the link `1.2 Decomposição do jogo` has the text `(Concluído)`;
    - with current `/s/s1/step/1.2`, it has `aria-current="page"`;
    - the stage label `1 · ANÁLISE DO JOGO` is present;
    - `Membros` is shown only when `isAdmin`.
  - Sidebar `menu sheet closes on navigation and Esc` (AppShell): click `Abrir menu`, then the dialog `Menu` is visible. Click a step link, and `onNavigate` closes it. Open it again and press Escape; it closes.
  - `App.test`: no longer expects the header text. It expects the login card with `img[src="/emblem.svg"]` and `Entrar com Google`.
  - `AuthGate.test`: add `useSteps` to the hooks mock; the existing assertions about `Pipeline`, `Membros` and `Temporadas` still pass.
- [ ] **Step 2:** Run `npx vitest run src/ui/shell src/App.test.tsx src/auth`. Expected: FAIL.
- [ ] **Step 3:** Implement. The sidebar reads stages and steps from `STAGES`/`STEPS` and the statuses from `useSteps`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: sidebar app shell with the team emblem, branded login and favicon`.

### Task 4: Step page: toolbar chips, title, guidance card, conclusion at the end, ⋯ menu

**Files:**
- Create: `src/ui/Step/StepToolbar.tsx`, `src/ui/common/OverflowMenu.tsx`, tests next to them
- Modify: `src/ui/Step/StepHeader.tsx` (becomes the title and guidance block, plus the conclusion section rendered at the end by `StepPage`), `src/ui/Step/StepPage.tsx`, `src/ui/Step/ItemCards.tsx`, `src/ui/Step/StepHeader.test.tsx`, `src/ui/Step/ItemCards.test.tsx`

**Interfaces:**
- `StepToolbar({ stepDef, state, groups, readOnly, isAdmin, onPatch, onClose, onReopen, onCopyPrompt, onPresent })`.
  - Chips: `Grupo <name>` (a `SelectField` `size="sm"` with `aria-label="Grupo"`), `Prazo <DD/MM>` (a `DateField` `size="sm"` with `aria-label="Prazo"`), and status (a `SelectField` `size="sm"` with `aria-label="Status"` and a dot).
  - The status select keeps the rules: no "Concluído" option while open, disabled when closed.
  - Admins get "Concluir etapa" next to the status chip when the step is open, and "Reabrir" when it is closed. The reason form ("Motivo da reabertura", "Confirmar reabertura", "Cancelar") opens below the toolbar.
  - On the right: "Copiar prompt" (secondary) and "Apresentar" (primary).
  - The copy behaviour and the fallback move here from `StepHeader` unchanged.
- `OverflowMenu({ label = 'Mais ações', items: { label: string; onSelect: () => void; destructive?: boolean }[] })`: a "⋯" `Button size="icon"` that opens a small menu (`role="menu"`, items `role="menuitem"`). Esc or a click outside closes it, and Arrow up/down move between items.
- `ItemCards`: "Excluir" and "Histórico" go into `OverflowMenu`. The ✓/✕ buttons for pending AI items stay visible.
- The page order in `StepPage`:
  1. toolbar;
  2. title `<span text-label-2>id</span> title` (28px bold) and the description;
  3. the guidance card (white, `rounded-card shadow-card border-l-4 border-brand`, eyebrow "O que deve conter");
  4. AskManual and SuggestBar;
  5. the blocks;
  6. "Conclusão" (a `TextArea` with a visible label);
  7. "Histórico da etapa".

- [ ] **Step 1: Write the failing tests / update the existing ones**
  - `toolbar chips respect role and archive`:
    - a member sees `Status` with no `Concluir etapa` button;
    - an admin sees it;
    - with `readOnly`, the three chips are disabled and there is no `Apresentar`-adjacent admin action.
  - Move the existing StepHeader tests (status options, Reabrir flow, copy prompt, fallback, Apresentar, guidance visible) to `StepToolbar.test.tsx` / `StepHeader.test.tsx` with the same assertions.
  - ItemCards `rare actions live in the ⋯ menu`: there is no visible `Excluir` until `Mais ações` is clicked. Then `menuitem` `Excluir` calls `deleteItem`, and `Histórico` calls `onHistory`.
  - OverflowMenu `Esc closes and arrows move focus`.
- [ ] **Step 2:** Run `npx vitest run src/ui/Step src/ui/common`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: step page toolbar, large title, guidance card and an overflow menu on cards`.

### Task 5: Alignment pass and browser check

**Files:**
- Modify whatever the check shows as misaligned. Likely candidates: `ItemCards.tsx`, `DecisionMatrix.tsx`, `routes.tsx` (`Home` empty state), `PipelineContainer`/`Pipeline.tsx` (the column), the admin pages and `Loading.tsx`.

- [ ] **Step 1:** Start the emulators and seed data, as in the earlier PRs (members, a season with 1.2 rules and questions, 4.1 archetypes, 4.2 attributes and scores). Run Vite with the emulator env on port 5199.
- [ ] **Step 2:** Screenshot at 1280×900 and at 390×844:
  - login;
  - Pipeline;
  - step 1.2 in work mode and in presentation mode;
  - 4.1;
  - 4.2;
  - Membros.
- [ ] **Step 3:** Check each screenshot against the spec's "Alignment and layout" list: the shared column edges; the 24/12/8/16 rhythm; equal control heights in rows; card internals aligned; numbers right-aligned and checkboxes centered in tables; login and empty states centered. Fix what fails. For each fix that has a testable rule (e.g. an empty state is centered → `justify-center`/`text-center` classes present), add a test first.
- [ ] **Step 4:** Run `npm run lint && npm test && npm run build`. Expected: green; lint shows only the 3 warnings that already existed.
- [ ] **Step 5:** Commit `fix: align the content column, controls and cards across screens`. Stop the emulators, push `feat/visual-design` and open the PR (in Portuguese, with before/after notes).
