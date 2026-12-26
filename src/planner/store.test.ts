import { describe, expect, it } from 'vitest'
import type { Item } from '../threedm/types'
import { clean, duplicates, fieldOf, moduleOf, pathOf, plannerState, robotOf } from './store'

const mk = (id: string, kind: string, data: Record<string, unknown>, order = 1, state: Item['state'] = 'active'): Item => ({
  id, stepId: '1.6', kind, data, origin: 'human', state, order, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})

describe('planner store', () => {
  it('drops undefined keys deeply and keeps null', () => {
    expect(clean({ a: 1, b: undefined, c: null, d: [{ x: 1, px: undefined }], e: { f: undefined, g: 2 } }))
      .toEqual({ a: 1, c: null, d: [{ x: 1 }], e: { g: 2 } })
  })

  it('splits planner items; the oldest single item wins; rejected ones are ignored', () => {
    const s = plannerState([
      mk('f2', 'fieldmap', {}, 5), mk('f1', 'fieldmap', {}, 2), mk('r', 'robot', {}),
      mk('m1', 'module', {}, 2), mk('m0', 'module', {}, 1), mk('p', 'path', {}), mk('px', 'path', {}, 1, 'rejected'),
      mk('a', 'auto', { nome: 'Dois do meio' }), mk('img', 'fieldimg', { imagem: 'data:x' }),
    ])
    expect(s.fieldmap?.id).toBe('f1')
    expect(s.fieldimg?.id).toBe('img')
    expect(s.robot?.id).toBe('r')
    expect(s.modules.map((m) => m.id)).toEqual(['m0', 'm1'])
    expect(s.paths.map((p) => p.id)).toEqual(['p'])
    expect(s.autos.map((a) => a.id)).toEqual(['a'])
  })

  it('reads values with defaults and coerces numbers', () => {
    expect(fieldOf(undefined)).toEqual({ comprimento_m: 16.541, largura_m: 8.069, calib: null })
    expect(fieldOf(mk('f', 'fieldmap', { comprimento_m: '17.548', calib: { ax: 0.1, ay: 0.9, bx: 0.9, by: 0.1 } })))
      .toMatchObject({ comprimento_m: 17.548, largura_m: 8.069, calib: { ax: 0.1 } })
    expect(robotOf(mk('r', 'robot', { massa_kg: 70, cof: null }))).toMatchObject({ massa_kg: 70, cof: 1.2 })
    expect(moduleOf(mk('m', 'module', { nome: 'L3', motor: 'krakenX60', reducao: 6.12 }))).toEqual({ nome: 'L3', motor: 'krakenX60', reducao: 6.12, roda_pol: 4 })
    expect(pathOf(mk('p', 'path', { nome: 'A', pontos: [{ x: 1, y: 2 }], vel_max: null })))
      .toEqual({ nome: 'A', pontos: [{ x: 1, y: 2 }], rot_inicial: 0, rot_final: 0, autoId: undefined, vel_max: undefined, acel_max: undefined })
  })
})

describe('duplicate single items', () => {
  it('lists the newer copies to remove and the fields only they have, to keep on the oldest', () => {
    const old = mk('f1', 'fieldmap', { comprimento_m: 16.541 }, 1)
    const dup = mk('f2', 'fieldmap', { comprimento_m: 17, calib: { ax: 0, ay: 1, bx: 1, by: 0 } }, 2)
    const r = mk('r1', 'robot', { massa_kg: 70 }, 1)
    expect(duplicates([dup, old, r, mk('r2', 'robot', { massa_kg: 80 }, 3, 'rejected')])).toEqual([
      { keep: old, remove: [dup], missing: { calib: { ax: 0, ay: 1, bx: 1, by: 0 } } },
    ])
  })
})
