import { describe, expect, test, vi } from 'vitest'

const h = vi.hoisted(() => ({ createItems: vi.fn(async () => 9) }))
vi.mock('firebase/firestore', () => ({
  doc: () => ({ id: 's-new' }),
  writeBatch: () => { const b = { set: () => b, commit: async () => {} }; return b },
  updateDoc: vi.fn(),
}))
vi.mock('./paths', () => ({ seasonDoc: vi.fn(), seasonsCol: vi.fn(), stepDoc: vi.fn() }))
vi.mock('./items', () => ({ createItems: h.createItems }))

import { createSeason } from './seasons'
import { BURNING_QUESTIONS } from '../threedm/template'
import { DEFAULT_ATTRIBUTES } from '../threedm/rubric'

describe('createSeason', () => {
  test('seeds the burning questions (1.2) and the default attributes (4.2) as human items', async () => {
    const db = {} as never
    await createSeason(db, 'a@b.c', 'REBUILT', 2026)
    expect(BURNING_QUESTIONS).toHaveLength(9)
    expect(h.createItems).toHaveBeenCalledTimes(1)
    expect(h.createItems).toHaveBeenCalledWith(db, 's-new', 'a@b.c', [
      ...BURNING_QUESTIONS.map((pergunta) => ({ stepId: '1.2', kind: 'question', data: { pergunta, resposta: '', citacao: '' } })),
      ...DEFAULT_ATTRIBUTES.map(([atributo, peso]) => ({ stepId: '4.2', kind: 'attribute', data: { atributo, peso } })),
    ])
  })
})
