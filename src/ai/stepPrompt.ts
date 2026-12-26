import type { ItemKindDef, StepDef } from '../threedm/template'
import type { Item } from '../threedm/types'
import type { SeasonExtraction } from './seasonSchema'
import { formatValue } from '../ui/Step/fieldFormat'

/**
 * What "Copiar prompt" asks Claude for, per step: a concrete deliverable with a checklist. The game data
 * (periods, pieces, zones, scoring, RPs, key rules, answered questions) goes above it, so Claude never guesses.
 */
const ASKS: Record<string, string> = {
  '1.1': `Crie um mapa da quadra vista de cima, como um único arquivo HTML com SVG embutido (sem imagens ou arquivos externos).
- Proporção de uma quadra de FRC (cerca de 16,5 m × 8,1 m; use as medidas do manual se você souber), lado azul à esquerda e vermelho à direita.
- Desenhe e nomeie cada zona listada em "Zonas", com a mesma grafia.
- Marque onde ficam as peças de jogo no início da partida e onde elas entram em jogo.
- Para cada linha da tabela de pontuação, coloque um marcador numerado no lugar onde a ação pontua.
- Faça uma legenda ao lado: número, ação, período e pontos.
- Destaque em hachura as áreas protegidas ou restritas que aparecem nas regras-chave, com o ID da regra.
- Inclua botões para filtrar por período (Auto, Teleop, Endgame…), mostrando só os marcadores daquele período, e um quadro com os RPs.
- Textos em português; termos do jogo em inglês, exatamente como estão aqui.`,
  '1.2': `Revise a decomposição do jogo:
- Aponte regras específicas deste jogo que faltam na lista (elementos da quadra, peças, zonas, limites do robô), com o ID.
- Para cada regra listada, reescreva "Por que é importante?" de forma concreta para o nosso robô (o que muda no design ou na estratégia).
- Responda as burning questions ainda sem resposta, sempre com o ID da regra ou a seção do manual. Se não tiver certeza, diga.`,
  '1.3': `Crie uma calculadora de pontuação interativa, como um único arquivo HTML (sem dependências externas):
- Entradas do robô: peças coletadas por segundo, capacidade, peças lançadas por segundo, tempo de deslocamento entre coleta e pontuação.
- Para cada período (com a duração listada), simule os ciclos e mostre o cronograma: ação, início, fim, pontos.
- Use exatamente a tabela de pontuação acima e mostre o total por período e da partida.
- Indique quais RPs o cenário atinge.
- Permita salvar até 3 cenários e compará-los lado a lado.
- Botão "Copiar cenário" que gera um texto com nome, parâmetros, cronograma e pontuação para colar no 3DM.`,
  '1.3.2': 'Para cada fase da competição, proponha o papel de cada robô da aliança e do human player neste jogo, com o motivo, a partir da pontuação e dos RPs acima.',
  '1.4': `Liste as habilidades que um robô pode ter neste jogo, agrupadas por categoria (por exemplo, a peça de jogo ou o elemento da quadra).
- Cubra cada ação da tabela de pontuação e cada forma de atravessar a quadra.
- Para cada habilidade, dê 2 a 4 KPIs mensuráveis (ex.: tempo de alinhamento, área de aquisição, precisão).`,
  '1.5': `Para cada ação deste jogo, encontre jogos anteriores da FRC com ações parecidas:
- Ano e jogo, robô de referência (número da equipe), mecanismo usado e o que copiar dele.
- Termos de busca para achar vídeos.
- Marque com "(incerto)" o que você não tiver certeza.`,
  '1.6': `Desenhe as rotas dos autônomos listados, como um único arquivo HTML com SVG sobre um mapa simples da quadra vista de cima:
- Uma rota por autônomo, com setas, a posição inicial e as ações numeradas na ordem.
- O tempo estimado de cada trecho e o total, comparado com a duração do Auto.
- Os pontos estimados, com a tabela de pontuação acima.
- Avise quando uma rota viola uma regra-chave (cite o ID), por exemplo cruzar a linha central.`,
  '2': `Com a pontuação, os RPs e as habilidades, proponha a classificação das prioridades em Precisamos, Queremos, Seria bom e Ignorar:
- Cada prioridade é uma frase curta, com número quando possível (ex.: "Armazenar 35 bolas no mínimo", "Firerate de 3 FUEL/s").
- Diga em uma linha por que cada uma está na categoria e aponte prioridades que conflitam entre si.`,
  '3': `Proponha perguntas de prototipagem que possam ser respondidas com números, não "se vai funcionar":
- Ruim: "Ver se chuta longe". Bom: "Qual a compressão ideal (em mm) para a precisão desejada?".
- Para cada pergunta: subsistema, conceito, fidelidade necessária (Análise 2D, Protótipo físico simples ou Protótipo físico complexo) e como medir.`,
  '4.1': `Para cada arquétipo listado, descreva o robô e desenhe um esboço 2D (vista lateral e de cima) num único arquivo HTML com SVG:
- Posição de cada mecanismo no chassi e o volume ocupado.
- Quais prioridades "Precisamos" ele atende e quais ficam de fora.`,
  '4.2': `Revise a matriz de decisão de forma crítica. Não escolha o arquétipo: a decisão é da equipe.
- Aponte notas que parecem incoerentes com o gabarito de cada atributo.
- Aponte prioridades "Precisamos" que um arquétipo diz atender, mas que a descrição dele não sustenta.
- Liste as perguntas que a equipe deveria discutir antes de decidir.`,
  '5.1': `Traduza as prioridades em requisitos funcionais por subsistema:
- Cada requisito com uma métrica alvo mensurável e as restrições (peso, tamanho, regras do robô com o ID).`,
}

const DEFAULT_ASK = 'Revise esta etapa: aponte lacunas, contradições com o manual e o que vale aprofundar, sem inventar regras.'

const active = (items: Item[], stepId: string, kind: string) =>
  items.filter((i) => i.stepId === stepId && i.kind === kind && i.state === 'active')
const str = (v: unknown) => String(v ?? '').trim()

/** Markdown table of a kind's columns (header only, for "answer in this format"). */
const header = (k: ItemKindDef) => `| ${k.columns.filter((c) => c.type !== 'image').map((c) => c.label).join(' | ')} |`

/** Periods, pieces, zones, scoring, RPs, key rules and answered questions, from the team's items first, then the manual. */
function gameData(model: SeasonExtraction | undefined, context: Item[]): string[] {
  const out: string[] = []
  if (model?.periods?.length) out.push('### Períodos', ...model.periods.map((p) => `- ${p.name}: ${p.durationS} s`))
  if (model?.gamePieces?.length) out.push('### Peças de jogo', ...model.gamePieces.map((p) => `- ${p.name}${p.count ? ` (${p.count})` : ''}${p.notes ? ` — ${p.notes}` : ''}`))
  if (model?.zones?.length) out.push('### Zonas', ...model.zones.map((z) => `- ${z.name}${z.description ? ` — ${z.description}` : ''}`))

  const teamScoring = active(context, '1.1', 'scoring')
  const scoring = teamScoring.length
    ? teamScoring.map((i) => [str(i.data.acao), str(i.data.periodo), str(i.data.pontos), str(i.data.observacao)])
    : (model?.scoring ?? []).map((s) => [s.acao, s.periodo, String(s.pontos), s.observacao ?? ''])
  if (scoring.length) {
    out.push('### Pontuação', '| Ação | Período | Pontos | Observação |', '| --- | --- | --- | --- |',
      ...scoring.map(([a, p, n, o]) => `| ${a} | ${p} | ${n} | ${o} |`))
  }
  const teamRps = active(context, '1.1', 'rp')
  const rps = teamRps.length
    ? teamRps.map((i) => `- ${str(i.data.nome)}: ${str(i.data.requisito)}${i.data.depende_alianca === true ? ' (depende da aliança)' : ''}`)
    : (model?.rps ?? []).map((r) => `- ${r.nome}: ${r.requisito}${r.dependeAlianca ? ' (depende da aliança)' : ''}`)
  if (rps.length) out.push('### Ranking points', ...rps)

  const rules = active(context, '1.2', 'rule')
  if (rules.length) {
    out.push('### Regras-chave (da equipe)', ...rules.map((r) => {
      const pen = str(r.data.penalidade)
      return `- ${str(r.data.regra)}${pen ? ` (${pen})` : ''}: ${str(r.data.porque) || str(r.data.texto)}`
    }))
  }
  const answered = active(context, '1.2', 'question').filter((q) => str(q.data.resposta))
  if (answered.length) {
    out.push('### Burning questions respondidas', ...answered.map((q) => {
      const cit = str(q.data.citacao)
      return `- ${str(q.data.pergunta)} → ${str(q.data.resposta)}${cit ? ` (${cit})` : ''}`
    }))
  }
  return out
}

/**
 * Prompt for "Copiar prompt": who we are, the game data (readable, not JSON), the step and what the team filled in,
 * and a step-specific deliverable. `context` holds items of other steps (1.1 scoring/RPs, 1.2 rules/questions).
 */
export function buildStepPrompt(step: StepDef, items: Item[], model: SeasonExtraction | undefined, context: Item[] = []): string {
  const lines = [
    'Você está ajudando a equipe FRC 1156 (Under Control) na metodologia 3DM (Data Driven Decision-Making).',
    'Responda em português do Brasil e mantenha os termos do jogo em inglês, exatamente como aparecem abaixo.',
  ]
  if (model?.gameName) lines.push(`Jogo: ${model.gameName}`)
  const data = gameData(model, context)
  if (data.length) lines.push('', '## Dados do jogo', ...data)

  lines.push('', `## Etapa ${step.id} · ${step.title}`, step.description)
  if (step.guidance) lines.push(`O que esta etapa deve conter: ${step.guidance}`)
  lines.push('', '### O que a equipe já preencheu')
  // Only the template's kinds: the 1.6 planner keeps its own items (image, paths, modules) in the step too.
  const mine = items.filter((i) => i.stepId === step.id && i.state === 'active' && step.kinds.some((k) => k.kind === i.kind))
  for (const kind of step.kinds) {
    for (const item of mine.filter((i) => i.kind === kind.kind)) {
      const pairs = kind.columns
        .filter((c) => c.type !== 'image')
        .map((c) => [c.label, formatValue(c, item.data[c.key])] as const)
        .filter(([, v]) => v !== '')
        .map(([l, v]) => `${l}: ${v}`)
      if (pairs.length) lines.push(`- ${pairs.join(', ')}`)
    }
  }
  if (!mine.length) lines.push('(nada ainda)')

  lines.push('', '## Pedido', ASKS[step.id] ?? DEFAULT_ASK)
  // List steps: answer in the step's own columns, so it can be pasted back into the 3DM.
  if (step.view === 'table' && !['1.1', '1.3', '1.6', '4.1'].includes(step.id)) {
    const k = step.kinds.find((x) => x.card) ?? step.kinds[0]
    lines.push('', `Quando listar itens, use uma tabela com estas colunas, nesta ordem: ${header(k)}`)
  }
  return lines.join('\n')
}
