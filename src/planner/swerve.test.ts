import { describe, expect, it } from 'vitest'
import { DEFAULT_ROBOT, MODULE_PRESETS, MOTORS, moduleLimits, type ModuleConfig } from './swerve'

const l3: ModuleConfig = { nome: 'MK4 L3', motor: 'krakenX60', reducao: 6.12, roda_pol: 4 }
const l2: ModuleConfig = { ...l3, nome: 'MK4 L2', reducao: 6.75 }

describe('swerve limits', () => {
  it('Kraken X60 with MK4 L3 and 4" wheels: about 5.22 m/s free speed', () => {
    const lim = moduleLimits(l3, DEFAULT_ROBOT)!
    expect(lim.freeSpeed).toBeCloseTo(5.215, 2)
    expect(lim.maxSpeed).toBeCloseTo(5.215 * DEFAULT_ROBOT.eficiencia, 2)
  })

  it('L2 is slower but pulls harder than L3 while not slipping', () => {
    const robot = { ...DEFAULT_ROBOT, cof: 10, corrente_a: 1000 }
    const a = moduleLimits(l2, robot)!, b = moduleLimits(l3, robot)!
    expect(a.freeSpeed).toBeLessThan(b.freeSpeed)
    expect(a.maxAccel).toBeGreaterThan(b.maxAccel)
  })

  it('acceleration drops with speed and is zero at free speed', () => {
    const lim = moduleLimits(l3, { ...DEFAULT_ROBOT, cof: 10, corrente_a: 1000 })!
    expect(lim.accelAt(4.5)).toBeLessThan(lim.accelAt(3))
    expect(lim.accelAt(3)).toBeLessThan(lim.accelAt(0))
    expect(lim.accelAt(lim.freeSpeed)).toBe(0)
    expect(lim.accelAt(lim.freeSpeed + 1)).toBe(0)
  })

  it('the current limit caps the torque', () => {
    const lo = moduleLimits(l3, { ...DEFAULT_ROBOT, cof: 10, corrente_a: 40 })!
    const hi = moduleLimits(l3, { ...DEFAULT_ROBOT, cof: 10, corrente_a: 80 })!
    expect(hi.maxAccel).toBeCloseTo(2 * lo.maxAccel, 6)
  })

  it('wheel friction caps the acceleration', () => {
    expect(moduleLimits(l3, { ...DEFAULT_ROBOT, cof: 0.1 })!.maxAccel).toBeCloseTo(0.981, 3)
  })

  it('invalid modules give null', () => {
    expect(moduleLimits({ ...l3, reducao: 0 }, DEFAULT_ROBOT)).toBeNull()
    expect(moduleLimits({ ...l3, roda_pol: Number.NaN }, DEFAULT_ROBOT)).toBeNull()
    expect(moduleLimits({ ...l3, motor: 'cim9000' }, DEFAULT_ROBOT)).toBeNull()
    expect(moduleLimits(l3, { ...DEFAULT_ROBOT, massa_kg: 0 })).toBeNull()
    expect(moduleLimits(l3, { ...DEFAULT_ROBOT, eficiencia: 90 })).toBeNull()
  })

  it('has the SDS presets and the common motors', () => {
    expect(MODULE_PRESETS.find((p) => p.key === 'mk4-l3')).toMatchObject({ reducao: 6.12 })
    expect(MODULE_PRESETS.find((p) => p.key === 'mk4i-l2')).toMatchObject({ reducao: 6.75 })
    expect(MODULE_PRESETS.find((p) => p.key === 'mk4n-l2p')).toMatchObject({ reducao: 5.9 })
    expect(MOTORS.map((m) => m.key)).toEqual(expect.arrayContaining(['krakenX60', 'krakenX60FOC', 'falcon500', 'vortex', 'NEO']))
  })
})
