/** Calculators for the 4.2 grades: stacked DoF (simplicity), knowledge base and CoG. */

export type DofType = 'rot-pos' | 'rot-cont' | 'linear'
export interface Mechanism { id: string; nome: string; tipo: DofType; montadoEm: string; extras: number }

/** Common FRC mechanisms with their usual movement and extra stages/bars. */
export const MECHANISM_LIBRARY: { nome: string; tipo: DofType; extras: number }[] = [
  { nome: 'Turret', tipo: 'rot-pos', extras: 0 },
  { nome: 'Hood', tipo: 'rot-pos', extras: 0 },
  { nome: 'Flywheel / shooter', tipo: 'rot-cont', extras: 0 },
  { nome: 'Intake com pivô', tipo: 'rot-pos', extras: 0 },
  { nome: 'Intake linear', tipo: 'linear', extras: 0 },
  { nome: 'Four-bar', tipo: 'rot-pos', extras: 1 },
  { nome: 'Roletes', tipo: 'rot-cont', extras: 0 },
  { nome: 'Indexer', tipo: 'rot-cont', extras: 0 },
  { nome: 'Spindexer', tipo: 'rot-cont', extras: 0 },
  { nome: 'Elevador', tipo: 'linear', extras: 1 },
  { nome: 'Braço', tipo: 'rot-pos', extras: 0 },
  { nome: 'Punho', tipo: 'rot-pos', extras: 0 },
  { nome: 'Telescópio', tipo: 'linear', extras: 0 },
  { nome: 'Escalador', tipo: 'linear', extras: 0 },
  { nome: 'Garra', tipo: 'rot-pos', extras: 0 },
  { nome: 'Outro', tipo: 'rot-pos', extras: 0 },
]

/**
 * 1678's "stacked DoF": only the longest chain of mechanisms mounted on each other counts (drivetrain excluded).
 * Each movement is 1, plus 0.5 per extra elevator stage or linkage bar. A missing parent means the chassis;
 * a loop stops the walk.
 */
export function stackedDof(mechs: Mechanism[]): { dof: number; path: string[] } {
  const byId = new Map(mechs.map((m) => [m.id, m]))
  const chain = (m: Mechanism) => {
    const path: Mechanism[] = []
    const seen = new Set<string>()
    for (let cur: Mechanism | undefined = m; cur && !seen.has(cur.id); cur = byId.get(cur.montadoEm)) {
      seen.add(cur.id)
      path.unshift(cur)
    }
    return path
  }
  let best = { dof: 0, path: [] as string[] }
  for (const m of mechs) {
    const path = chain(m)
    const dof = path.reduce((s, x) => s + 1 + 0.5 * (Number(x.extras) || 0), 0)
    if (dof > best.dof) best = { dof, path: path.map((x) => x.nome) }
  }
  return best
}

/** Rubric: ≤2 stacked DoF → 5, 2.5 → 4, 3 → 3, 3.5 → 2, more → 1. */
export function simplicityGrade(dof: number): number {
  if (dof <= 2) return 5
  if (dof <= 2.5) return 4
  if (dof <= 3) return 3
  if (dof <= 3.5) return 2
  return 1
}

/** Reused subsystem concepts out of the total: all → 5, more than half → 4, half → 3, some → 2, none → 1. */
export function knowledgeGrade(reused: number, total: number): number | null {
  if (!Number.isFinite(reused) || !Number.isFinite(total) || total <= 0 || reused < 0 || reused > total) return null
  if (reused === total) return 5
  if (reused * 2 > total) return 4
  if (reused * 2 === total) return 3
  return reused > 0 ? 2 : 1
}

/** CoG height (cm) against the team's bounds: below lower → 5, above upper → 1, linear 4 → 2 between. */
export function cogGrade(cm: number, lower: number, upper: number): number | null {
  if (![cm, lower, upper].every(Number.isFinite) || lower >= upper) return null
  if (cm < lower) return 5
  if (cm > upper) return 1
  return Math.round((4 - (2 * (cm - lower)) / (upper - lower)) * 10) / 10
}
