import { describe, it, expect } from 'vitest';
import { closeCall, normalizeWeights, scoreMatrix, type MatrixResult } from './matrix';

const priorities = [
  { id: 'p1', bucket: 'Precisamos' as const },
  { id: 'p2', bucket: 'Queremos' as const },
];
const attributes = [{ atributo: 'speed', peso: 1 }, { atributo: 'cost', peso: 3 }];
const base = {
  archetypes: ['A', 'B'],
  priorities,
  coverage: [
    { archetypeId: 'A', priorityId: 'p1', atende: true },
    { archetypeId: 'A', priorityId: 'p2', atende: true },
    { archetypeId: 'B', priorityId: 'p1', atende: false },
    { archetypeId: 'B', priorityId: 'p2', atende: true },
  ],
  attributes,
  scores: [
    { archetypeId: 'A', attribute: 'speed', nota: 5 },
    { archetypeId: 'A', attribute: 'cost', nota: 5 },
    { archetypeId: 'B', attribute: 'speed', nota: 5 },
    { archetypeId: 'B', attribute: 'cost', nota: 1 },
  ],
};

describe('scoreMatrix', () => {
  it('A covers all, B misses one Precisamos', () => {
    const r = scoreMatrix(base);
    expect(r.A.coveragePct).toBe(1);
    expect(r.A.missingNeeds).toEqual([]);
    expect(r.B.coveragePct).toBe(0.5);
    expect(r.B.missingNeeds).toEqual(['p1']);
  });
  it('final score is the spreadsheet formula', () => {
    const w = [['Simplicity', 0.2], ['Versionabilidade', 0.15], ['CoG', 0.1], ['Knowledge Base', 0.2], ['Manufacturability', 0.2], ['Cost', 0.15]] as const;
    const grades: Record<string, number[]> = { A1: [4, 4, 3.8, 4, 3, 3], A2: [3, 3, 4, 4, 2, 4], A3: [4, 5, 3.6, 5, 4, 4] };
    const r = scoreMatrix({
      archetypes: ['A1', 'A2', 'A3'], priorities: [], coverage: [],
      attributes: w.map(([atributo, peso]) => ({ atributo, peso })),
      scores: Object.entries(grades).flatMap(([a, ns]) => ns.map((nota, i) => ({ archetypeId: a, attribute: w[i][0], nota }))),
    });
    expect([r.A1.finalPct, r.A2.finalPct, r.A3.finalPct]).toEqual([66, 56, 83]);
  });
  it('coverage stays separate from the final score', () => {
    const r = scoreMatrix(base);
    expect(r.B.coveragePct).toBe(0.5);
    const full = scoreMatrix({ ...base, coverage: base.coverage.map((c) => ({ ...c, atende: true })) });
    expect(full.B.finalPct).toBe(r.B.finalPct);
    expect(r.A.finalPct).toBe(100);
  });
  it('weights summing to 0 -> final 0, no NaN', () => {
    const r = scoreMatrix({ ...base, attributes: [{ atributo: 'speed', peso: 0 }] });
    expect(r.A.finalPct).toBe(0);
  });
  it('no priorities -> coveragePct 1', () => {
    const r = scoreMatrix({ ...base, priorities: [], coverage: [] });
    expect(r.A.coveragePct).toBe(1);
    expect(r.A.missingNeeds).toEqual([]);
  });
  it('missing coverage entry counts as not covered; Queremos not in missingNeeds', () => {
    const r = scoreMatrix({ ...base, coverage: [] });
    expect(r.A.coveragePct).toBe(0);
    expect(r.A.missingNeeds).toEqual(['p1']);
  });
  it('missing grades never go below 0%', () => {
    const r = scoreMatrix({ ...base, scores: [] });
    expect(r.A.finalPct).toBe(0);
  });
});

describe('closeCall', () => {
  const res = (f: number, c: number): MatrixResult => ({ finalPct: f, coveragePct: c, missingNeeds: [] });
  it('flags a near rival with more coverage', () => {
    expect(closeCall({ A3: res(83, 0.88), A1: res(79, 1) }, ['A1', 'A3'])).toEqual({ top: 'A3', rival: 'A1' });
  });
  it('ignores rivals more than 5 points behind or with less coverage', () => {
    expect(closeCall({ A3: res(83, 0.88), A1: res(77, 1) }, ['A1', 'A3'])).toBeNull();
    expect(closeCall({ A3: res(83, 0.88), A1: res(79, 0.8) }, ['A1', 'A3'])).toBeNull();
  });
});

describe('normalizeWeights', () => {
  it('scales weights to sum exactly 1, keeping proportions', () => {
    expect(normalizeWeights([0.2, 0.3])).toEqual([0.4, 0.6]);
    const out = normalizeWeights([0.2, 0.15, 0.15, 0.1, 0.2, 0.2, 0.15])!;
    expect(out.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 10);
    expect(Math.abs(out[0] - 0.2 / 1.15)).toBeLessThanOrEqual(0.01);
  });
  it('returns null when there is nothing to scale', () => {
    expect(normalizeWeights([0, 0])).toBeNull();
    expect(normalizeWeights([])).toBeNull();
  });
});
