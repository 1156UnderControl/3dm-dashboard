/**
 * Paths as PathPlanner draws them: a chain of cubic Bézier segments. Each waypoint has an anchor and optional
 * prev/next control points (meters); missing controls are computed from the neighbors.
 */
export interface Waypoint { x: number; y: number; px?: number; py?: number; nx?: number; ny?: number }
export type FullWaypoint = Required<Waypoint>
export interface PathData {
  nome: string
  autoId?: string
  pontos: Waypoint[]
  /** Robot heading at the start and at the end, degrees CCW. */
  rot_inicial: number
  rot_final: number
  /** Optional caps, m/s and m/s². */
  vel_max?: number
  acel_max?: number
}
export interface Sample { x: number; y: number; s: number; curvature: number }

type P = { x: number; y: number }
const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y)

/** Each missing control lies on the tangent through the point (parallel to next − prev), a third of the way to that neighbor. */
export function withControls(pts: Waypoint[]): FullWaypoint[] {
  return pts.map((p, i) => {
    const prev = pts[i - 1]
    const next = pts[i + 1]
    let tx = (next ?? p).x - (prev ?? p).x
    let ty = (next ?? p).y - (prev ?? p).y
    const tl = Math.hypot(tx, ty)
    if (tl > 0) { tx /= tl; ty /= tl }
    const back = prev ? dist(prev, p) / 3 : 0
    const fwd = next ? dist(p, next) / 3 : 0
    return {
      x: p.x, y: p.y,
      px: p.px ?? p.x - tx * back, py: p.py ?? p.y - ty * back,
      nx: p.nx ?? p.x + tx * fwd, ny: p.ny ?? p.y + ty * fwd,
    }
  })
}

function bezier(a: P, b: P, c: P, d: P, t: number): P {
  const u = 1 - t
  const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t
  return { x: w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x, y: w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y }
}

const DENSE = 100

/** A fine polyline along the whole path. */
function dense(pts: Waypoint[]): P[] {
  const w = withControls(pts)
  const out: P[] = w.length ? [{ x: w[0].x, y: w[0].y }] : []
  for (let i = 0; i + 1 < w.length; i++) {
    const a = w[i], d = w[i + 1]
    const b = { x: a.nx, y: a.ny }, c = { x: d.px, y: d.py }
    for (let k = 1; k <= DENSE; k++) out.push(bezier(a, b, c, d, k / DENSE))
  }
  return out
}

/** Points about every `step` meters of arc length, with the cumulative length `s` and the curvature (1/m). */
export function samplePath(pts: Waypoint[], step = 0.02): Sample[] {
  const line = dense(pts)
  if (!line.length) return []
  const cum = [0]
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + dist(line[i - 1], line[i]))
  const total = cum[cum.length - 1]
  if (total === 0) return [{ ...line[0], s: 0, curvature: 0 }]
  const n = Math.max(1, Math.ceil(total / step))
  const ds = total / n
  const out: Sample[] = []
  let j = 0
  for (let k = 0; k <= n; k++) {
    const s = k === n ? total : k * ds
    while (j < line.length - 2 && cum[j + 1] < s) j++
    const seg = cum[j + 1] - cum[j]
    const f = seg > 0 ? (s - cum[j]) / seg : 0
    out.push({ x: line[j].x + (line[j + 1].x - line[j].x) * f, y: line[j].y + (line[j + 1].y - line[j].y) * f, s, curvature: 0 })
  }
  for (let k = 1; k < out.length - 1; k++) {
    const h1 = Math.atan2(out[k].y - out[k - 1].y, out[k].x - out[k - 1].x)
    const h2 = Math.atan2(out[k + 1].y - out[k].y, out[k + 1].x - out[k].x)
    let d = h2 - h1
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    out[k].curvature = d / ds
  }
  if (out.length > 2) {
    out[0].curvature = out[1].curvature
    out[out.length - 1].curvature = out[out.length - 2].curvature
  }
  return out
}

export function pathLength(pts: Waypoint[]): number {
  const s = samplePath(pts)
  return s.length ? s[s.length - 1].s : 0
}

const bare = ({ x, y }: P): Waypoint => ({ x, y })

/** Appends a point; the old last point becomes a middle one, so its controls are recomputed. */
export function addPoint(pts: Waypoint[], p: P): Waypoint[] {
  return [...pts.slice(0, -1), ...pts.slice(-1).map(bare), bare(p)]
}

/** Moves a point and its controls together. */
export function movePoint(pts: Waypoint[], i: number, p: P): Waypoint[] {
  return pts.map((w, k) => {
    if (k !== i) return w
    const dx = p.x - w.x, dy = p.y - w.y
    const out: Waypoint = { x: p.x, y: p.y }
    if (w.px !== undefined && w.py !== undefined) { out.px = w.px + dx; out.py = w.py + dy }
    if (w.nx !== undefined && w.ny !== undefined) { out.nx = w.nx + dx; out.ny = w.ny + dy }
    return out
  })
}

/** Moves one control; the opposite one turns to stay on the same line (smooth tangent) and keeps its length. */
export function moveControl(pts: Waypoint[], i: number, side: 'prev' | 'next', p: P): Waypoint[] {
  const full = withControls(pts)
  return pts.map((w, k) => {
    if (k !== i) return w
    const f = full[k]
    const other = side === 'next' ? { x: f.px, y: f.py } : { x: f.nx, y: f.ny }
    const otherLen = dist(f, other)
    const d = dist(f, p)
    const ox = d > 0 ? f.x - ((p.x - f.x) / d) * otherLen : other.x
    const oy = d > 0 ? f.y - ((p.y - f.y) / d) * otherLen : other.y
    return side === 'next'
      ? { x: f.x, y: f.y, nx: p.x, ny: p.y, px: ox, py: oy }
      : { x: f.x, y: f.y, px: p.x, py: p.y, nx: ox, ny: oy }
  })
}

export function deletePoint(pts: Waypoint[], i: number): Waypoint[] {
  return pts.filter((_, k) => k !== i)
}

/** A point's direction (degrees, toward the next point) and its handle lengths (m), for editing curves by numbers. */
export function handleOf(pts: Waypoint[], i: number): { angle: number; prev: number; next: number } {
  const f = withControls(pts)[i]
  const prev = dist(f, { x: f.px, y: f.py })
  const next = dist(f, { x: f.nx, y: f.ny })
  const angle = next > 0 ? Math.atan2(f.ny - f.y, f.nx - f.x) : prev > 0 ? Math.atan2(f.y - f.py, f.x - f.px) : 0
  return { angle: (angle * 180) / Math.PI, prev, next }
}

function placeHandles(f: FullWaypoint, deg: number, prev: number, next: number): Waypoint {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return { x: f.x, y: f.y, px: f.x - c * prev, py: f.y - s * prev, nx: f.x + c * next, ny: f.y + s * next }
}

/** Turns a point's tangent to `deg`, keeping both handle lengths. */
export function setTangent(pts: Waypoint[], i: number, deg: number): Waypoint[] {
  const full = withControls(pts)
  const h = handleOf(pts, i)
  return pts.map((w, k) => (k === i ? placeHandles(full[k], deg, h.prev, h.next) : w))
}

/** Sets one handle's length (negative counts as 0), keeping the direction and the other handle. */
export function setHandleLength(pts: Waypoint[], i: number, side: 'prev' | 'next', len: number): Waypoint[] {
  const full = withControls(pts)
  const h = handleOf(pts, i)
  const l = Math.max(0, len)
  return pts.map((w, k) => (k === i ? placeHandles(full[k], h.angle, side === 'prev' ? l : h.prev, side === 'next' ? l : h.next) : w))
}
