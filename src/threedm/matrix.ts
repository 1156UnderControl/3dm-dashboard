export interface MatrixInput {
  archetypes: string[];
  priorities: { id: string; bucket: 'Precisamos' | 'Queremos' }[];
  coverage: { archetypeId: string; priorityId: string; atende: boolean }[];
  attributes: { atributo: string; peso: number }[];
  scores: { archetypeId: string; attribute: string; nota: number }[];
}
export interface MatrixResult { coveragePct: number; finalPct: number; missingNeeds: string[] }

export function scoreMatrix(input: MatrixInput): Record<string, MatrixResult> {
  const { archetypes, priorities, coverage, attributes, scores } = input;
  const totalPeso = attributes.reduce((s, a) => s + a.peso, 0);
  const out: Record<string, MatrixResult> = {};
  for (const arch of archetypes) {
    const covered = (pid: string) =>
      coverage.some((c) => c.archetypeId === arch && c.priorityId === pid && c.atende);
    const coveredCount = priorities.filter((p) => covered(p.id)).length;
    const coveragePct = priorities.length === 0 ? 1 : coveredCount / priorities.length;
    const missingNeeds = priorities.filter((p) => p.bucket === 'Precisamos' && !covered(p.id)).map((p) => p.id);
    const sum = attributes.reduce((s, a) => {
      const nota = scores.find((x) => x.archetypeId === arch && x.attribute === a.atributo)?.nota ?? 0;
      return s + a.peso * nota;
    }, 0);
    // As in the team's spreadsheet: weighted average of 1–5 grades mapped to 0–100%; coverage is reported apart.
    const finalPct = totalPeso === 0 ? 0 : Math.min(100, Math.max(0, Math.round((100 * (sum / totalPeso - 1)) / 4)));
    out[arch] = { coveragePct, finalPct, missingNeeds };
  }
  return out;
}

/**
 * The top-scoring archetype vs. one that covers more priorities and is at most 5 points behind
 * (the most-covering such rival); null when there is none.
 */
export function closeCall(result: Record<string, MatrixResult>, archetypes: string[]): { top: string; rival: string } | null {
  const ids = archetypes.filter((a) => result[a]);
  if (ids.length < 2) return null;
  const top = ids.reduce((best, a) => (result[a].finalPct > result[best].finalPct ? a : best), ids[0]);
  const t = result[top];
  const rivals = ids.filter((a) => a !== top && result[a].coveragePct > t.coveragePct && t.finalPct - result[a].finalPct <= 5);
  if (!rivals.length) return null;
  const rival = rivals.reduce((best, a) => (result[a].coveragePct > result[best].coveragePct ? a : best), rivals[0]);
  return { top, rival };
}
