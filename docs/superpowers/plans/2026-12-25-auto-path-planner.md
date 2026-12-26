# Auto Path Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On step 1.6 (Autônomos), let the team draw autonomous paths on a metric field image, compare the swerve modules they own (MK4 L2, MK4 L3, MK4i…) by the time each takes to run every path, and export the paths to PathPlanner.

**Architecture:** Pure TypeScript modules for the math (field calibration, cubic Bézier paths, DC motor and swerve model, time-optimal 1D profile, PathPlanner export), each with unit tests. A React `AutoPlanner` section rendered by `StepPage` below the 1.6 auto cards (same pattern as `AskManual` on 1.2). Data lives in ordinary 1.6 items whose kinds are NOT in the template (`fieldmap`, `robot`, `module`, `path`), so the AI prompt, suggestion bars and card views ignore them, while realtime sync, history and the existing Firestore rules apply unchanged.

**Tech Stack:** React 19, TypeScript, Tailwind v4 tokens, SVG for the editor, Vitest + Testing Library, Firestore (emulators for e2e), Playwright for the browser check.

**Spec:** this document (the request: "gerar paths de autônomo dentro da página de autônomo, com uma imagem do field metrificada que eu dou upload, igual o PathPlanner; configurar vários módulos Swerve — MK4 L3, MK4 L2, MK4i… — para ver qual redução utilizar nos autônomos").

## Global Constraints

- UI copy in Portuguese; game/tool terms in English (Path, Swerve, PathPlanner, waypoint stays "ponto").
- Coordinates follow PathPlanner/WPILib: meters, origin at the blue-alliance wall bottom-left corner, +x toward red, +y up (left when standing behind blue wall), rotation in degrees CCW.
- Default field 16.541 m × 8.069 m (PathPlanner 2026 field: 3508×1814 px at 200 px/m with 0.5 m margin).
- No new dependencies. No Firebase Storage: the field image is a compressed data URL in a Firestore item (≤ 700 000 bytes so the doc stays under 1 MiB).
- No Firestore rules change (items already writable by members in active seasons).
- Archived season ⇒ planner is read-only (no drag, no inputs, no upload).
- Commits without `Co-Authored-By`. Before push: `npm run lint`, `npm test`, `npm run build`.
- Not a copy of PathPlanner's code (MIT, but we write our own); the export targets its public `.path` JSON format `version "2025.0"`.

## Review Focus

1. **Calibration never set / image without calibration**: editor must not draw paths in pixel space; show "Calibre a imagem" state and keep the path list usable. Test in Task 6.
2. **Two calibration clicks on the same spot (or same x/y)**: division by zero → reject with a message. Test in Task 1.
3. **Path with 0 or 1 points**: length 0, time 0, export disabled; no NaN anywhere in the comparison table. Test in Tasks 2/4.
4. **Module with nonsense values (reduction 0, empty wheel diameter, unknown motor)**: comparison row shows "—", never Infinity/NaN. Test in Task 3/4.
5. **Two people editing the same path**: a drag writes once on pointer-up (not per pointermove); drafts are local until then. Test in Task 6.

---

## File Structure

- `src/planner/field.ts` — field size defaults, calibration type, `toMeters` / `toImage` mapping.
- `src/planner/path.ts` — `Waypoint`, `PathData`, Bézier sampling, length, auto control points, add/move/delete helpers.
- `src/planner/swerve.ts` — motor catalog, module presets, `RobotConfig`, `moduleLimits()` (free speed, max accel).
- `src/planner/profile.ts` — `estimateTime(samples, limits)` forward/backward pass.
- `src/planner/pathplanner.ts` — `toPathPlannerFile(path)` → JSON string.
- `src/planner/store.ts` — typed read of planner items + `PLANNER_KINDS`; create/update via existing `createItem`/`updateItem`.
- `src/ui/Planner/AutoPlanner.tsx` — section shell: tabs/blocks Quadra · Trajetos · Módulos.
- `src/ui/Planner/FieldSetup.tsx` — upload, field size, two-click calibration, 1 m grid check.
- `src/ui/Planner/PathEditor.tsx` — SVG editor over the image.
- `src/ui/Planner/ModuleTable.tsx` — robot config + module list + comparison table.
- Tests next to each file (`*.test.ts(x)`).
- Modify `src/ui/Step/StepPage.tsx` (render `AutoPlanner` for 1.6), `src/ui/common/ImageField.tsx` (export `compressImage` already; add `maxSide` param), `src/threedm/template.ts` (1.6 guidance mentions the planner).

## Data model (items, stepId `'1.6'`)

| kind | data |
| --- | --- |
| `fieldmap` (one) | `imagem: string` (data URL), `comprimento_m: number`, `largura_m: number`, `calib: { ax, ay, bx, by } \| null` — image fractions (0–1) of the blue-bottom-left corner (A, field (0,0)) and red-top-right corner (B, field (L,W)) |
| `robot` (one) | `massa_kg` (default 60), `largura_m` 0.9, `comprimento_m` 0.9 (with bumpers), `cof` 1.2, `corrente_a` 60, `eficiencia` 0.9 |
| `module` (many) | `nome`, `preset` (key or `'custom'`), `motor` (motor key), `reducao` (drive reduction, e.g. 6.12), `roda_pol` (wheel diameter in inches, default 4) |
| `path` (many) | `nome`, `autoId` (optional, id of a 1.6 `auto` item), `pontos: Waypoint[]`, `rot_inicial` (deg), `rot_final` (deg), `vel_max` (m/s, optional cap), `acel_max` (m/s², optional cap) |

`Waypoint = { x, y, px?, py?, nx?, ny? }` (anchor + optional prev/next control points, meters). Missing controls are computed by `autoControls` (Catmull-Rom style, 1/3 of the neighbor distance).

---

### Task 1: Field calibration math

**Files:** Create `src/planner/field.ts`, Test `src/planner/field.test.ts`

**Interfaces — Produces:**
- `export const DEFAULT_FIELD = { comprimento_m: 16.541, largura_m: 8.069 }`
- `export interface Calibration { ax: number; ay: number; bx: number; by: number }` (image fractions; y grows downward in the image)
- `export function calibrationError(c: Calibration): string | null` — `'Os dois cantos precisam ser diferentes na horizontal e na vertical.'` when `|bx-ax| < 0.02` or `|by-ay| < 0.02`.
- `export function toMeters(c, field, fx, fy): { x: number; y: number }` — `x = (fx-ax)/(bx-ax)*L`, `y = (fy-ay)/(by-ay)*W` (B is above A in the image so `by < ay`, y comes out positive upward).
- `export function toImage(c, field, x, y): { fx: number; fy: number }` — inverse.

- [ ] Step 1: tests — round trip `toImage(toMeters(p)) ≈ p`; A ↦ (0,0); B ↦ (L,W); a point midway ↦ (L/2, W/2); `calibrationError` for identical corners and for same row.
- [ ] Step 2: run `npx vitest run src/planner/field.test.ts` → FAIL (module missing).
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS. Commit `feat: field calibration math for the auto planner`.

### Task 2: Paths (Bézier)

**Files:** Create `src/planner/path.ts`, Test `src/planner/path.test.ts`

**Interfaces — Produces:**
- `export interface Waypoint { x: number; y: number; px?: number; py?: number; nx?: number; ny?: number }`
- `export interface PathData { nome: string; autoId?: string; pontos: Waypoint[]; rot_inicial: number; rot_final: number; vel_max?: number; acel_max?: number }`
- `export function withControls(pts: Waypoint[]): Required<Waypoint>[]` — fills missing controls; first point has no prev (set = anchor), last has no next (= anchor).
- `export function samplePath(pts: Waypoint[], step = 0.02): { x: number; y: number; s: number; curvature: number }[]` — points every ~`step` meters of arc length (cumulative `s`), with curvature (1/m) from consecutive headings.
- `export function pathLength(pts): number`
- `export function addPoint(pts, p: {x,y}): Waypoint[]` (append; clears the previous last point's `nx/ny` so it is re-auto'd), `movePoint(pts, i, p)` (moves anchor and its controls together), `moveControl(pts, i, 'prev'|'next', p)` (mirrors the opposite control to keep the tangent smooth, preserving its length), `deletePoint(pts, i)`.

- [ ] Step 1: tests — straight two-point path of 3 m has length ≈ 3 (±0.01) and curvature ≈ 0; 0 or 1 point ⇒ length 0 and `samplePath` returns ≤ 1 sample; quarter-circle-ish 3-point path length between chord and polyline; `movePoint` shifts controls by the same delta; `moveControl` mirrors the other side; `deletePoint` on a middle point keeps neighbors.
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: PASS. Commit `feat: Bézier paths with sampling and editing helpers`.

### Task 3: Swerve model

**Files:** Create `src/planner/swerve.ts`, Test `src/planner/swerve.test.ts`

**Interfaces — Produces:**
- `export interface Motor { key: string; label: string; freeRpm: number; stallTorque: number; stallCurrent: number }`
- `export const MOTORS: Motor[]` (values as WPILib DCMotor, 12 V): `krakenX60` Kraken X60 6000/7.09/366; `krakenX60FOC` Kraken X60 (FOC) 5800/9.37/483; `falcon500` Falcon 500 6380/4.69/257; `falcon500FOC` 6080/5.84/304; `vortex` NEO Vortex 6784/3.6/211; `NEO` 5676/2.6/105; `krakenX44` Kraken X44 7530/4.05/275.
- `export interface ModulePreset { key: string; label: string; reducao: number }` and `export const MODULE_PRESETS` — SDS MK4 L1 8.14, L2 6.75, L3 6.12, L4 5.14; MK4i L1 8.14, L2 6.75, L3 6.12; MK4n L1+ 7.13, L2+ 5.90, L3+ 5.36. Label e.g. `'MK4 L3 (6,12:1)'`.
- `export interface RobotConfig { massa_kg: number; largura_m: number; comprimento_m: number; cof: number; corrente_a: number; eficiencia: number }`, `export const DEFAULT_ROBOT`.
- `export interface ModuleConfig { nome: string; motor: string; reducao: number; roda_pol: number }`
- `export interface Limits { freeSpeed: number; maxSpeed: number; maxAccel: number; accelAt: (v: number) => number }` — `freeSpeed = freeRpm/60·2π/reducao·r` (r = roda_pol·0.0254/2); `maxSpeed = freeSpeed·eficiencia`; per-motor wheel force at speed v: `τ(v) = min(stallTorque·(1 − v/freeSpeed), kT·corrente_a)` with `kT = stallTorque/stallCurrent`, force `= 4·τ·reducao·eficiencia/r`; `accelAt(v) = min(force/massa, cof·9.81)`, ≥ 0; `maxAccel = accelAt(0)`.
- `export function moduleLimits(m: ModuleConfig, robot: RobotConfig): Limits | null` — `null` if motor unknown or any value ≤ 0 / not finite.

- [ ] Step 1: tests — Kraken X60 + MK4 L3 (6.12) + 4" ⇒ freeSpeed ≈ 5.22 m/s (±0.02); L2 slower than L3; `accelAt` decreases with speed and is 0 at free speed; friction cap (`cof 0.1` ⇒ maxAccel ≈ 0.981); `null` for reducao 0 and unknown motor.
- [ ] Step 2–4 as usual. Commit `feat: swerve module catalog and drive limits`.

### Task 4: Time estimate

**Files:** Create `src/planner/profile.ts`, Test `src/planner/profile.test.ts`

**Interfaces — Consumes:** `samplePath` samples (Task 2), `Limits` (Task 3). **Produces:**
- `export function estimateTime(samples: {s: number; curvature: number}[], limits: Limits, caps: { vel_max?: number; acel_max?: number } = {}): number` — seconds, starting and ending at rest. Algorithm: `vmax_i = min(limits.maxSpeed, caps.vel_max ?? ∞, sqrt(a_lat / |curvature|))` with `a_lat = limits.maxAccel` (centripetal limit); forward pass `v_{i+1} = min(vmax_{i+1}, sqrt(v_i² + 2·a(v_i)·ds))` with `a(v) = min(limits.accelAt(v), caps.acel_max ?? ∞)`; backward pass with constant decel `min(limits.maxAccel, caps.acel_max ?? ∞)` from v=0 at the end; time = Σ `2·ds/(v_i+v_{i+1})` (skip zero-speed pairs with ds>0 by using the accel kinematics `sqrt(2ds/a)`). Returns 0 for < 2 samples.
- `export function compareModules(paths: PathData[], modules: ModuleConfig[], robot): { module: ModuleConfig; limits: Limits | null; times: (number | null)[] }[]`

- [ ] Step 1: tests — straight 4 m path with constant accel limits (stub `Limits` with `accelAt = () => 2`, maxSpeed 10, maxAccel 2) ⇒ triangle profile time = 2·sqrt(4/2) ≈ 2.828 s (±0.02); with maxSpeed 1 ⇒ ≈ 4.5 s (trapezoid: 4/1 + 1/2); `vel_max` cap lowers speed; empty samples ⇒ 0; `compareModules` gives `null` times for an invalid module and never NaN.
- [ ] Step 2–4. Commit `feat: time-optimal estimate of each path per module`.

### Task 5: PathPlanner export

**Files:** Create `src/planner/pathplanner.ts`, Test `src/planner/pathplanner.test.ts`

**Interfaces — Produces:** `export function toPathPlannerFile(p: PathData, limits?: { maxVelocity: number; maxAcceleration: number }): string` — JSON (2-space) with `version "2025.0"`, `waypoints` from `withControls` (first `prevControl: null`, last `nextControl: null`, `isLocked: false`, `linkedName: null`), empty `rotationTargets/constraintZones/pointTowardsZones/eventMarkers`, `globalConstraints { maxVelocity, maxAcceleration, maxAngularVelocity: 540, maxAngularAcceleration: 720, nominalVoltage: 12, unlimited: false }` (defaults 3/3 or `vel_max/acel_max`), `goalEndState { velocity: 0, rotation: rot_final }`, `reversed: false`, `folder: null`, `idealStartingState { velocity: 0, rotation: rot_inicial }`, `useDefaultConstraints: false`. Plus `export function pathFileName(nome: string): string` (`'Saida lado esquerdo.path'`; strips `/\\:*?"<>|`).

- [ ] Step 1: tests — parses as JSON; anchors equal input; null controls at ends; rotations; file name sanitizing and empty name ⇒ `'Trajeto.path'`.
- [ ] Step 2–4. Commit `feat: export paths in PathPlanner's .path format`.

### Task 6: Planner UI

**Files:** Create `src/planner/store.ts`, `src/ui/Planner/AutoPlanner.tsx`, `FieldSetup.tsx`, `PathEditor.tsx`, `ModuleTable.tsx` + tests; modify `StepPage.tsx`, `ImageField.tsx`, `template.ts` (1.6 guidance).

**Interfaces — Consumes:** Tasks 1–5; `createItem`, `updateItem`, `deleteItem` from `src/data/items.ts`; `Item` from types; `Button`, `AddButton`, `TextField`, `SelectField` from common. **Produces:** `export default function AutoPlanner({ sid, items, by, readOnly }: { sid: string; items: Item[]; by: string; readOnly: boolean })`.

Behavior (all copy Portuguese):
- Section heading "Planejador de trajetos" with one-line intro.
- **Quadra** block (FieldSetup): no `fieldmap` ⇒ dashed upload box "Enviar imagem da quadra (vista de cima)". With image: field length/width inputs (m) and "Calibrar": prompt "Clique no canto do lado azul, embaixo à esquerda" then "Clique no canto do lado vermelho, em cima à direita", crosshair cursor, Esc cancels; saves `calib`. After calibration a 1 m grid overlay toggle ("Mostrar grade de 1 m") to check precision. `compressImage(file, 700_000, canvasEncode, 2400)` (new `maxSide` param, default stays 1600).
- **Trajetos** block: list of paths (select one; AddButton "Adicionar trajeto"; name input; optional "Autônomo" select from the 1.6 auto items' `nome`; delete with confirm through the existing OverflowMenu pattern). Editor (PathEditor): SVG with `viewBox` = image pixel size, image as `<image>`, path drawn as polyline of `samplePath` mapped by `toImage`, anchors (circles r≈8 px screen), control handles (small squares + thin lines) for the selected point, robot rectangle (robot size, rotated) at start and end. Click on empty field adds a point; drag anchor/handle moves it (pointer capture; local draft; one `updateItem` on pointer-up). Side panel for the selected point: X (m), Y (m) number inputs, "Excluir ponto". Path fields: Rotação inicial/final (°), Vel. máx (m/s), Acel. máx (m/s²) optional. Length shown "Comprimento: 6,42 m". Without calibration ⇒ message "Calibre a imagem da quadra para desenhar trajetos." and no SVG editing. Button "Baixar .path" (PathPlanner) using a Blob download.
- **Módulos** block (ModuleTable): robot fields (massa, largura, comprimento, COF, limite de corrente, eficiência) on a `robot` item created lazily on first edit; module list with AddButton "Adicionar módulo" (default preset MK4i L2 + Kraken X60), each row: nome, preset select (choosing fills `reducao`), motor select, redução, roda (pol). Comparison table: rows = modules, columns = Vel. livre (m/s), Vel. real (m/s), Acel. máx (m/s²), then one column per path with time (s, 2 decimals, pt-BR comma); the fastest time per path gets a bold value and "mais rápido" sr-only text; invalid ⇒ "—".
- `StepPage`: after the kinds and before `StepConclusion`, `{stepDef.id === '1.6' && <AutoPlanner sid={sid} items={items} by={by} readOnly={readOnly} />}`.

Tests (Testing Library, mocking `../../data/items` like other UI tests):
- AutoPlanner without fieldmap shows the upload box; with image but no calib shows "Calibre a imagem…" and no path SVG.
- Calibration: two clicks on the SVG with mocked `getBoundingClientRect` save `calib` with the right fractions via `updateItem`.
- PathEditor: click on field (calibrated) calls `updateItem` with one more point; pointer drag of an anchor calls `updateItem` exactly once (on pointer-up), not on every move; X input change saves.
- ModuleTable: two modules (MK4 L2 / MK4 L3, Kraken X60) and one straight path ⇒ two time cells, the faster marked; an invalid module (redução 0) shows "—".
- readOnly ⇒ no upload input, no add buttons, editor ignores clicks.
- Download builds a file named `<nome>.path` (spy `URL.createObjectURL`).

- [ ] Steps: tests first per component (FAIL), implement, PASS; full `npm test`; lint; build. Commits per component.

### Task 7: End-to-end check and PR

- [ ] Run emulators + test Vite (port 5199), sign in as admin, open `/s/s27/step/1.6`.
- [ ] Upload the PathPlanner 2026 field image (`images/field26.png` from the PathPlanner repo, downloaded to the scratchpad, NOT committed), set 16.541 × 8.069, calibrate on the field corners (image margin 0.5 m ⇒ A at (100 px, 1714 px) of 3508×1814), verify the 1 m grid lines align with field markings.
- [ ] Draw a 3-point path, drag a handle, reload ⇒ persisted; compare MK4 L2 vs L3 times; download `.path` and check it parses and the anchors match.
- [ ] Screenshots, then `npm run lint && npm test && npm run build`, push branch, open PR with summary + screenshots description, ending with the Claude Code line. Fresh reviewer agent on the whole branch before the PR; fix Critical/Important.

---

## Rulings after the plan review

- Firestore rejects `undefined` (no `ignoreUndefinedProperties`): every write goes through `clean()` (drops undefined keys deeply); clearing an optional value writes `null`.
- The image lives in its own item `fieldimg` (`imagem`, `img_w`, `img_h`) so calibration/size edits don't resend ~1 MB; `fieldmap` keeps `comprimento_m`, `largura_m`, `calib`. Singletons (`fieldimg`, `fieldmap`, `robot`): the oldest (`order`) wins.
- Calibration also by numbers: "pixels por metro" + "margem (m)" (PathPlanner's own field config), besides clicking the two corners. Field size presets: 2026 (16,541 × 8,069) and 2025 (17,548 × 8,052).
- Comparison adds one column per linked auto (sum of its paths' times), so the team sees the reduction per autônomo, not only per path.
- Default robot mass 65 kg. `corrente_a` is the stator current limit. Efficiency scales top speed and force (deliberate: friction + battery sag); estimates are labelled "estimativa" (rotation time and combined grip are ignored).
- The robot outline maps its 4 corners through `toImage` (x/y scales may differ).
- History labels for planner keys are added to StepPage's `labels`; `stepPrompt` only lists template kinds, so "(nada ainda)" still shows.
- "Baixar .path" works in read-only seasons too.
