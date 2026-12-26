import { describe, expect, it } from 'vitest'
import { samplePath, type PathData } from './path'
import { compareModules, estimateTime } from './profile'
import { DEFAULT_ROBOT, type Limits } from './swerve'

const flat = (maxSpeed: number, a: number): Limits => ({ freeSpeed: maxSpeed, maxSpeed, maxAccel: a, accelAt: () => a })
const fourMeters = samplePath([{ x: 0, y: 0 }, { x: 4, y: 0 }])

describe('estimateTime', () => {
  it('accelerates then brakes on a short straight (triangle profile)', () => {
    expect(estimateTime(fourMeters, flat(10, 2))).toBeCloseTo(2 * Math.sqrt(2), 1)
  })

  it('cruises at top speed on a long enough straight (trapezoid profile)', () => {
    expect(estimateTime(fourMeters, flat(1, 2))).toBeCloseTo(4.5, 1)
  })

  it('respects the path speed and acceleration caps', () => {
    expect(estimateTime(fourMeters, flat(10, 2), { vel_max: 1 })).toBeCloseTo(4.5, 1)
    expect(estimateTime(fourMeters, flat(10, 8), { acel_max: 2 })).toBeCloseTo(2 * Math.sqrt(2), 1)
  })

  it('slows down in tight curves', () => {
    const curve = samplePath([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }, { x: 3, y: 1 }, { x: 4, y: 0 }])
    const len = curve.at(-1)!.s
    const straightOfSameLength = samplePath([{ x: 0, y: 0 }, { x: len, y: 0 }])
    expect(estimateTime(curve, flat(5, 3))).toBeGreaterThan(estimateTime(straightOfSameLength, flat(5, 3)))
  })

  it('takes no time with fewer than two samples', () => {
    expect(estimateTime([], flat(4, 3))).toBe(0)
    expect(estimateTime(samplePath([{ x: 1, y: 1 }]), flat(4, 3))).toBe(0)
  })
})

describe('compareModules', () => {
  const path: PathData = { nome: 'Saída', pontos: [{ x: 1, y: 1 }, { x: 6, y: 1 }], rot_inicial: 0, rot_final: 0 }
  const mods = [
    { nome: 'MK4 L2', motor: 'krakenX60', reducao: 6.75, roda_pol: 4 },
    { nome: 'MK4 L3', motor: 'krakenX60', reducao: 6.12, roda_pol: 4 },
    { nome: 'Quebrado', motor: 'krakenX60', reducao: 0, roda_pol: 4 },
  ]

  it('gives a time per path for each module and null for an invalid module', () => {
    const rows = compareModules([path], mods, DEFAULT_ROBOT)
    expect(rows).toHaveLength(3)
    for (const r of rows.slice(0, 2)) {
      expect(r.limits).not.toBeNull()
      expect(r.times[0]).toBeGreaterThan(1)
      expect(r.times[0]).toBeLessThan(4)
    }
    expect(rows[2]).toMatchObject({ limits: null, times: [null] })
  })

  it('a path with fewer than two points has no time (null), never NaN or 0', () => {
    const rows = compareModules([{ ...path, pontos: [] }, { ...path, pontos: [{ x: 1, y: 1 }] }], mods.slice(0, 1), DEFAULT_ROBOT)
    expect(rows[0].times).toEqual([null, null])
  })
})
