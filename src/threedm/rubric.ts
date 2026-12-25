/** 1–5 rubric for the 4.2 attributes, from the team's spreadsheet ("Score overview": 1 = ruim, 3 = normal, 5 = bom). */
export interface Rubric { explicacao: string; niveis: [string, string, string, string, string] }

export const RUBRIC: Record<string, Rubric> = {
  Simplicity: {
    explicacao: 'Simplicidade dos subsistemas pelos graus de liberdade empilhados (método da 1678).',
    niveis: ['4 ou mais DoF empilhados', '3,5 DoF empilhados', '3 DoF empilhados', '2,5 DoF empilhados', '2 ou menos DoF empilhados'],
  },
  'Driver friendly': {
    explicacao: 'Facilidade de coletar, pontuar e atravessar a quadra.',
    niveis: [
      'Interface pouco intuitiva, curva de aprendizado íngreme', 'Um tanto difícil de operar; exige prática para dominar',
      'Curva de aprendizado razoável, com alguns controles intuitivos', 'Controles quase todos intuitivos, curva de aprendizado curta',
      'Intuitivo e fácil de operar',
    ],
  },
  CoG: {
    explicacao: 'Altura do centro de gravidade do robô em cm a partir do chão. CoG baixo melhora a pilotagem.',
    niveis: ['Acima do limite superior', 'CoG um pouco alto', 'CoG neutro', 'CoG baixo', 'Abaixo do limite inferior'],
  },
  'Knowledge Base': {
    explicacao: 'Reaproveitamento de conceitos de subsistema de temporadas anteriores.',
    niveis: [
      'Todos os conceitos de subsistema são novos', 'Menos da metade reaproveitada', 'Metade nova',
      'Mais da metade reaproveitada', 'Todos os conceitos reaproveitados',
    ],
  },
  Manufacturability: {
    explicacao: 'Recursos para construir e consertar os subsistemas (pessoas, habilidade, tempo, ferramentas).',
    niveis: [
      'Quase impossível de fabricar a tempo', 'Exige muita habilidade e esforço para fabricar', 'Razoável de fabricar e montar',
      'Dá para fabricar no tempo previsto sem muitas incertezas', 'Fácil de fabricar no tempo previsto, com folga para retrabalho',
    ],
  },
  Cost: {
    explicacao: 'Custo dos componentes. Custo alto reduz as peças de reposição.',
    niveis: [
      'Custo bem acima do orçamento', 'Exige controle cuidadoso do orçamento e pode limitar o escopo',
      'Cabe num orçamento razoável com alguns compromissos', 'Dentro do orçamento, quase sem compromissos', 'Custo mínimo, sobra recurso',
    ],
  },
}

/** Rubric by attribute name, ignoring case and spaces at the ends. */
export function rubricFor(atributo: string): Rubric | undefined {
  const key = Object.keys(RUBRIC).find((k) => k.toLowerCase() === atributo.trim().toLowerCase())
  return key ? RUBRIC[key] : undefined
}

/** The spreadsheet's attributes, with Driver friendly added below Versionabilidade. */
export const DEFAULT_ATTRIBUTES: [string, number][] = [
  ['Simplicity', 0.2], ['Versionabilidade', 0.15], ['Driver friendly', 0.15], ['CoG', 0.1],
  ['Knowledge Base', 0.2], ['Manufacturability', 0.2], ['Cost', 0.15],
]
