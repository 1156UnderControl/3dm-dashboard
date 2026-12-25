import { describe, expect, it } from 'vitest'
import { cogGrade, knowledgeGrade, simplicityGrade, stackedDof, type Mechanism } from './grades'

const m = (id: string, nome: string, montadoEm = '', extras = 0, tipo: Mechanism['tipo'] = 'rot-pos'): Mechanism => ({ id, nome, tipo, montadoEm, extras })

describe('stackedDof', () => {
  it('turret → hood → flywheel is 3', () => {
    expect(stackedDof([m('t', 'Turret'), m('h', 'Hood', 't'), m('f', 'Flywheel / shooter', 'h', 0, 'rot-cont')]))
      .toEqual({ dof: 3, path: ['Turret', 'Hood', 'Flywheel / shooter'] })
  })
  it('four-bar with one extra bar plus rollers is 2.5', () => {
    expect(stackedDof([m('fb', 'Four-bar', '', 1), m('r', 'Roletes', 'fb', 0, 'rot-cont')]).dof).toBe(2.5)
  })
  it('parallel chains take the max', () => {
    expect(stackedDof([m('fb', 'Four-bar', '', 1), m('r', 'Roletes', 'fb'), m('s', 'Hood'), m('f', 'Flywheel', 's')]).dof).toBe(2.5)
  })
  it('empty list', () => {
    expect(stackedDof([])).toEqual({ dof: 0, path: [] })
  })
  it('cycles do not hang', () => {
    const r = stackedDof([m('a', 'A', 'b'), m('b', 'B', 'a'), m('c', 'C', 'c')])
    expect(Number.isFinite(r.dof)).toBe(true)
  })
  it('missing parent counts as chassis', () => {
    expect(stackedDof([m('a', 'A', 'gone')])).toEqual({ dof: 1, path: ['A'] })
  })
})

describe('grades', () => {
  it('simplicityGrade', () => {
    expect([2, 2.5, 3, 3.5, 4.5].map(simplicityGrade)).toEqual([5, 4, 3, 2, 1])
  })
  it('knowledgeGrade', () => {
    expect([[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]].map(([a, b]) => knowledgeGrade(a, b))).toEqual([5, 4, 3, 2, 1])
  })
  it('knowledge base rejects impossible counts', () => {
    expect(knowledgeGrade(5, 4)).toBeNull()
    expect(knowledgeGrade(0, 0)).toBeNull()
  })
  it('cogGrade', () => {
    expect(cogGrade(20, 25, 45)).toBe(5)
    expect(cogGrade(50, 25, 45)).toBe(1)
    expect(cogGrade(35, 25, 45)).toBe(3)
    expect(cogGrade(30, 45, 25)).toBeNull()
  })
})
