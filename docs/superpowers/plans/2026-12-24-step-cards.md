# Step Cards, Presentation and Prompts (PR 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every list step shows its items as cards grouped into named blocks, edited by clicking a field. A full-screen "Apresentar" mode is for team meetings. "Copiar prompt" hands Claude a ready prompt. Step 1.1 gets a field image and step 1.3 a calculator link.

**Architecture:** Card behaviour is driven by a `card` config on each `ItemKindDef` in the template. A new `ItemCards` component renders blocks and cards from that config. Field display and editing are extracted from `ItemRow.Cell` into `FieldEditor`/`FieldValue`, which the table and the cards share. `StepPage` uses `ItemCards` for kinds with `card` config, keeps `ItemTable` for the rest (5.2, 4.2 attributes, the priority board), and renders a `StepPresentation` overlay when presenting.

**Tech Stack:** React 19, TypeScript, Tailwind v4, Vitest + Testing Library, Firestore (existing `data/items` helpers).

**Spec:** `docs/superpowers/specs/2026-12-24-spreadsheet-workflow-design.md` (section "PR 2 — Cards, presentation, prompts")

## Global Constraints

- No `Co-Authored-By` trailer. Branch `feat/step-cards`; push and open a PR.
- UI copy in Portuguese; game terms in English.
- Keep live collaboration: saves go through `updateItem` per field on blur, presence via `setPresence(sid, { stepId, field })`, history through the existing item helpers.
- Before push: `npm run lint` (no errors), `npm test`, `npm run build`.
- Use `Button`, `buttonClass` and `Skeleton*` from `src/ui/common/`; keep 28 px minimum targets and 4.5:1 text contrast.

## Review Focus

1. Two people editing the same card: a field another person is editing shows "<nome> está editando", and my open draft is not replaced by their saved value while I type. Test in Task 3 (`shows who is editing a field`).
2. An item whose `groupBy` value is empty or not in `groupOrder`: it appears in a trailing "Sem <label>" block (empty) or in its own block after the known ones, never disappears. Test in Task 3 (`items outside the known groups still show`).
3. Archived season (`readOnly`): no add/edit/accept controls in cards or the presentation; clicking a field does nothing. Test in Task 3 (`read-only cards cannot be edited`).
4. Clipboard unavailable (insecure context or permission denied): "Copiar prompt" shows the prompt in a text area to copy by hand instead of failing silently. Test in Task 5 (`falls back to showing the prompt when clipboard fails`).
5. Esc inside an open field editor in presentation mode: it cancels the edit and does not close the presentation. A second Esc closes it. Test in Task 6 (`Esc cancels an edit before closing`).

---

### Task 1: Card config, new kinds, placeholders and prompts in the template

**Files:**
- Modify: `src/threedm/template.ts`
- Test: `src/threedm/template.test.ts` (create if missing; otherwise extend)

**Interfaces:**
- Produces, in `template.ts`:
  - `ColumnDef` gains `placeholder?: string`.
  - `export interface CardDef { title: string; badges?: string[]; groupBy?: string; groupOrder?: string[]; groupLabels?: Record<string, string>; tags?: string[]; muted?: string[] }`. Every value is a column key of the same kind, except the `groupOrder`/`groupLabels` entries.
  - `ItemKindDef` gains `card?: CardDef`.
  - `StepDef` gains `prompt?: string`.
- Card configs, exact:
  - `scoring`: `{ title: 'acao', badges: ['periodo', 'pontos'], muted: ['observacao'] }`.
  - `rp`: `{ title: 'nome', badges: ['depende_alianca'] }`.
  - `rule`: `{ title: 'regra', badges: ['penalidade'], groupBy: 'categoria', groupOrder: ['Gameplay', 'Robô', 'Bumper', 'Outros'], groupLabels: { Gameplay: 'Regras de jogo', 'Robô': 'Regras do robô', Bumper: 'BUMPER', Outros: 'Outras regras' }, muted: ['texto'] }`.
  - `question`: `{ title: 'pergunta', muted: ['citacao'] }`, with the kind label changed to `'Burning question'`.
  - `scenario`: `{ title: 'nome', badges: ['pontuacao'] }`.
  - `role-scenario`: `{ title: 'autor', groupBy: 'nivel', groupOrder: <its enum options> }`.
  - `skill`: `{ title: 'habilidade', groupBy: 'categoria', tags: ['kpis'] }`.
  - `reference`: `{ title: 'acao', badges: ['jogo_ano'], muted: ['observacoes'] }`.
  - `auto`: `{ title: 'nome', badges: ['tempo_s', 'pontos_solo', 'pontos_alianca'] }`.
  - `role`: `{ title: 'papel' }`.
  - `prototype`: `{ title: 'conceito', badges: ['fidelidade'], groupBy: 'subsistema', muted: ['obs'] }`.
  - `archetype`: `{ title: 'nome' }` (rendered by `ArchetypeCard`, Task 4).
  - `requirement`: `{ title: 'requisito', groupBy: 'subsistema' }`.
  - `review`: `{ title: 'subsistema', groupBy: 'data' }`.
  - No `card` on `priority`, `attribute`, `score`, `coverage`, `choice`, `cad`, `budget`.
- New kinds:
  - In 1.1, first in `kinds`: `{ kind: 'field', label: 'Mapa da quadra', columns: [image 'imagem' 'Imagem da quadra (vista de cima)', text 'legenda' 'Legenda'], card: { title: 'legenda' } }`.
  - In 1.3, first in `kinds`: `{ kind: 'calculator', label: 'Calculadora', columns: [link 'link' 'Link da calculadora', longtext 'observacoes' 'Observações'], card: { title: 'link' } }`. The `scenario` kind stays (no data loss).
  - 1.3 `guidance` becomes: 'Cole o link da calculadora de pontuação da equipe (por exemplo, a feita com o Claude a partir do "Copiar prompt") e registre os cenários simulados com a pontuação e o que se conclui deles.'
- Placeholder: `prototype.pergunta` gets `placeholder: 'Ex.: "Qual a compressão ideal (em mm) para a precisão desejada?", não "Ver se chuta longe".'`
- Prompts (`StepDef.prompt`):
  - 1.1: 'Crie, como artefato HTML com SVG, um mapa da quadra visto de cima com as zonas, onde ficam as peças de jogo e onde cada ação pontua, com uma legenda dos pontos por período.'
  - 1.3: 'Crie, como artefato HTML interativo, uma calculadora de pontuação: parâmetros do robô (coleta por segundo, capacidade, fire rate, tempo de deslocamento), cronograma da partida por período e pontuação total, com a opção de comparar cenários.'
  - 1.6: 'Desenhe, como artefato HTML com SVG sobre o mapa da quadra, as rotas de cada autônomo listado, com o tempo estimado de cada trecho e os pontos.'
  - Other steps: none (the builder uses a default ask, Task 5).

- [ ] **Step 1: Write the failing tests**
  - `every card config references columns of its kind`: for every kind with `card`, the keys `title`, `badges`, `groupBy`, `tags` and `muted` are all in `columns.map((c) => c.key)`.
  - `every list step kind has a card`: every kind of the steps with `view === 'table'` has `card`.
  - `1.1 starts with the field image and 1.3 with the calculator link`: the first kind of 1.1 is `field`, its `imagem` column has type `image`; the first kind of 1.3 is `calculator`, its `link` column has type `link`.
  - `prompts for 1.1, 1.3 and 1.6`: each step has a non-empty `prompt`.
- [ ] **Step 2:** Run `npx vitest run src/threedm/template.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement in `template.ts`.
- [ ] **Step 4:** Run the test, then `npm test` (other tests read the template). Expected: PASS.
- [ ] **Step 5:** Commit `feat: card layout, field image, calculator link and prompts in the step template`.

### Task 2: Shared field display and editor

**Files:**
- Create: `src/ui/Step/FieldEditor.tsx`
- Modify: `src/ui/Step/ItemRow.tsx` (use `FieldEditor` instead of the local `Cell`)
- Test: `src/ui/Step/FieldEditor.test.tsx`; `src/ui/Step/ItemTable.test.tsx` must stay green.

**Interfaces:**
- Produces in `FieldEditor.tsx`:
  - `export function FieldEditor(props: { item: Item; col: ColumnDef; members: Member[]; disabled: boolean; onSave: (patch: Record<string, unknown>) => void; onFocus: () => void; onBlur: () => void; autoFocus?: boolean; onDone?: () => void; className?: string }): JSX.Element`. This is the existing `Cell` behaviour, moved: draft and commit on blur, number parsing, enum with the unknown stored value kept, person, image, link "↗", bool. `onDone` fires after a commit or blur. Esc resets the draft and calls `onDone` without saving. Text fields use `col.placeholder`.
  - `export function formatValue(col: ColumnDef, value: unknown, members?: Member[]): string`. `''` for empty values. Bool → `'Sim'`/`'Não'`. Person → the member's `displayName ?? email`. Numbers as is. Dates `YYYY-MM-DD` → `DD/MM/YYYY`.
  - `export function splitTags(value: unknown): string[]`: splits on `;`, `,` or newline, trims, drops empty parts.
- `RowActions` in `ItemRow.tsx` stays the same.

- [ ] **Step 1: Write the failing tests**
  - `formatValue`: bool `true` → `'Sim'`; date `'2027-01-10'` → `'10/01/2027'`; person `'a@x'` with member `{ email: 'a@x', displayName: 'Ana' }` → `'Ana'`; `undefined` → `''`.
  - `splitTags`: `'Precisão; Tempo de alinhamento\nCOG,'` → `['Precisão', 'Tempo de alinhamento', 'COG']`.
  - `FieldEditor Esc discards the draft`: render a text field, type, press Escape. Assert `onSave` was not called and `onDone` was called once.
  - `FieldEditor shows the column placeholder`: the prototype `pergunta` column renders a textarea whose placeholder starts with `'Ex.:'`.
- [ ] **Step 2:** Run `npx vitest run src/ui/Step/FieldEditor.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Move `Cell` into `FieldEditor`, adding `autoFocus`, `onDone`, Esc and the placeholder. `ItemRow` renders `<FieldEditor … onSave={(p) => actions.onSave(item, p)} onFocus={() => actions.onFocusField(field)} onBlur={actions.onBlurField} />`.
- [ ] **Step 4:** Run `npx vitest run src/ui/Step`. Expected: PASS (the ItemTable tests unchanged).
- [ ] **Step 5:** Commit `refactor: share field display and editing between tables and cards`.

### Task 3: ItemCards (work mode)

**Files:**
- Create: `src/ui/Step/ItemCards.tsx`
- Test: `src/ui/Step/ItemCards.test.tsx`

**Interfaces:**
- Consumes: `CardDef` (Task 1); `FieldEditor`, `formatValue`, `splitTags` (Task 2); `ItemTableProps` from `ItemTable.tsx` (same props); `createItem`, `updateItem`, `acceptItem`, `rejectItem`, `deleteItem` from `data/items`; `setPresence`.
- Produces: `export function ItemCards(props: ItemTableProps & { mode?: 'work' | 'present' }): JSX.Element`. Requires `props.kindDef.card`.

Behaviour:
- **Blocks.** Without `groupBy`: one block titled `kindDef.label` with the count. With `groupBy`: one block per value, in `groupOrder` order, then the other non-empty values alphabetically, then `Sem <column label>` for empty values. A block title is `groupLabels[value] ?? value`, plus the count. Known groups with no items are shown only in work mode, so "+" can add to them.
- **"+ <kind label>"** in each block's header (work mode, not readOnly). It calls `createItem(db, sid, by, { stepId, kind, data: groupBy ? { [groupBy]: value } : {} })`.
- **Card** (`data-testid="item-card"`, `data-item={id}`):
  - Header: the title field (bold, `font-mono` when the title column is `regra`), the badges as chips (bool shows the column label only when true; numbers show `<value>`; `tempo_s` and `pontos*` keep the column label as `title`), and the AI badge.
  - Body: the remaining columns in template order, except title, badges and groupBy. Each is a labelled field; `muted` fields are smaller and slate-600; `tags` render as chips from `splitTags`; image shows a thumbnail; link shows the URL as a link.
  - Empty fields: in work mode they show `Adicionar <label>…` muted; in present mode they are hidden.
- **Click to edit** (work and present mode, not readOnly): clicking a field (or pressing Enter/Space on it, since fields are `role="button"` and `tabIndex=0`) swaps it for `FieldEditor` with `autoFocus`. `onDone` closes it. While editing, it calls `setPresence(sid, { stepId, field: '<itemId>.<key>' })`, and on blur `setPresence(sid, { stepId })`.
- **Presence:** when another person's presence field matches, it shows `<nome> está editando` (amber-700) under the field and the card gets a ring.
- **Actions** (work mode, not readOnly): pending AI items show Aceitar ✓ / Rejeitar ✗ (with the optional-reason input and "Rejeitar"/"Cancelar", as in `ItemRow`). Human items show "Excluir". "Histórico" calls `onHistory`. Present mode shows none of these.
- **Rejected items** are hidden behind `Mostrar rejeitados (n)`, as in `ItemTable`; present mode never shows them.
- **Loading:** `loading` shows two skeleton cards per block (`SkeletonRegion`).

- [ ] **Step 1: Write the failing tests** (mock `firebase`, `data/items` and `data/presence` as in `ItemTable.test.tsx`)
  - `groups rules into named blocks in template order`: rules with categoria `Bumper`, `Gameplay`, `Gameplay`. The block headings are `['Regras de jogo · 2', 'Regras do robô · 0', 'BUMPER · 1', 'Outras regras · 0']` in work mode. In present mode only `['Regras de jogo · 2', 'BUMPER · 1']` show.
  - `items outside the known groups still show`: categoria `''` and `'Campo'` give blocks `Campo · 1`, then `Sem Categoria · 1`, after the known ones.
  - `card shows title, badge and fields as text, not inputs`: a rule `{ regra: 'G403', penalidade: 'MAJOR FOUL', porque: 'Não pode…', texto: 'In AUTO…' }`. The card contains the texts `G403`, `MAJOR FOUL`, `Não pode…`, `In AUTO…`, and `within(card).queryByRole('textbox')` is null.
  - `clicking a field edits it and saves on blur`: click "Não pode…", type " x", blur. Assert `updateItem` was called with patch `{ porque: 'Não pode… x' }` and the textbox is gone.
  - `+ adds to that block`: click the "+ Regra" in the BUMPER block. Assert `createItem` was called with `data: { categoria: 'Bumper' }`.
  - `AI card accept and reject`: an AI item shows the buttons "Aceitar" and "Rejeitar". Clicking Aceitar calls `acceptItem`.
  - `shows who is editing a field`: presence `{ u2: { name: 'Fulano', field: 'i1.porque' } }` with `selfUid: 'u1'` shows `Fulano está editando`.
  - `read-only cards cannot be edited`: with `readOnly`, clicking a field shows no textbox, and there is no "+ Regra", "Aceitar" or "Excluir".
  - `skill KPIs render as tags`: a skill with `kpis: 'Precisão; COG'` shows the chips `Precisão` and `COG`.
  - `loading shows skeleton cards`: `loading` gives `role="status"` with text `Carregando…` and no `item-card`.
- [ ] **Step 2:** Run `npx vitest run src/ui/Step/ItemCards.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement `ItemCards`.
- [ ] **Step 4:** Run the file. Expected: PASS.
- [ ] **Step 5:** Commit `feat: cards grouped in blocks, edited by clicking a field`.

### Task 4: Archetype card (4.1)

**Files:**
- Create: `src/ui/Step/ArchetypeCard.tsx`
- Modify: `src/ui/Step/ItemCards.tsx` (render `ArchetypeCard` for `kind === 'archetype'`)
- Test: `src/ui/Step/ItemCards.test.tsx`

**Interfaces:**
- Produces: `export function ArchetypeCard(props: { item: Item; kindDef: ItemKindDef; mode: 'work' | 'present'; readOnly: boolean; editable: (key: string) => JSX.Element }): JSX.Element`. `editable(key)` is the click-to-edit field renderer from `ItemCards`, so editing and presence stay in one place.

Layout: a wide card with the name as heading. Below it, two images side by side (`imagem2d`, `imagem3d`, each with a caption "2D"/"3D"; an empty image shows a dashed box with the `ImageField` picker in work mode). Then "Habilidades" as a list: one `<li>` per non-empty line of `habilidades`; a line containing ` — ` or ` - ` shows the part after it as a muted note. Then "Observações". In work mode, clicking the list edits the whole `habilidades` text (one ability per line).

- [ ] **Step 1: Write the failing test** `archetype card lists abilities with notes`: `habilidades: 'Shooter com turret — precisa ser curtinha\nIntake com 1 rolete'` gives two `listitem`s. The first contains `Shooter com turret` and a muted `precisa ser curtinha`. The headings `2D` and `3D` are present.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement and wire.
- [ ] **Step 4:** Run `npx vitest run src/ui/Step`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: archetype card with 2D/3D images and an abilities list`.

### Task 5: Step page uses cards; guidance always visible; "Copiar prompt"

**Files:**
- Create: `src/ai/stepPrompt.ts`
- Modify: `src/ui/Step/StepPage.tsx` (`renderKind`), `src/ui/Step/StepHeader.tsx`, `src/ui/Step/PriorityBoard.tsx` (the `role` kind renders with `ItemCards`)
- Test: `src/ai/stepPrompt.test.ts`, `src/ui/Step/StepHeader.test.tsx`

**Interfaces:**
- Consumes: `StepDef.prompt` (Task 1), `ItemCards` (Task 3), `formatValue` (Task 2), `SeasonExtraction` (season model).
- Produces:
  - `export function buildStepPrompt(step: StepDef, items: Item[], model: SeasonExtraction | undefined): string` in `src/ai/stepPrompt.ts`.
  - `StepHeader` gains the props `items: Item[]` and `model?: SeasonExtraction`, plus `onPresent: () => void` (used in Task 6; it renders the "Apresentar" button).

`buildStepPrompt` output, in Portuguese, in this order:
1. 'Você está ajudando a equipe FRC 1156 (Under Control) na metodologia 3DM.'
2. `Jogo: <gameName>`, plus a compact game summary (zones, game pieces, periods, scoring, RPs) when a model exists.
3. `Etapa <id> · <title>: <description>`.
4. `O que esta etapa deve conter: <guidance>`.
5. `O que a equipe já preencheu:`, then one line per active item: for each kind, `- ` followed by the non-empty `label: value` pairs (`formatValue`, image columns skipped).
6. `Pedido: <step.prompt ?? 'Revise esta etapa: aponte lacunas, contradições com o manual e o que vale aprofundar, sem inventar regras.'>`

`StepHeader`:
- The guidance is always visible under the description, titled "O que deve conter" (remove the toggle).
- Buttons in the header: "Copiar prompt" (secondary). It copies with `navigator.clipboard.writeText` and shows "Prompt copiado" for 3 s. On rejection it shows a read-only textarea `aria-label="Prompt para copiar"` with the text selected.
- "Apresentar" button (secondary) calls `onPresent`.

`renderKind`: `default` → `kindDef.card ? <ItemCards …/> : <ItemTable …/>`. Priority board → the `role` kind uses `ItemCards`.

- [ ] **Step 1: Write the failing tests**
  - `buildStepPrompt` for step 1.6 with one auto `{ nome: 'Sair', tempo_s: 17 }` and a model with `gameName: 'REBUILT'` contains `Jogo: REBUILT`, `Etapa 1.6`, `- Nome: Sair, Tempo (s): 17`, and the 1.6 `prompt` text.
  - `buildStepPrompt` uses the default ask for a step without `prompt` (step 5.1) and skips rejected items.
  - StepHeader `guidance is always visible`: `getByText(stepDef.guidance)` with no click.
  - StepHeader `copies the prompt`: mock `navigator.clipboard.writeText` resolving. Click "Copiar prompt"; it was called with a string containing `Etapa 1.2`, and the text `Prompt copiado` appears.
  - StepHeader `falls back to showing the prompt when clipboard fails`: `writeText` rejects; the textbox `Prompt para copiar` appears with the prompt.
  - Update `StepHeader.test.tsx` renders for the new required props (`items={[]}`, `onPresent={() => {}}`).
- [ ] **Step 2:** Run `npx vitest run src/ai/stepPrompt.test.ts src/ui/Step/StepHeader.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: cards in every list step, visible guidance and Copiar prompt`.

### Task 6: Presentation mode

**Files:**
- Create: `src/ui/Step/StepPresentation.tsx`
- Modify: `src/ui/Step/StepPage.tsx` (state `presenting`, pass `onPresent`)
- Test: `src/ui/Step/StepPresentation.test.tsx`

**Interfaces:**
- Consumes: `ItemCards` with `mode="present"` (Task 3), and the special views (`PriorityBoard`, `DecisionMatrix`, `CadFlow`) as they are.
- Produces: `export default function StepPresentation(props: { stepDef: StepDef; state?: StepState; groupName?: string; children: ReactNode; onClose: () => void }): JSX.Element`.

Layout:
- A fixed full-screen overlay (`fixed inset-0 z-50 overflow-y-auto bg-white`), `role="dialog"`, `aria-modal="true"`, `aria-label="Apresentação da etapa <id>"`.
- Content up to `max-w-6xl`, base text `text-lg`.
- Header: `<id> · <title>` as `text-3xl font-bold`, then `Grupo <name> · Concluir até <DD/MM/YYYY>` when known, then "O que deve conter" with the guidance.
- `children` are the kinds' views in present mode. A "Sair da apresentação" button sits top-right.
- Esc closes, unless the event's target is inside an open field editor (an `input`, `textarea` or `select`). In that case the editor handles it.
- Focus moves into the dialog on open and back to the "Apresentar" button on close.

`StepPage`: `presenting` state. When true, it renders `StepPresentation` with the same `renderKind` output, passing `mode: 'present'`, and without `SuggestBar`, `AskManual`, the history button or the panel.

- [ ] **Step 1: Write the failing tests**
  - `renders the step title, group, deadline and guidance`: `stepDef = getStep('1.2')`, state with deadline `'2027-01-10'`, `groupName 'Estratégia'`. The dialog shows `1.2 · Decomposição do jogo`, `Grupo Estratégia · Concluir até 10/01/2027`, and the guidance.
  - `Esc closes`: press Escape on the dialog; `onClose` was called once.
  - `Esc cancels an edit before closing`: the children include an `<input>`; press Escape with focus on it; `onClose` was not called.
  - `Sair da apresentação closes`.
- [ ] **Step 2:** Run `npx vitest run src/ui/Step/StepPresentation.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement and wire into `StepPage`.
- [ ] **Step 4:** Run `npm run lint && npm test && npm run build`. Expected: green; lint shows only the 3 warnings that already existed.
- [ ] **Step 5:** Commit `feat: full-screen presentation mode for team meetings`. Push `feat/step-cards` and open the PR.
