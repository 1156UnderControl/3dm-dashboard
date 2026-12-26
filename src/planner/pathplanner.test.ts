import { describe, expect, it } from 'vitest'
import type { PathData } from './path'
import { pathFileName, toPathPlannerFile } from './pathplanner'

const path: PathData = {
  nome: 'Saída', pontos: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 2 }], rot_inicial: 90, rot_final: -45,
}

describe('PathPlanner export', () => {
  it('writes a version 2025.0 .path with our anchors and open ends', () => {
    const f = JSON.parse(toPathPlannerFile(path))
    expect(f.version).toBe('2025.0')
    expect(f.waypoints.map((w: { anchor: unknown }) => w.anchor)).toEqual([{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 2 }])
    expect(f.waypoints[0].prevControl).toBeNull()
    expect(f.waypoints[0].nextControl).toEqual({ x: expect.any(Number), y: expect.any(Number) })
    expect(f.waypoints[2].nextControl).toBeNull()
    expect(f.waypoints[1]).toMatchObject({ isLocked: false, linkedName: null })
  })

  it('carries rotations and constraints', () => {
    const f = JSON.parse(toPathPlannerFile({ ...path, vel_max: 2.5 }))
    expect(f.idealStartingState).toEqual({ velocity: 0, rotation: 90 })
    expect(f.goalEndState).toEqual({ velocity: 0, rotation: -45 })
    expect(f.globalConstraints).toEqual({
      maxVelocity: 2.5, maxAcceleration: 3, maxAngularVelocity: 540, maxAngularAcceleration: 720, nominalVoltage: 12, unlimited: false,
    })
    expect(f).toMatchObject({ rotationTargets: [], constraintZones: [], pointTowardsZones: [], eventMarkers: [], reversed: false, folder: null, useDefaultConstraints: false })
  })

  it('names files safely', () => {
    expect(pathFileName('Saída lado esquerdo')).toBe('Saída lado esquerdo.path')
    expect(pathFileName('a/b:c*?')).toBe('abc.path')
    expect(pathFileName('  ')).toBe('Trajeto.path')
  })
})
