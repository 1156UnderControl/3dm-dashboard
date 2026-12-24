# Spreadsheet-like workflow — design

Date: 2026-12-24 · Status: approved by the user in conversation ("perfeito, então só vai")

## Why

The team ran the 2026 season on a spreadsheet (`Analise 3DM 1156.xlsx`, template `Analise 3DM XXXXXX_2027.xlsx`). Compared to it, the web app today is harder to use:

- **The AI does too much.** "Ler manual com IA" floods step 1.2 with generic rules (the prompt asks for "todas as regras de gameplay e de robô relevantes", once per 30-page chunk) and also invents autos, historical references, priorities, prototypes and archetypes. The filled 2026 sheet has 9 pertinent rules + 2 BUMPER rules: only the ones that change design or strategy.
- **Every cell is an open input box.** The sheet reads like a page: a title, "what this tab must contain", named blocks ("Regras pertinentes", "BUMPER", "Burning questions"), one line per item. The template ships with the 9 burning questions already written.
- **Step 4.2 (archetype choice), the most important step,** computes a different final score from the sheet and has no rubric.

How the team works: a group investigates a step (edits), then the whole team meets, the group presents and people give opinions and adjust content on the spot. Nothing about the meeting's decisions needs to be recorded. Everyone must be able to edit the same place and see updates live (Firestore already does this; keep it).

## Goals

1. AI on manual upload extracts facts only: steps 1.1 and 1.2. 10–15 game-specific rules. Answers to the template burning questions.
2. Card-based steps (work mode) and a read-first presentation mode, for every list step.
3. Step 4.2 matches the sheet's scoring, shows the rubric, adds Driver friendly, warns on close calls, and gets calculators (simplicity by stacked DoF, knowledge base, CoG).
4. A "Copiar prompt" per step so people can ask Claude for visuals (field map, score calculator, auto paths), like the sheet's "Link da calculadora no Gemini".

## Non-goals

- 5.2 Fluxo de CAD (Alfa/Beta/Gama, weight budget): "outra história", unchanged.
- No in-app score simulator; 1.3 only gets a link field + prompt.
- No recording of meeting decisions, comments or votes.
- No image generation in the app.
- No dark mode.

## Anti-goals

- Manual reading filling anything outside 1.1 and 1.2. Any AI in step 4.2 ("tem que ter muito human input e a equipe discutindo"). "Sugerir" stays in the other steps: a few suggestions per click that the team accepts or rejects one by one.
- Pop-ups for the small calculators. Only the simplicity calculator opens a dialog.
- Losing live collaboration, presence ("Fulano está editando"), per-field saves or history in the new cards.

## Approaches considered

**Cards.** (A, chosen) One card component configured by the step template: which field is the card title, which become badges, which field groups items into blocks, which fields are primary/secondary. Same component in work and presentation modes. 4.1 gets its own archetype card (images + abilities). (B) A hand-made component per step: full control, but ~12 screens to keep in sync and work/presentation can drift. (Rejected) restyling the table: the box grid is the problem.

**Simplicity calculator data.** (Chosen) Each mechanism is an item (`kind: 'mechanism'`, step 4.2) linked to an archetype, like scores and coverage today: live for everyone, in history, no overwrites. (Rejected) a list inside the archetype item: concurrent edits overwrite each other.

**Order.** Three PRs, following the season calendar (the 2026 sheet: analysis done by 10/01, archetype chosen 16/01): (1) AI scope, (2) cards + presentation + prompts, (3) 4.2.

## PR 1 — AI scope

- `extractSeason` runs only two section calls per chunk: overview (gameName, gamePieces, zones, periods, scoring, rps) and rules (rules, questions). Remove the skills/autos/history section and the drafts call (priorities, prototypes, archetypes).
- Rules per chunk become **candidates**. After all chunks, one text-only **selection call** over the merged candidates returns the final 10–15 rules. Criteria in the prompt: rules about this game's field elements, game pieces, zones and periods, and robot limits that constrain the design (weight, frame perimeter, height, extension, BUMPER). Excluded: generic conduct, safety, event, inspection and eligibility rules repeated every year. Each rule keeps `texto` (manual wording, summarized), `porque` (short, in Portuguese, why it matters for our robot), `penalidade` and `categoria`.
- **Burning questions**: a constant list in the template (the 9 from the sheet). The rules section prompt asks for answers to exactly these questions (plus at most a few extra game-specific ones), keyed so they merge into the seeded question items instead of duplicating.
- Seed the 9 burning questions as human items of step 1.2 when a season is created (`createSeason`). Existing seasons: a "Adicionar perguntas do template" action is out of scope; the AI answers still land as AI items keyed by question.
- *Builder call (found in review):* `dedupeAiItems` drops an AI question whose text matches an existing item, so answers to seeded questions would be lost. Rule: an AI answer to a question that already exists **fills that item's `resposta` and `citacao` only when they are empty** (one `updateItem` per item, recorded in history). Anything the team wrote is never overwritten. The preview counts these as "respostas para perguntas existentes".
- `SuggestBar` renders in every step except 4.2, with at most 5 suggestions per click (was 10). `AskManual` stays. (Changed after the first PR draft: the user wants "Sugerir" everywhere as before; only manual reading was too broad.)
- `toItems` mapping for removed fields stays harmless (empty arrays).

## PR 2 — Cards, presentation, prompts

Template additions per kind (`ItemKindDef`): `title` (field key), `badges` (field keys), `groupBy` (field key, optional, with display order), `secondary` (field keys shown smaller). Per step: `contains` (the "O que deve conter" text, always visible at the top), `prompt` (instructions for "Copiar prompt").

- **Work mode**: blocks per `groupBy` value with a heading and count and "+ <kind>" that pre-fills the group field. Each card shows text; clicking a field edits it in place (same draft/blur save as `ItemRow.Cell`); presence on the field; AI badge with accept/reject; delete and history in a small menu.
- **Presentation mode**: "Apresentar" button on the step header. Full-width page, larger type, title + group + deadline + "O que deve conter", blocks in order, cards read-only until clicked, no AI/history/presence chrome. Esc or a button leaves.
- 4.1: archetype card with 2D/3D images, abilities list (one line each, with an optional note per ability), notes.
- 2 (priority board): keeps its board, cards restyled to match.
- 4.2 and 5.2 keep their own views (4.2 is PR 3).
- 1.1: add a field-image item (top view of the field). 1.3: replace the scenario table with a "Link da calculadora" field (plus notes).
- "Copiar prompt": builds a Portuguese prompt from the step's `prompt`, the season model (game summary) and the step's current items, and copies it to the clipboard. Examples: 1.1 field map with zones and points; 1.3 score calculator; 1.6 auto paths.

## PR 3 — Step 4.2

- **Final score as in the sheet**: `(Σ peso·nota / Σ peso − 1) / 4`, shown as 0–100%. With weights summing to 1 this equals the sheet (1156 data: 0.6575, 0.5625, 0.8275). Coverage ("Percentual atingido") is shown separately and is no longer averaged into the final score.
- **Warnings**: (1) an archetype misses a "Precisamos" (exists). (2) The top-scoring archetype has lower coverage than another whose score is within 5 percentage points: "A3 tem a maior nota (83%), mas A1 cobre mais prioridades (100% contra 88%) e está só 4 pontos atrás."
- **Default attributes** (7): Simplicity 0.2, Versionabilidade 0.15, Driver friendly 0.15, CoG 0.1, Knowledge Base 0.2, Manufacturability 0.2, Cost 0.15. Weights are editable; the score normalizes by their sum.
- **Rubric** (from the sheet's "Score overview" image) visible when grading each attribute: the 1–5 descriptors for Simplicity, Driver friendly, CoG, Knowledge Base, Manufacturability, Cost. Versionabilidade has none (free grade).
- **Simplicity calculator** (dialog, per archetype). Method (1678, via Chief Delphi "How to build simple?"): count only the longest chain of mechanisms mounted on each other; drivetrain excluded; each movement = 1 (positional rotation, continuous rotation, linear); +0.5 per extra elevator stage or extra linkage bar; pneumatics count like motors. Library: turret, hood, flywheel/shooter, pivot intake, linear intake, four-bar, rollers, indexer, spindexer, elevator, arm, wrist, telescope, climber, claw, other. Each mechanism: type, "montado em" (chassis or another mechanism), extra stages/bars. Shows the longest path ("Chassi → Turret → Hood → Flywheel = 3 DoF") and maps it to the grade: ≥4 → 1, 3.5 → 2, 3 → 3, 2.5 → 4, ≤2 → 5. The grade is written to the matrix and can be overridden.
- **Inline calculators** (no dialog): Knowledge Base (reused vs new subsystems → all reused 5, more than half 4, half 3, less than half 2, all new 1). CoG (height in cm vs team-set lower/upper bounds → 5 below lower, 1 above upper, linear 2–4 between).
- No AI anywhere in 4.2.

## Constraints

Static SPA on Firebase Spark, no backend. UI copy in Portuguese, game terms in English. Firestore rules: new item kinds live in the existing items collection (no rule changes expected; verify with `npm run test:rules`). Each PR: lint, tests, build green; branch + PR per the repo conventions.

## Left to the builder

Exact visual styling within the existing Tailwind tokens; the burning-question key scheme; the extra-question cap; how the field image is stored (reuse `ImageField`); prompt wording.

## Queued after PR 3 — design pass with the team's branding

Requested by the user on 2026-12-24 while PR 3 was in progress: a plan focused on **visual design**, using the Under Control 1156 logos and icons from `Logos 1156-20261224T232708Z-1-001.zip` (in the user's Downloads; not committed until chosen). The zip has: `Logo-Under-Vetor-Certo (1) 1.svg` (vector), `1156 LOGO sem fundo.png`, `Original LOGO.png`, `1156 _H_ LOGO.png/.jpg/.pdf`, `Logo-Mono-Branco.png`, `Original LOGO B&W.pdf`, `Original LOGO sem fundo.pdf`, `Girls In Control LOGO.pdf`. Start with `superpowers:brainstorming` (which logo where: header, favicon, login, presentation mode; brand colors from the logo) before planning.
