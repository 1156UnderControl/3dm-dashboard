import type { Item } from '../threedm/types'
import { DEFAULT_FIELD, type Calibration, type FieldSize } from './field'
import type { PathData, Waypoint } from './path'
import { DEFAULT_ROBOT, type ModuleConfig, type RobotConfig } from './swerve'

/**
 * The planner keeps its data in ordinary 1.6 items whose kinds are not in the template, so prompts, suggestions
 * and card views skip them while sync, history and the rules apply as usual.
 * fieldimg: the image (alone, it is large); fieldmap: field size and calibration; robot; module; path.
 */
export const PLANNER_STEP = '1.6'

/** History labels for the planner's keys. */
export const PLANNER_LABELS: Record<string, string> = {
  imagem: 'Imagem da quadra', img_w: 'Largura da imagem', img_h: 'Altura da imagem', orig_w: 'Largura original', orig_h: 'Altura original',
  comprimento_m: 'Comprimento (m)', largura_m: 'Largura (m)', calib: 'Calibração', massa_kg: 'Massa (kg)', cof: 'Atrito da roda',
  corrente_a: 'Limite de corrente (A)', eficiencia: 'Eficiência', preset: 'Módulo', motor: 'Motor', reducao: 'Redução',
  roda_pol: 'Roda (pol)', pontos: 'Pontos do trajeto', autoId: 'Autônomo', rot_inicial: 'Rotação inicial (°)',
  rot_final: 'Rotação final (°)', vel_max: 'Vel. máx. (m/s)', acel_max: 'Acel. máx. (m/s²)',
}

/** Firestore rejects undefined: drop those keys (null stays, it clears a value). */
export function clean<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clean) as T
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, clean(x)])) as T
  }
  return v
}

export interface PlannerState {
  fieldimg?: Item; fieldmap?: Item; robot?: Item
  modules: Item[]; paths: Item[]
  /** The step's autonomous routines, to link paths to. */
  autos: Item[]
}

export function plannerState(items: Item[]): PlannerState {
  const of = (kind: string) => items.filter((i) => i.kind === kind && i.state === 'active').sort((a, b) => a.order - b.order)
  return {
    fieldimg: of('fieldimg')[0], fieldmap: of('fieldmap')[0], robot: of('robot')[0],
    modules: of('module'), paths: of('path'), autos: of('auto'),
  }
}

const num = (v: unknown, d: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : d
}
const opt = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : num(v, NaN))

export function fieldOf(item: Item | undefined): FieldSize & { calib: Calibration | null } {
  const d = item?.data ?? {}
  const c = d.calib as Calibration | null | undefined
  return {
    comprimento_m: num(d.comprimento_m, DEFAULT_FIELD.comprimento_m),
    largura_m: num(d.largura_m, DEFAULT_FIELD.largura_m),
    calib: c && [c.ax, c.ay, c.bx, c.by].every(Number.isFinite) ? c : null,
  }
}

export function robotOf(item: Item | undefined): RobotConfig {
  const d = item?.data ?? {}
  const r = { ...DEFAULT_ROBOT }
  for (const k of Object.keys(r) as (keyof RobotConfig)[]) r[k] = num(d[k], DEFAULT_ROBOT[k])
  return r
}

export function moduleOf(item: Item): ModuleConfig {
  const d = item.data
  return { nome: String(d.nome ?? ''), motor: String(d.motor ?? ''), reducao: num(d.reducao, NaN), roda_pol: num(d.roda_pol, 4) }
}

export function pathOf(item: Item): PathData {
  const d = item.data
  return {
    nome: String(d.nome ?? ''),
    autoId: typeof d.autoId === 'string' && d.autoId ? d.autoId : undefined,
    pontos: Array.isArray(d.pontos) ? (d.pontos as Waypoint[]) : [],
    rot_inicial: num(d.rot_inicial, 0),
    rot_final: num(d.rot_final, 0),
    vel_max: opt(d.vel_max),
    acel_max: opt(d.acel_max),
  }
}

/** Kinds that must exist once per season. */
const SINGLES = ['fieldimg', 'fieldmap', 'robot']

/**
 * Two people creating a single item at once leaves copies. For each kind with copies: the oldest stays, the newer
 * ones go, and fields only a copy has are kept on the oldest (so a first edit made on the copy isn't lost).
 */
export function duplicates(items: Item[]): { keep: Item; remove: Item[]; missing: Record<string, unknown> }[] {
  return SINGLES.flatMap((kind) => {
    const [keep, ...remove] = items.filter((i) => i.kind === kind && i.state === 'active').sort((a, b) => a.order - b.order)
    if (!remove.length) return []
    const missing: Record<string, unknown> = {}
    for (const r of remove) for (const [k, v] of Object.entries(r.data)) if (!(k in keep.data) && !(k in missing)) missing[k] = v
    return [{ keep, remove, missing }]
  })
}
