import { describe, expect, it } from 'vitest'
import { calibrationError, calibrationFromScale, DEFAULT_FIELD, FIELD_PRESETS, toImage, toMeters, type Calibration } from './field'

// PathPlanner's 2026 image: 3508×1814 px, 200 px/m, 0.5 m margin.
const c: Calibration = { ax: 100 / 3508, ay: 1714 / 1814, bx: 3408 / 3508, by: 100 / 1814 }
const field = { comprimento_m: 16.54, largura_m: 8.07 }

describe('field calibration', () => {
  it('maps corner A to the origin and corner B to (length, width)', () => {
    const a = toMeters(c, field, c.ax, c.ay)
    expect(a.x).toBeCloseTo(0, 9)
    expect(a.y).toBeCloseTo(0, 9)
    const b = toMeters(c, field, c.bx, c.by)
    expect(b.x).toBeCloseTo(16.54, 6)
    expect(b.y).toBeCloseTo(8.07, 6)
  })

  it('puts y up: a point higher in the image has a larger y', () => {
    expect(toMeters(c, field, 0.5, 0.3).y).toBeGreaterThan(toMeters(c, field, 0.5, 0.7).y)
  })

  it('maps the image middle between the corners to the field center', () => {
    const m = toMeters(c, field, (c.ax + c.bx) / 2, (c.ay + c.by) / 2)
    expect(m.x).toBeCloseTo(8.27, 6)
    expect(m.y).toBeCloseTo(4.035, 6)
  })

  it('round-trips meters to image and back', () => {
    const p = toImage(c, field, 3.2, 5.1)
    const back = toMeters(c, field, p.fx, p.fy)
    expect(back.x).toBeCloseTo(3.2, 9)
    expect(back.y).toBeCloseTo(5.1, 9)
  })

  it('rejects corners on the same row or column', () => {
    expect(calibrationError({ ax: 0.1, ay: 0.9, bx: 0.1, by: 0.9 })).toMatch(/diferentes/)
    expect(calibrationError({ ax: 0.1, ay: 0.5, bx: 0.9, by: 0.51 })).toMatch(/diferentes/)
    expect(calibrationError(c)).toBeNull()
  })

  it('defaults to the 2026 field', () => {
    expect(DEFAULT_FIELD).toEqual({ comprimento_m: 16.541, largura_m: 8.069 })
  })
})

describe('calibration from scale', () => {
  it("matches PathPlanner's 2026 image (200 px/m, 0.5 m margin)", () => {
    const k = calibrationFromScale(200, 0.5, DEFAULT_FIELD, 3508, 1814)
    expect(k.ax).toBeCloseTo(100 / 3508, 9)
    expect(k.ay).toBeCloseTo(1714 / 1814, 9)
    expect(k.bx).toBeCloseTo((100 + 16.541 * 200) / 3508, 9)
    expect(k.by).toBeCloseTo(1 - (100 + 8.069 * 200) / 1814, 9)
  })

  it('has the 2026 and 2025 fields as presets', () => {
    expect(FIELD_PRESETS.map((p) => [p.comprimento_m, p.largura_m])).toEqual([[16.541, 8.069], [17.548, 8.052]])
  })
})
