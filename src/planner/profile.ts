import { samplePath, type PathData } from './path'
import { moduleLimits, type Limits, type ModuleConfig, type RobotConfig } from './swerve'

export interface Caps { vel_max?: number; acel_max?: number }

const cap = (n: number | undefined) => (n !== undefined && Number.isFinite(n) && n > 0 ? n : Infinity)

/**
 * Fastest time (s) to drive the samples from rest to rest: the speed at each sample is capped by top speed,
 * the path's speed cap and grip in curves (v² · curvature ≤ max acceleration); a forward pass accelerates with
 * what the motors give at each speed, a backward pass brakes into the end.
 */
export function estimateTime(samples: { s: number; curvature: number }[], limits: Limits, caps: Caps = {}): number {
  if (samples.length < 2) return 0
  const accelCap = cap(caps.acel_max)
  const brake = Math.min(limits.maxAccel, accelCap)
  const vmax = samples.map((p) => {
    const k = Math.abs(p.curvature)
    return Math.min(limits.maxSpeed, cap(caps.vel_max), k > 1e-9 ? Math.sqrt(limits.maxAccel / k) : Infinity)
  })
  const v = new Array<number>(samples.length).fill(0)
  for (let i = 0; i + 1 < samples.length; i++) {
    const ds = samples[i + 1].s - samples[i].s
    const a = Math.min(limits.accelAt(v[i]), accelCap)
    v[i + 1] = Math.min(vmax[i + 1], Math.sqrt(v[i] * v[i] + 2 * a * ds))
  }
  v[v.length - 1] = 0
  for (let i = samples.length - 1; i > 0; i--) {
    const ds = samples[i].s - samples[i - 1].s
    v[i - 1] = Math.min(v[i - 1], Math.sqrt(v[i] * v[i] + 2 * brake * ds))
  }
  v[0] = 0
  let t = 0
  for (let i = 0; i + 1 < samples.length; i++) {
    const ds = samples[i + 1].s - samples[i].s
    if (ds <= 0) continue
    const sum = v[i] + v[i + 1]
    if (sum <= 0) return Infinity
    t += (2 * ds) / sum
  }
  return t
}

export interface ModuleRow { module: ModuleConfig; limits: Limits | null; times: (number | null)[] }

/** Each module's limits and its time on each path (null when the module is invalid or the path has fewer than 2 points). */
export function compareModules(paths: PathData[], modules: ModuleConfig[], robot: RobotConfig): ModuleRow[] {
  const samples = paths.map((p) => samplePath(p.pontos))
  return modules.map((module) => {
    const limits = moduleLimits(module, robot)
    const times = paths.map((p, i) => {
      if (!limits || p.pontos.length < 2) return null
      const t = estimateTime(samples[i], limits, p)
      return Number.isFinite(t) ? t : null
    })
    return { module, limits, times }
  })
}
