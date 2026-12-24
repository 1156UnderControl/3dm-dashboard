# Archetype Choice 4.2 (PR 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Step 4.2 scores archetypes the way the team's spreadsheet does, shows the 1–5 rubric while grading, warns on close calls, adds Driver friendly, and gets the simplicity (stacked DoF), Knowledge Base and CoG calculators.

**Architecture:** The pure scoring lives in `src/threedm/matrix.ts`; the calculators' math in `src/threedm/grades.ts`; the rubric text in `src/threedm/rubric.ts`. `DecisionMatrix.tsx` renders them. Calculator inputs are stored as extra fields on the existing `score` items (per archetype × attribute) and on the CoG `attribute` item (bounds). Mechanisms of the simplicity calculator are new `mechanism` items of step 4.2. Everything stays live through the existing item helpers.

**Tech Stack:** React 19, TypeScript, Tailwind v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-24-spreadsheet-workflow-design.md` (section "PR 3 — Step 4.2")

## Global Constraints

- No `Co-Authored-By` trailer. Branch `feat/archetype-choice` from `feat/step-cards` (PR #9 open); push and open a PR that says it depends on #9.
- UI copy in Portuguese (attribute names stay as the team writes them: Simplicity, Driver friendly, CoG, Knowledge Base, Manufacturability, Cost; Versionabilidade).
- No AI in 4.2.
- Small calculators are inline (no dialog); only the simplicity calculator is a dialog.
- Before push: `npm run lint` (no errors), `npm test`, `npm run build`.

## Review Focus

1. Grades missing for some attributes: the final score treats them as 0 and is clamped to 0–100%, never negative or NaN. Test in Task 1 (`missing grades never go below 0%`).
2. A mechanism mounted on itself or in a loop (A on B, B on A): the DoF calculation stops instead of recursing forever. Test in Task 1 (`cycles do not hang`).
3. A mechanism whose parent was deleted: it counts as mounted on the chassis. Test in Task 1 (`missing parent counts as chassis`).
4. CoG with lower bound ≥ upper bound or empty bounds: no grade is written and the row says "Defina os limites". Test in Task 4 (`CoG needs valid bounds`).
5. Knowledge Base with reused > total or total 0: no grade is written. Test in Task 1 (`knowledge base rejects impossible counts`).

---

### Task 1: Scoring and calculator math

**Files:**
- Modify: `src/threedm/matrix.ts`, `src/threedm/matrix.test.ts`
- Create: `src/threedm/grades.ts`, `src/threedm/grades.test.ts`

**Interfaces:**
- `scoreMatrix(input)`: same input. `MatrixResult` becomes `{ coveragePct: number; finalPct: number; missingNeeds: string[] }` (`weighted` removed). `finalPct = clamp(round(100 * (Σ peso·nota / Σ peso − 1) / 4), 0, 100)`; `0` when `Σ peso = 0`. A missing grade counts as nota 0.
- `export function closeCall(result: Record<string, MatrixResult>, archetypes: string[]): { top: string; rival: string } | null`. The top archetype is the highest `finalPct` (ties go to the first in `archetypes`). The rival is the archetype with the highest coverage among those with `coveragePct > top.coveragePct` and `top.finalPct − finalPct ≤ 5`. `null` when there is none.
- In `grades.ts`:
  - `export type DofType = 'rot-pos' | 'rot-cont' | 'linear'`
  - `export interface Mechanism { id: string; nome: string; tipo: DofType; montadoEm: string; extras: number }`. `montadoEm` is `''` for the chassis.
  - `export function stackedDof(mechs: Mechanism[]): { dof: number; path: string[] }`. Each mechanism is worth `1 + 0.5 × extras` plus the value of its parent. The result is the maximum, and `path` holds the names from the chassis down. An empty list gives `{ dof: 0, path: [] }`. A missing parent counts as the chassis, and cycles stop the walk.
  - `export function simplicityGrade(dof: number): number`: ≤2 → 5; ≤2.5 → 4; ≤3 → 3; ≤3.5 → 2; otherwise 1.
  - `export function knowledgeGrade(reused: number, total: number): number | null`: `null` unless `0 ≤ reused ≤ total` and `total > 0`. All reused → 5; more than half → 4; exactly half → 3; at least one → 2; none → 1.
  - `export function cogGrade(cm: number, lower: number, upper: number): number | null`: `null` unless all are finite and `lower < upper`. Below `lower` → 5; above `upper` → 1; otherwise `round1(4 − 2 × (cm − lower) / (upper − lower))`.
  - `export const MECHANISM_LIBRARY: { nome: string; tipo: DofType; extras: number }[]`, in this order: Turret (rot-pos, 0), Hood (rot-pos, 0), Flywheel / shooter (rot-cont, 0), Intake com pivô (rot-pos, 0), Intake linear (linear, 0), Four-bar (rot-pos, 1), Roletes (rot-cont, 0), Indexer (rot-cont, 0), Spindexer (rot-cont, 0), Elevador (linear, 1), Braço (rot-pos, 0), Punho (rot-pos, 0), Telescópio (linear, 0), Escalador (linear, 0), Garra (rot-pos, 0), Outro (rot-pos, 0).

- [ ] **Step 1: Write the failing tests**
  - matrix:
    - `final score is the spreadsheet formula`: the 1156 data (weights 0.2/0.15/0.1/0.2/0.2/0.15, grades A1 4/4/3.8/4/3/3, A2 3/3/4/4/2/4, A3 4/5/3.6/5/4/4) gives `finalPct` 66, 56, 83 (0.6575 → 66, 0.5625 → 56, 0.8275 → 83).
    - `coverage stays separate`: archetype B from the existing fixture keeps `coveragePct 0.5`, and its `finalPct` does not depend on coverage.
    - `missing grades never go below 0%`: with no scores, `finalPct` is 0.
    - Update the old tests that used `weighted`.
    - `closeCall`: top A3 at 83 with coverage 0.88, and A1 at 79 with coverage 1, gives `{ top: 'A3', rival: 'A1' }`. With A1 at 77 it gives `null`. With A1 at 79 but coverage 0.8 it gives `null`.
  - grades:
    - `stackedDof` turret → hood → flywheel is 3, with path `['Turret', 'Hood', 'Flywheel / shooter']`.
    - Four-bar (extras 1) → roletes is 2.5.
    - Parallel chains take the max: intake 2.5 and shooter 2 give 2.5.
    - `cycles do not hang`.
    - `missing parent counts as chassis`.
    - `simplicityGrade` at 2, 2.5, 3, 3.5 and 4.5 gives 5, 4, 3, 2, 1.
    - `knowledgeGrade(4, 4)` 5, `(3, 4)` 4, `(2, 4)` 3, `(1, 4)` 2, `(0, 4)` 1.
    - `knowledge base rejects impossible counts`: `(5, 4)` null, `(0, 0)` null.
    - `cogGrade(20, 25, 45)` 5, `(50, 25, 45)` 1, `(35, 25, 45)` 3, `(30, 45, 25)` null.
- [ ] **Step 2:** Run `npx vitest run src/threedm`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run src/threedm`. Expected: PASS. `DecisionMatrix.test.tsx` mocks `scoreMatrix`, so it is fixed in Task 3.
- [ ] **Step 5:** Commit `feat: spreadsheet scoring, close-call check and calculator math for 4.2`.

### Task 2: Rubric, the mechanism kind and the 7 default attributes

**Files:**
- Create: `src/threedm/rubric.ts`
- Modify: `src/threedm/template.ts` (4.2 kinds), `src/threedm/template.test.ts`

**Interfaces:**
- `export const RUBRIC: Record<string, { explicacao: string; niveis: [string, string, string, string, string] }>`. Keys, in Portuguese (translated from the spreadsheet's "Score overview" image):
  - **Simplicity**: "Simplicidade dos subsistemas pelos graus de liberdade empilhados (método da 1678)"; levels `['4 ou mais DoF empilhados', '3,5 DoF empilhados', '3 DoF empilhados', '2,5 DoF empilhados', '2 ou menos DoF empilhados']`.
  - **Driver friendly**: "Facilidade de coletar, pontuar e atravessar a quadra"; levels `['Interface pouco intuitiva, curva de aprendizado íngreme', 'Um tanto difícil de operar; exige prática para dominar', 'Curva de aprendizado razoável, com alguns controles intuitivos', 'Controles quase todos intuitivos, curva de aprendizado curta', 'Intuitivo e fácil de operar']`.
  - **CoG**: "Altura do centro de gravidade do robô em cm a partir do chão. CoG baixo melhora a pilotagem"; levels `['Acima do limite superior', 'CoG um pouco alto', 'CoG neutro', 'CoG baixo', 'Abaixo do limite inferior']`.
  - **Knowledge Base**: "Reaproveitamento de conceitos de subsistema de temporadas anteriores"; levels `['Todos os conceitos de subsistema são novos', 'Menos da metade reaproveitada', 'Metade nova', 'Mais da metade reaproveitada', 'Todos os conceitos reaproveitados']`.
  - **Manufacturability**: "Recursos para construir e consertar os subsistemas (pessoas, habilidade, tempo, ferramentas)"; levels `['Quase impossível de fabricar a tempo', 'Exige muita habilidade e esforço para fabricar', 'Razoável de fabricar e montar', 'Dá para fabricar no tempo previsto sem muitas incertezas', 'Fácil de fabricar no tempo previsto, com folga para retrabalho']`.
  - **Cost**: "Custo dos componentes. Custo alto reduz as peças de reposição"; levels `['Custo bem acima do orçamento', 'Exige controle cuidadoso do orçamento e pode limitar o escopo', 'Cabe num orçamento razoável com alguns compromissos', 'Dentro do orçamento, quase sem compromissos', 'Custo mínimo, sobra recurso']`.
  - Versionabilidade has no rubric.
- `export function rubricFor(atributo: string)`: case-insensitive lookup, `undefined` when there is none.
- `export const DEFAULT_ATTRIBUTES: [string, number][]` = `[['Simplicity', 0.2], ['Versionabilidade', 0.15], ['Driver friendly', 0.15], ['CoG', 0.1], ['Knowledge Base', 0.2], ['Manufacturability', 0.2], ['Cost', 0.15]]`.
- 4.2 kinds:
  - add `{ kind: 'mechanism', label: 'Mecanismo', columns: [t archetypeId 'Arquétipo', t nome 'Mecanismo', en tipo 'Tipo' ['rot-pos', 'rot-cont', 'linear'], t montadoEm 'Montado em', num extras 'Estágios ou barras extras'] }`;
  - add the columns `num reaproveitados`, `num total` and `num cog_cm` to `score`;
  - add `num cog_min` and `num cog_max` to `attribute`;
  - update the 4.2 `guidance` to mention the rubric and the calculators.

- [ ] **Step 1: Write the failing test** `rubric covers the default attributes except Versionabilidade`: every `DEFAULT_ATTRIBUTES` name except Versionabilidade has `rubricFor(name)?.niveis.length === 5`; `rubricFor('simplicity')` is defined; `rubricFor('Versionabilidade')` is undefined. Also `4.2 has the mechanism kind`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run src/threedm`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: 4.2 rubric, mechanism items and the 7 default attributes`.

### Task 3: Matrix screen: final score, warnings, rubric and defaults

**Files:**
- Modify: `src/ui/Step/DecisionMatrix.tsx`, `src/ui/Step/DecisionMatrix.test.tsx`

**Interfaces:**
- Consumes: `scoreMatrix`, `closeCall` (Task 1); `rubricFor`, `DEFAULT_ATTRIBUTES` (Task 2).

Behaviour:
- **Footer rows:** "Cobertura das prioridades" (`coverage-<id>`) and "Nota final" (`final-<id>`, bold). The "Ponderado" row is removed.
- **Warnings:**
  - The existing one, kept, when a "Precisamos" is not covered.
  - The new one, when `closeCall` returns a pair, as `role="status"` (amber): `"<top> tem a maior nota (<f>%), mas <rival> cobre mais prioridades (<c1>% contra <c2>%) e está só <d> pontos atrás."`
- **Rubric:**
  - Under each grade input with a rubric, a small line shows the descriptor of the current grade (rounded) in slate-600, e.g. `4: Controles quase todos intuitivos…`.
  - Each attribute name with a rubric has a "Gabarito" disclosure button (`aria-expanded`). Opening it shows a row with the explanation and the 5 levels as `1 …` to `5 …`.
- **Grade input:** range 1 to 5, step 0.1 (the spreadsheet uses 3.8 and 3.6).
- **Defaults:** "Usar atributos padrão" seeds the 7 `DEFAULT_ATTRIBUTES`.

- [ ] **Step 1: Write the failing tests / update the existing ones**
  - `shows final percent from scoreMatrix`: `final-a1` 83%, `coverage-a1` 50%, and no `weighted-a1`.
  - `warns on a close call`: two archetypes (a1, a2). `scoreMock` returns a1 `{ finalPct: 83, coveragePct: 0.88 }` and a2 `{ finalPct: 79, coveragePct: 1 }`. The status text contains `Arq A tem a maior nota (83%), mas Arq B cobre mais prioridades (100% contra 88%) e está só 4 pontos atrás.` Mock `closeCall` too, and add an archetype `a2` named `Arq B` to `byStep['4.1']`.
  - `shows the rubric line for the current grade`: an attribute `Driver friendly` with a score of 4 for a1 shows `4: Controles quase todos intuitivos, curva de aprendizado curta`.
  - `Gabarito opens the five levels`: click "Gabarito" on Driver friendly; the texts `1: Interface pouco intuitiva…` through `5: Intuitivo e fácil de operar` appear.
  - Update `double-click Usar atributos padrão seeds … once` to expect 7 creates.
- [ ] **Step 2:** Run `npx vitest run src/ui/Step/DecisionMatrix.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the file, then `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: 4.2 final score as in the spreadsheet, close-call warning and rubric`.

### Task 4: Inline Knowledge Base and CoG calculators

**Files:**
- Modify: `src/ui/Step/DecisionMatrix.tsx`
- Test: `src/ui/Step/DecisionMatrix.test.tsx`

**Interfaces:**
- Consumes: `knowledgeGrade`, `cogGrade` (Task 1); the `score.reaproveitados/total/cog_cm` and `attribute.cog_min/cog_max` columns (Task 2); the existing `upsert` and `setScore` in `DecisionMatrix`.

Behaviour (only when an attribute named Knowledge Base or CoG exists; case-insensitive):
- **Knowledge Base cell:** under the grade, two small number inputs, "reaproveitados" and "de" (total), `aria-label` `Reaproveitados / <arq>` and `Total / <arq>`. On blur the inputs are saved to the score item. When `knowledgeGrade` is not null, the same write also sets `nota`.
- **CoG row:**
  - The attribute name cell has two small inputs, `CoG mínimo (cm)` and `CoG máximo (cm)`, saved to the attribute item.
  - Each archetype cell has `CoG (cm) / <arq>`, saved to the score item, plus `nota` when `cogGrade` is not null.
  - Without valid bounds, the cell shows "Defina os limites".
- A grade typed by hand still saves as before; the next calculator edit overwrites it.

- [ ] **Step 1: Write the failing tests**
  - `knowledge base counts set the grade`: attribute `Knowledge Base`. Type 3 in `Reaproveitados / Arq A` and 4 in `Total / Arq A`, then blur. The last `createItem` or `updateItem` call has data containing `{ reaproveitados: 3, total: 4, nota: 4 }`.
  - `CoG needs valid bounds`: attribute `CoG` without bounds. The cell shows `Defina os limites`, and typing a CoG writes no `nota`.
  - `CoG grade from bounds`: attribute `CoG` with `cog_min: 25, cog_max: 45`. Typing 35 writes `{ cog_cm: 35, nota: 3 }`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run src/ui/Step/DecisionMatrix.test.tsx`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: inline Knowledge Base and CoG calculators in 4.2`.

### Task 5: Simplicity calculator dialog

**Files:**
- Create: `src/ui/Step/SimplicityCalculator.tsx`, `src/ui/Step/SimplicityCalculator.test.tsx`
- Modify: `src/ui/Step/DecisionMatrix.tsx` (a "Calcular" button in each Simplicity cell)

**Interfaces:**
- Consumes: `stackedDof`, `simplicityGrade`, `MECHANISM_LIBRARY`, `Mechanism` (Task 1); `createItem`, `updateItem`, `deleteItem`.
- Produces: `export default function SimplicityCalculator(props: { sid: string; by: string; stepId: string; archetype: { id: string; nome: string }; mechanisms: Item[]; readOnly: boolean; onUseGrade: (grade: number) => void; onClose: () => void }): JSX.Element`. `mechanisms` are the active `mechanism` items of this archetype.

Behaviour:
- A modal (`role="dialog"`, `aria-label="Simplicidade · <arq>"`). Esc closes, as does the "Fechar" button.
- **Adicionar mecanismo:** a select of `MECHANISM_LIBRARY` names plus "Adicionar". It creates a `mechanism` item with `{ archetypeId, nome, tipo, montadoEm: '', extras }` from the library entry.
- **Table, one row per mechanism:**
  - nome (editable text);
  - tipo (select with labels "Gira para uma posição" / "Gira contínuo" / "Linear");
  - "Montado em" (select: Chassi plus the other mechanisms of this archetype, never itself);
  - "Estágios ou barras extras" (number, min 0, step 1);
  - "Remover".
  Each change calls `updateItem` with that one field.
- **Result line:** `Maior cadeia: Chassi → Turret → Hood → Flywheel / shooter = 3 DoF → nota 3`. With no mechanisms: `Adicione os mecanismos do arquétipo.`
- **"Usar nota N"** (primary, disabled without mechanisms) calls `onUseGrade(N)` and closes.
- A short help paragraph: "Conte só a maior cadeia de mecanismos montados uns sobre os outros. O drivetrain não entra. Cada movimento vale 1; cada estágio extra de elevador ou barra extra de linkage vale +0,5. Pneumático conta como motor."
- In `DecisionMatrix`, each Simplicity cell (attribute name case-insensitive `simplicity`) gets a "Calcular" button (sm, secondary) under the grade. It opens the dialog for that archetype, and `onUseGrade` calls `setScore(archetypeId, attribute, grade)`.

- [ ] **Step 1: Write the failing tests**
  - `shows the longest chain and grade`: mechanisms Turret (chassis), Hood (on turret), Flywheel (on hood) and Intake com pivô (chassis). The text contains `Chassi → Turret → Hood → Flywheel / shooter = 3 DoF → nota 3`.
  - `adds a mechanism from the library`: select `Elevador`, click Adicionar. `createItem` was called with data `{ archetypeId: 'a1', nome: 'Elevador', tipo: 'linear', montadoEm: '', extras: 1 }`.
  - `mounted-on options exclude itself`: the Turret row's "Montado em" options are `Chassi`, `Hood`, `Flywheel / shooter` and `Intake com pivô`, and do not include Turret.
  - `Usar nota calls onUseGrade and closes`: click `Usar nota 3`; `onUseGrade(3)` and `onClose` were called.
  - `Esc closes`.
  - DecisionMatrix `Calcular opens the simplicity calculator`: attribute `Simplicity`; click `Calcular` in the Arq A cell; the dialog `Simplicidade · Arq A` appears.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm run lint && npm test && npm run build`. Expected: green; lint shows only the 3 warnings that already existed.
- [ ] **Step 5:** Commit `feat: simplicity calculator by stacked degrees of freedom`. Push and open the PR.
