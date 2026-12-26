import { withControls, type PathData } from './path'

const DEFAULT_VEL = 3
const DEFAULT_ACCEL = 3
const pos = (n: number | undefined, d: number) => (n !== undefined && Number.isFinite(n) && n > 0 ? n : d)

/** The path as a PathPlanner `.path` file (format 2025.0), to drop into `deploy/pathplanner/paths`. */
export function toPathPlannerFile(p: PathData): string {
  const w = withControls(p.pontos)
  const file = {
    version: '2025.0',
    waypoints: w.map((pt, i) => ({
      anchor: { x: pt.x, y: pt.y },
      prevControl: i === 0 ? null : { x: pt.px, y: pt.py },
      nextControl: i === w.length - 1 ? null : { x: pt.nx, y: pt.ny },
      isLocked: false,
      linkedName: null,
    })),
    rotationTargets: [],
    constraintZones: [],
    pointTowardsZones: [],
    eventMarkers: [],
    globalConstraints: {
      maxVelocity: pos(p.vel_max, DEFAULT_VEL),
      maxAcceleration: pos(p.acel_max, DEFAULT_ACCEL),
      maxAngularVelocity: 540,
      maxAngularAcceleration: 720,
      nominalVoltage: 12,
      unlimited: false,
    },
    goalEndState: { velocity: 0, rotation: p.rot_final },
    reversed: false,
    folder: null,
    idealStartingState: { velocity: 0, rotation: p.rot_inicial },
    useDefaultConstraints: false,
  }
  return JSON.stringify(file, null, 2)
}

export function pathFileName(nome: string): string {
  const safe = nome.replace(/[/\\:*?"<>|]/g, '').trim()
  return `${safe || 'Trajeto'}.path`
}
