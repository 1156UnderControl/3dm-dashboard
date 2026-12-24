import { describe, expect, test } from 'vitest'
import { buildStepPrompt } from './stepPrompt'
import { emptyExtraction } from './seasonSchema'
import { getStep } from '../threedm/template'
import type { Item } from '../threedm/types'

const mk = (stepId: string, kind: string, data: Record<string, unknown>, state: Item['state'] = 'active'): Item => ({
  id: kind, stepId, kind, data, origin: 'human', state, order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})

describe('buildStepPrompt', () => {
  test('includes game, step, items and the step ask', () => {
    const out = buildStepPrompt(getStep('1.6'), [mk('1.6', 'auto', { nome: 'Sair', tempo_s: 17 })], { ...emptyExtraction(), gameName: 'REBUILT' })
    expect(out).toContain('Jogo: REBUILT')
    expect(out).toContain('Etapa 1.6')
    expect(out).toContain('- Nome: Sair, Tempo (s): 17')
    expect(out).toContain(getStep('1.6').prompt!)
  })
  test('default ask without a step prompt; rejected items skipped; images skipped', () => {
    const out = buildStepPrompt(getStep('5.1'), [
      mk('5.1', 'requirement', { requisito: 'Passar na trench' }),
      mk('5.1', 'requirement', { requisito: 'Rejeitado' }, 'rejected'),
    ], undefined)
    expect(out).toContain('Pedido: Revise esta etapa')
    expect(out).toContain('Passar na trench')
    expect(out).not.toContain('Rejeitado')
    const withImage = buildStepPrompt(getStep('1.1'), [mk('1.1', 'field', { imagem: 'data:image/png;base64,AAA', legenda: 'Quadra' })], undefined)
    expect(withImage).toContain('Legenda: Quadra')
    expect(withImage).not.toContain('base64')
  })
})
