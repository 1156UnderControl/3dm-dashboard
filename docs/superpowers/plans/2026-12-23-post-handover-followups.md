# Post-Handover Follow-ups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Confirm the kickoff milestone works in production with the real 2026 manual, tune the manual-sections defaults from what the real manual contains, and clear the new lint warning — so the team can run 3DM at kickoff (early January 2027).

**Architecture:** No new architecture. Task 1 is operational verification with the user; Tasks 2–3 are small TDD changes in `src/ai/manualSections.ts` and `src/ui/Admin/SeasonSetup.tsx`.

**Tech Stack:** Vite + React 19 + TypeScript, Vitest + Testing Library, pdf-lib, Firebase (project `dm-1156`).

**Spec:** `docs/superpowers/specs/2026-12-23-handover.md` (state and conventions) and `docs/superpowers/specs/2026-11-03-3dm-webapp-design.md` (product).

## Global Constraints

- No `Co-Authored-By` trailer in commits.
- Branch names: `fix/<topic>`, `feat/<topic>`, `docs/<topic>`; push the branch and give the user the compare link `https://github.com/1156UnderControl/3dm-dashboard/compare/main...<branch>`; no PR unless asked.
- UI copy in Portuguese.
- Before every push: `npm run lint` (no errors), `npm test` (all pass), `npm run build` (OK).
- Never commit the manual PDF (`*.pdf` is git-ignored).

## Review Focus

1. **Manual whose bookmarks are a single top-level entry** (e.g. one "2026 Game Manual" root with everything nested) — `readManualOutline` returns `[]`, so the user must get the page-range input, not an empty checklist. → test in Task 2 (`single root bookmark falls back to ranges`).
2. **Section title that contains a skip keyword but matters for 3DM** (e.g. "Robot Inspection" is skipped, but "Robot Construction Rules" must stay) — → test in Task 2 (`keeps robot and game rules sections`).
3. **All sections unchecked** — the "Ler manual com IA" button must be disabled, never send 0 pages. Already covered by `selectedPages()` returning `null`; Task 3 must keep `SeasonSetup.test.tsx` green.
4. **Picking a second PDF after the first** — the checklist must reset to the new PDF's sections. → test in Task 3 (`picking another PDF resets the checklist`).
5. **Rate limit on the smallest chunk** — the user must see `Limite da API atingido: …`, not a hang. Covered by `src/ai/season.test.ts`; verify by hand in Task 1 only if it occurs.

---

### Task 1: Verify production with the user

**Files:** none (operational). Record findings in the "Findings" list at the end of this plan.

- [ ] **Step 1: Confirm the last Deploy run on `main` is green**

Ask the user to open GitHub → Actions → Deploy, or run `gh api repos/1156UnderControl/3dm-dashboard/actions/runs?branch=main&per_page=1 --jq '.workflow_runs[0] | {status, conclusion, head_sha}'`.
Expected: `conclusion: "success"` for the current `main` SHA. If it failed at "Check the app's Firebase config secrets are set", the user must fill the named secret (`VITE_FIREBASE_PROJECT_ID` = `dm-1156`) and re-run.

- [ ] **Step 2: Admin login**

User signs out, hard-reloads `https://dm-1156.web.app`, signs in with the admin Google account.
Expected: pipeline home, admin menus visible. If "Sua conta não está liberada" appears, the screen shows the email and project; both must match `members/<email>` in project `dm-1156`.

- [ ] **Step 3: AI key and model**

User opens **IA**, saves a key (personal or team), keeps model **Claude Sonnet 5.5**, presses the test button.
Expected: success message. A 400 here means the structured-output request shape is wrong — debug with `superpowers:systematic-debugging` before anything else.

- [ ] **Step 4: Season setup with the real 2026 manual**

User creates a test season, opens **Configurar pelo manual**, picks the 2026 manual PDF.
Expected: the checklist lists the manual's sections; note which are unchecked and the "Enviando X de Y páginas." line. Then **Ler manual com IA** completes and previews counts per kind. Record the section titles, which were unchecked, and any misclassification in Findings — they are Task 2's input.

### Task 2: Tune manual-section defaults from the real manual

**Files:**
- Modify: `src/ai/manualSections.ts` (`SKIP_BY_DEFAULT`)
- Test: `src/ai/manualSections.test.ts`

**Interfaces:**
- Consumes: Task 1 Findings (real top-level section titles).
- Produces: unchanged signatures — `includedByDefault(title: string): boolean`, `readManualOutline(bytes: Uint8Array): Promise<ManualOutline>`.

- [ ] **Step 1: Write the failing tests**

In `src/ai/manualSections.test.ts`, add:
- `it('classifies the 2026 manual sections')` — a table of every real top-level title from Findings → expected boolean, asserting `includedByDefault(title)` for each. Titles the user wants sent are `true`; awards/tournament/event/inspection/glossary-type sections are `false`.
- `it('keeps robot and game rules sections')` — `includedByDefault('Robot Construction Rules')`, `('Game Rules')`, `('Arena')`, `('Game Details')` are all `true`; `('Robot Inspection')` is `false`.
- `it('single root bookmark falls back to ranges')` — `readManualOutline(await outlinedPdf(10, [['2026 Game Manual', 0]]))` resolves to `{ pageCount: 10, sections: [] }`.

- [ ] **Step 2: Run tests to verify the new ones fail (or document they already pass)**

Run: `npx vitest run src/ai/manualSections.test.ts`
Expected: the real-title table fails on each misclassified title from Findings. If none fail, the defaults are already right: keep the tests, skip Step 3.

- [ ] **Step 3: Adjust `SKIP_BY_DEFAULT`**

Add or narrow keywords only for the failing titles. Prefer word-boundary matches (`\b…\b`) over loosening the whole regex.

- [ ] **Step 4: Run the file and the full suite**

Run: `npx vitest run src/ai/manualSections.test.ts && npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git checkout -b fix/manual-section-defaults
git add src/ai/manualSections.ts src/ai/manualSections.test.ts
git commit -m "fix: classify the 2026 manual sections correctly"
```

### Task 3: Remove the set-state-in-effect warning in SeasonSetup

**Files:**
- Modify: `src/ui/Admin/SeasonSetup.tsx` (the outline `useEffect` on `pdf`, ~line 54)
- Test: `src/ui/Admin/SeasonSetup.test.tsx`

**Interfaces:**
- Consumes: `readManualOutline`, `includedByDefault` from `src/ai/manualSections.ts`.
- Produces: no API change; same UI.

The PDF reaches state two ways: picked by the user (`onPick`) and restored from `pdfCache` when the page reopens. Keep loading the outline in the effect so both paths work. The lint warning is only the synchronous `setOutline(null)` when `pdf` is null.

- [ ] **Step 1: Write the regression tests**

- `it('picking another PDF resets the checklist')`: pick an outlined PDF with sections `Introduction`/`Game`/`Awards`, uncheck `Game`, then pick a second outlined PDF with sections `Arena`/`Glossary`. Assert the checkboxes are exactly `Arena` (checked) and `Glossary` (unchecked), and `screen.getByTestId('page-summary')` reflects the second PDF's page count.
- `it('shows the checklist for a PDF restored from the cache')`: mock `pdfCache.get` to resolve an outlined PDF; render; assert the section checkboxes appear without picking a file.

- [ ] **Step 2: Run them**

Run: `npx vitest run src/ui/Admin/SeasonSetup.test.tsx`
Expected: PASS with the current effect (they guard Step 3). If one fails, that is a real bug: fix it in Step 3 too.

- [ ] **Step 3: Drop the synchronous reset**

In the effect, replace `if (!pdf) { setOutline(null); return }` with `if (!pdf) return`, and in render use `const shownOutline = pdf ? outline : null` wherever `outline` is read (including `selectedPages()`). Do not move the loading into `onPick`: the cache path would lose its checklist.

- [ ] **Step 4: Verify**

Run: `npx vitest run src/ui/Admin/SeasonSetup.test.tsx && npm run lint && npm test && npm run build`
Expected: tests pass; lint output has no warning for `SeasonSetup.tsx`; build OK.

- [ ] **Step 5: Commit**

```bash
git add src/ui/Admin/SeasonSetup.tsx src/ui/Admin/SeasonSetup.test.tsx
git commit -m "refactor: stop resetting the manual outline synchronously in an effect"
```

Push the branch (Tasks 2 and 3 can share `fix/manual-section-defaults`) and send the user the compare link.

## Next milestone (separate plan)

**Toolbox & Export** (spec §6, §7 export, §10 second bullet): score simulator, field & paths with PathPlanner `.path` export, 100%/X% concepts, RP analysis, HP skills, trade-offs, robot action list, evidence attachments, `.xlsx`/printable export. It needs `superpowers:brainstorming` with the user (priorities for the first weeks of the season), then its own plan in `docs/superpowers/plans/`.

## Findings (fill in during Task 1)

- Deploy run: …
- Login: …
- AI test: …
- 2026 manual sections (title → unchecked?): …
