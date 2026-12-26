import { describe, expect, test } from 'vitest'
import { buildStepPrompt } from './stepPrompt'
import { emptyExtraction, type SeasonExtraction } from './seasonSchema'
import { getStep } from '../threedm/template'
import type { Item } from '../threedm/types'

const mk = (stepId: string, kind: string, data: Record<string, unknown>, state: Item['state'] = 'active'): Item => ({
  id: `${kind}-${JSON.stringify(data).length}`, stepId, kind, data, origin: 'human', state, order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const model: SeasonExtraction = {
  ...emptyExtraction(), gameName: 'REBUILT',
  zones: [{ name: 'NEUTRAL ZONE', description: 'centro da quadra' }],
  gamePieces: [{ name: 'FUEL', count: 504, notes: '' }],
  periods: [{ name: 'Auto', durationS: 20 }, { name: 'Teleop', durationS: 140 }],
  scoring: [{ key: 'x', acao: 'Extraído pela IA', periodo: 'Auto', pontos: 9, observacao: '' }],
  rps: [{ key: 'e', nome: 'Energized', requisito: '100 FUEL', dependeAlianca: true }],
}
const context = [
  mk('1.1', 'scoring', { acao: 'FUEL no HUB ativo', periodo: 'Teleop', pontos: 1 }),
  mk('1.2', 'rule', { regra: 'G403', porque: 'Não pode interagir com robô inimigo no auto', penalidade: 'MAJOR FOUL', categoria: 'Gameplay' }),
  mk('1.2', 'question', { pergunta: 'Qual o limite de altura?', resposta: '30in', citacao: 'R104' }),
  mk('1.2', 'question', { pergunta: 'Onde o robô inicia a partida?', resposta: '' }),
]

describe('buildStepPrompt', () => {
  test('1.1 map: the game data as readable sections and a detailed deliverable', () => {
    const out = buildStepPrompt(getStep('1.1'), context.filter((i) => i.stepId === '1.1'), model, context)
    expect(out).toContain('Jogo: REBUILT')
    expect(out).toContain('## Dados do jogo')
    expect(out).toContain('Auto: 20 s')
    expect(out).toContain('FUEL (504)')
    expect(out).toContain('NEUTRAL ZONE — centro da quadra')
    expect(out).toContain('| FUEL no HUB ativo | Teleop | 1 |')
    expect(out).toContain('Energized')
    expect(out).toContain('G403 (MAJOR FOUL): Não pode interagir com robô inimigo no auto')
    expect(out).toContain('Qual o limite de altura? → 30in (R104)')
    expect(out).not.toContain('Onde o robô inicia a partida?')
    for (const s of ['vista de cima', 'SVG', 'legenda', 'Auto', 'protegida']) expect(out).toContain(s)
  })
  test("the team's 1.1 scoring replaces the one extracted from the manual", () => {
    const out = buildStepPrompt(getStep('1.6'), [], model, context)
    expect(out).toContain('FUEL no HUB ativo')
    expect(out).not.toContain('Extraído pela IA')
  })
  test('without team scoring, the extracted scoring is used', () => {
    expect(buildStepPrompt(getStep('1.6'), [], model, [])).toContain('| Extraído pela IA | Auto | 9 |')
  })
  test('includes the step, its items and a step-specific ask', () => {
    const out = buildStepPrompt(getStep('1.6'), [mk('1.6', 'auto', { nome: 'Sair', tempo_s: 17 })], model, context)
    expect(out).toContain('Etapa 1.6')
    expect(out).toContain('- Nome: Sair, Tempo (s): 17')
    expect(out).toContain('rota')
  })
  test('list steps ask for a table with the step columns', () => {
    expect(buildStepPrompt(getStep('1.4'), [], model, context)).toContain('| Categoria | Habilidade | KPIs |')
  })
  test('4.2 asks for a critical review, never for the choice', () => {
    const out = buildStepPrompt(getStep('4.2'), [], model, context)
    expect(out).toContain('Não escolha o arquétipo')
  })
  test('rejected items and images are left out', () => {
    const out = buildStepPrompt(getStep('5.1'), [
      mk('5.1', 'requirement', { requisito: 'Passar na trench' }),
      mk('5.1', 'requirement', { requisito: 'Rejeitado' }, 'rejected'),
    ], undefined)
    expect(out).toContain('Passar na trench')
    expect(out).not.toContain('Rejeitado')
    const withImage = buildStepPrompt(getStep('1.1'), [mk('1.1', 'field', { imagem: 'data:image/png;base64,AAA', legenda: 'Quadra' })], undefined)
    expect(withImage).toContain('Legenda: Quadra')
    expect(withImage).not.toContain('base64')
  })

  test('1.3 asks for the score calculator and 1.6 for the auto routes', () => {
    expect(buildStepPrompt(getStep('1.3'), [], model, context)).toContain('calculadora de pontuação')
    expect(buildStepPrompt(getStep('1.6'), [], model, context)).toContain('rotas dos autônomos')
  })
})

test('1.6 leaves the planner items (image, paths, modules) out of the prompt', () => {
  const items = [mk('1.6', 'fieldimg', { imagem: 'data:image/webp;base64,AAAA' }), mk('1.6', 'path', { nome: 'Saída', pontos: [{ x: 1, y: 1 }] })]
  const text = buildStepPrompt(getStep('1.6'), items, undefined)
  expect(text).not.toContain('data:image')
  expect(text).not.toContain('Saída')
  expect(text).toContain('(nada ainda)')
})
