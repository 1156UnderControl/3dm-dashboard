import { useRef, useState, type PointerEvent, type MouseEvent } from 'react'
import { toImage, toMeters, type Calibration, type FieldSize } from '../../planner/field'
import { addPoint, moveControl, movePoint, samplePath, withControls, type PathData, type Waypoint } from '../../planner/path'
import type { RobotConfig } from '../../planner/swerve'

type Part = 'anchor' | 'prev' | 'next'

/** Screen pixels a press must travel before it counts as a drag (taps stay taps). */
const DRAG_THRESHOLD = 4

/**
 * The field image with the paths drawn over it, in image pixels (the viewBox is the image size). When calibrating,
 * clicks report image fractions. When editing, a click adds a point and anchors/handles drag; a drag is a local
 * draft until release, so it saves once; a cancelled drag saves nothing.
 */
export default function FieldCanvas({ image, field, calib, grid, calibrating, pendingCorner, onCorner, path, others, robot, selected, onSelect, onPoints }: {
  image: { src: string; w: number; h: number }
  field: FieldSize
  calib: Calibration | null
  grid: boolean
  calibrating: boolean
  pendingCorner?: { fx: number; fy: number }
  onCorner: (fx: number, fy: number) => void
  path?: PathData
  others: PathData[]
  robot: RobotConfig
  selected: number | null
  onSelect: (i: number | null) => void
  /** Absent in read-only seasons. */
  onPoints?: (pts: Waypoint[]) => void
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  // The drag lives in a ref (pointer events can outrun renders); `draft` mirrors it for drawing.
  const drag = useRef<{ i: number; part: Part; x0: number; y0: number; moved: boolean; pts: Waypoint[] | null } | null>(null)
  // A press on a point or handle must not also add a point with the click that follows it.
  const pressedHandle = useRef(false)
  const [draft, setDraft] = useState<Waypoint[] | null>(null)
  const { w, h } = image
  const u = Math.max(w, h) / 160 // handle size in image pixels
  const pts = draft ?? path?.pontos ?? []

  const fractionOf = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect()
    return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height }
  }
  const metersOf = (e: { clientX: number; clientY: number }) => {
    const { fx, fy } = fractionOf(e)
    return toMeters(calib!, field, fx, fy)
  }
  const px = (x: number, y: number) => {
    const p = toImage(calib!, field, x, y)
    return { x: p.fx * w, y: p.fy * h }
  }

  // A press on the background starts fresh (after a touch drag no click arrives to reset the flag).
  const onPointerDown = () => { pressedHandle.current = false }
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    if (pressedHandle.current) { pressedHandle.current = false; return }
    if (calibrating) { const f = fractionOf(e); onCorner(f.fx, f.fy); return }
    if (!onPoints || !calib || !path) return
    const next = addPoint(pts, metersOf(e))
    onPoints(next)
    onSelect(next.length - 1)
  }
  const startDrag = (i: number, part: Part) => (e: PointerEvent) => {
    if (!onPoints || calibrating) return
    e.stopPropagation()
    pressedHandle.current = true
    svgRef.current?.setPointerCapture?.(e.pointerId)
    drag.current = { i, part, x0: e.clientX, y0: e.clientY, moved: false, pts: null }
    onSelect(i)
  }
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || !path) return
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_THRESHOLD) return
    d.moved = true
    const m = metersOf(e)
    d.pts = d.part === 'anchor' ? movePoint(path.pontos, d.i, m) : moveControl(path.pontos, d.i, d.part, m)
    setDraft(d.pts)
  }
  const endDrag = (commit: boolean) => () => {
    const d = drag.current
    drag.current = null
    if (commit && d?.moved && d.pts && onPoints) onPoints(d.pts)
    setDraft(null)
  }

  const line = (p: PathData) => samplePath(p.pontos, 0.05).map((s) => { const q = px(s.x, s.y); return `${q.x},${q.y}` }).join(' ')
  const robotAt = (x: number, y: number, deg: number) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
    const hl = robot.comprimento_m / 2, hw = robot.largura_m / 2
    const corner = (dx: number, dy: number) => px(x + dx * c - dy * s, y + dx * s + dy * c)
    const poly = [corner(hl, hw), corner(-hl, hw), corner(-hl, -hw), corner(hl, -hw)].map((q) => `${q.x},${q.y}`).join(' ')
    const center = px(x, y), front = corner(hl, 0)
    return { poly, center, front }
  }

  const full = withControls(pts)
  const sel = selected !== null ? full[selected] : undefined
  const ends = path && calib && pts.length
    ? [robotAt(pts[0].x, pts[0].y, path.rot_inicial), ...(pts.length > 1 ? [robotAt(pts[pts.length - 1].x, pts[pts.length - 1].y, path.rot_final)] : [])]
    : []

  return (
    <svg ref={svgRef} data-testid="field-canvas" viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label={calibrating ? 'Imagem da quadra: clique no canto indicado' : 'Quadra com os trajetos'}
      className={`block h-auto w-full touch-none select-none rounded-lg bg-black/5 ${calibrating || (onPoints && calib && path) ? 'cursor-crosshair' : ''}`}
      onClick={onClick} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag(true)} onPointerCancel={endDrag(false)}>
      <image href={image.src} x={0} y={0} width={w} height={h} preserveAspectRatio="none" />
      {calib && grid && (
        <g stroke="#0060A5" strokeOpacity={0.55} vectorEffect="non-scaling-stroke" strokeWidth={1}>
          {Array.from({ length: Math.floor(field.comprimento_m) + 1 }, (_, x) => {
            const a = px(x, 0), b = px(x, field.largura_m)
            return <line key={`x${x}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />
          })}
          {Array.from({ length: Math.floor(field.largura_m) + 1 }, (_, y) => {
            const a = px(0, y), b = px(field.comprimento_m, y)
            return <line key={`y${y}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />
          })}
          {(() => { const a = px(0, 0), b = px(field.comprimento_m, field.largura_m)
            return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" /> })()}
        </g>
      )}
      {calib && !calibrating && others.map((p, k) => (
        <polyline key={k} points={line(p)} fill="none" stroke="#ffffff" strokeOpacity={0.7} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      ))}
      {calib && !calibrating && path && (
        <g>
          {ends.map((r, k) => (
            <g key={k} aria-hidden>
              <polygon points={r.poly} fill="#0060A5" fillOpacity={0.18} stroke="#0060A5" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              <line x1={r.center.x} y1={r.center.y} x2={r.front.x} y2={r.front.y} stroke="#0060A5" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          <polyline points={line({ ...path, pontos: pts })} fill="none" stroke="#ff9500" strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {sel && selected !== null && (['prev', 'next'] as const)
            .filter((side) => (side === 'prev' ? selected > 0 : selected < full.length - 1))
            .map((side) => {
              const a = px(sel.x, sel.y)
              const c = side === 'prev' ? px(sel.px, sel.py) : px(sel.nx, sel.ny)
              return (
                <g key={side} aria-hidden>
                  <line x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke="#ffffff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                  <rect data-testid={`handle-${side}`} x={c.x - u * 0.7} y={c.y - u * 0.7} width={u * 1.4} height={u * 1.4} fill="#ffffff" stroke="#1d1d1f"
                    strokeWidth={1.5} vectorEffect="non-scaling-stroke" className={onPoints ? 'cursor-grab' : ''}
                    onPointerDown={startDrag(selected, side)} onClick={(e) => { e.stopPropagation(); pressedHandle.current = false }} />
                </g>
              )
            })}
          {pts.map((p, i) => {
            const q = px(p.x, p.y)
            const on = i === selected
            return (
              <g key={i} data-testid={`anchor-${i}`} aria-hidden className={onPoints ? 'cursor-grab' : ''}
                onPointerDown={startDrag(i, 'anchor')} onClick={(e) => { e.stopPropagation(); pressedHandle.current = false; onSelect(i) }}>
                <circle cx={q.x} cy={q.y} r={u * 2} fill="transparent" />
                <circle cx={q.x} cy={q.y} r={u} fill={i === 0 ? '#34c759' : i === pts.length - 1 ? '#d70015' : '#ff9500'}
                  stroke={on ? '#1d1d1f' : '#ffffff'} strokeWidth={on ? 3 : 2} vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
        </g>
      )}
      {calibrating && pendingCorner && (
        <circle cx={pendingCorner.fx * w} cy={pendingCorner.fy * h} r={u} fill="#0060A5" stroke="#ffffff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  )
}
