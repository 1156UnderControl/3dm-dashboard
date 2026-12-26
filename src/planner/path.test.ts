import { describe, expect, it } from 'vitest'
import { addPoint, deletePoint, handleOf, moveControl, movePoint, pathLength, samplePath, setHandleLength, setTangent, withControls, type Waypoint } from './path'

const straight: Waypoint[] = [{ x: 1, y: 1 }, { x: 4, y: 1 }]

describe('paths', () => {
  it('a straight two-point path is as long as the segment and has no curvature', () => {
    expect(pathLength(straight)).toBeCloseTo(3, 2)
    const s = samplePath(straight)
    expect(s[0]).toMatchObject({ x: 1, y: 1, s: 0 })
    expect(s.at(-1)!.s).toBeCloseTo(3, 2)
    expect(Math.max(...s.map((p) => Math.abs(p.curvature)))).toBeLessThan(1e-6)
  })

  it('samples about every 2 cm', () => {
    const s = samplePath(straight)
    expect(s.length).toBeGreaterThan(140)
    expect(s.length).toBeLessThan(170)
  })

  it('zero or one point has length 0 and at most one sample', () => {
    expect(pathLength([])).toBe(0)
    expect(samplePath([])).toEqual([])
    expect(pathLength([{ x: 2, y: 2 }])).toBe(0)
    expect(samplePath([{ x: 2, y: 2 }])).toHaveLength(1)
  })

  it('a bent path is longer than the chord and shorter than the polyline, and curves', () => {
    const bent: Waypoint[] = [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 4, y: 0 }]
    const len = pathLength(bent)
    expect(len).toBeGreaterThan(4)
    expect(len).toBeLessThan(2 * Math.hypot(2, 2) + 0.5)
    expect(Math.max(...samplePath(bent).map((p) => Math.abs(p.curvature)))).toBeGreaterThan(0.2)
  })

  it('fills controls: the ends point at their neighbor, nothing is NaN', () => {
    const w = withControls([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }])
    expect(w[0].nx).toBeGreaterThan(0)
    expect(w[0].ny).toBeCloseTo(0, 6)
    for (const p of w) for (const v of Object.values(p)) expect(Number.isFinite(v)).toBe(true)
  })

  it('keeps explicit controls', () => {
    const w = withControls([{ x: 0, y: 0, nx: 0, ny: 2 }, { x: 3, y: 0 }])
    expect(w[0]).toMatchObject({ nx: 0, ny: 2 })
  })

  it('moving a point moves its controls with it', () => {
    const pts = withControls([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }])
    const moved = movePoint(pts, 1, { x: 3, y: 1 })
    expect(moved[1]).toMatchObject({ x: 3, y: 1 })
    expect(moved[1].py! - moved[1].y).toBeCloseTo(pts[1].py! - pts[1].y, 9)
    expect(moved[1].nx! - moved[1].x).toBeCloseTo(pts[1].nx! - pts[1].x, 9)
  })

  it('moving a control mirrors the other side and keeps its length', () => {
    const pts = withControls([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }])
    const otherLen = Math.hypot(pts[1].px! - 3, pts[1].py! - 0)
    const moved = moveControl(pts, 1, 'next', { x: 3, y: 2 })
    expect(moved[1]).toMatchObject({ nx: 3, ny: 2 })
    expect(moved[1].px).toBeCloseTo(3, 9)
    expect(moved[1].py).toBeCloseTo(-otherLen, 9)
  })

  it('adding appends and lets the old last point recompute its next control', () => {
    const pts = withControls(straight)
    const added = addPoint(pts, { x: 4, y: 4 })
    expect(added).toHaveLength(3)
    expect(added[2]).toEqual({ x: 4, y: 4 })
    expect(added[1].nx).toBeUndefined()
    expect(added[1].px).toBeUndefined()
  })

  it('deleting a middle point keeps the neighbors', () => {
    const out = deletePoint([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }], 1)
    expect(out).toEqual([{ x: 0, y: 0 }, { x: 2, y: 0 }])
  })
})

describe('handles by numbers', () => {
  const pts: Waypoint[] = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }]

  it('reads the direction and both handle lengths of a point', () => {
    expect(handleOf(pts, 1)).toEqual({ angle: 0, prev: 1, next: 1 })
  })

  it('turning a point keeps both handle lengths and they stay opposite', () => {
    const out = setTangent(pts, 1, 90)
    expect(out[1].nx).toBeCloseTo(3, 9)
    expect(out[1].ny).toBeCloseTo(1, 9)
    expect(out[1].px).toBeCloseTo(3, 9)
    expect(out[1].py).toBeCloseTo(-1, 9)
    expect(handleOf(out, 1).angle).toBeCloseTo(90, 9)
  })

  it('stretching one handle keeps its direction and leaves the other alone', () => {
    const out = setHandleLength(pts, 1, 'next', 2.5)
    expect(out[1]).toMatchObject({ nx: 5.5, ny: 0, px: 2, py: 0 })
    expect(handleOf(out, 1)).toEqual({ angle: 0, prev: 1, next: 2.5 })
  })

  it('negative lengths count as zero', () => {
    expect(handleOf(setHandleLength(pts, 1, 'prev', -3), 1).prev).toBe(0)
  })
})
