import type { StepDef } from '../threedm/template'
import type { Item } from '../threedm/types'
import type { SeasonExtraction } from './seasonSchema'
import { formatValue } from '../ui/Step/fieldFormat'

const DEFAULT_ASK = 'Revise esta etapa: aponte lacunas, contradições com o manual e o que vale aprofundar, sem inventar regras.'

/** Prompt for "Copiar prompt": team, game summary, the step, what is filled in, and what to ask Claude. */
export function buildStepPrompt(step: StepDef, items: Item[], model: SeasonExtraction | undefined): string {
  const lines = ['Você está ajudando a equipe FRC 1156 (Under Control) na metodologia 3DM.']
  if (model?.gameName) {
    lines.push(`Jogo: ${model.gameName}`)
    const { zones, gamePieces, periods, scoring, rps } = model
    lines.push(`Resumo do jogo: ${JSON.stringify({ zones, gamePieces, periods, scoring, rps })}`)
  }
  lines.push('', `Etapa ${step.id} · ${step.title}: ${step.description}`)
  if (step.guidance) lines.push(`O que esta etapa deve conter: ${step.guidance}`)
  lines.push('', 'O que a equipe já preencheu:')
  const active = items.filter((i) => i.stepId === step.id && i.state === 'active')
  for (const kind of step.kinds) {
    for (const item of active.filter((i) => i.kind === kind.kind)) {
      const pairs = kind.columns
        .filter((c) => c.type !== 'image')
        .map((c) => [c.label, formatValue(c, item.data[c.key])] as const)
        .filter(([, v]) => v !== '')
        .map(([l, v]) => `${l}: ${v}`)
      if (pairs.length) lines.push(`- ${pairs.join(', ')}`)
    }
  }
  if (!active.length) lines.push('(nada ainda)')
  lines.push('', `Pedido: ${step.prompt ?? DEFAULT_ASK}`)
  return lines.join('\n')
}
