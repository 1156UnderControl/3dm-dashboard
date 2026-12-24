import { describe, expect, test } from 'vitest';
import { STAGES, STEPS, getStep } from './template';

describe('3DM template', () => {
  test('has 14 steps across 5 stages in order', () => {
    expect(STEPS.map((s) => s.id)).toEqual([
      '1.1', '1.2', '1.3', '1.3.2', '1.4', '1.5', '1.6', '2', '3', '4.1', '4.2', '5.1', '5.2', '5.3',
    ]);
    expect(STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5]);
    for (const s of STEPS) expect(STAGES.some((g) => g.stage === s.stage)).toBe(true);
  });

  test('every step has at least one kind and unique column keys per kind', () => {
    for (const step of STEPS) {
      expect(step.kinds.length).toBeGreaterThan(0);
      expect(step.title).toBeTruthy();
      expect(step.description).toBeTruthy();
      for (const kind of step.kinds) {
        expect(kind.columns.length).toBeGreaterThan(0);
        const keys = kind.columns.map((c) => c.key);
        expect(new Set(keys).size).toBe(keys.length);
        for (const k of keys) expect(k).toMatch(/^[a-zA-Z][a-zA-Z0-9_]*$/);
      }
    }
  });

  test('enum columns have options', () => {
    for (const step of STEPS)
      for (const kind of step.kinds)
        for (const col of kind.columns)
          if (col.type === 'enum') expect(col.options?.length ?? 0).toBeGreaterThan(0);
  });

  test('step 2 priority buckets are exactly Precisamos/Queremos/Seria bom/Ignorar', () => {
    const step = getStep('2');
    expect(step.view).toBe('priority-board');
    const bucket = step.kinds.find((k) => k.kind === 'priority')!.columns.find((c) => c.key === 'bucket')!;
    expect(bucket.options).toEqual(['Precisamos', 'Queremos', 'Seria bom', 'Ignorar']);
    expect(step.guidance).toBeTruthy();
  });

  test('special views and kinds', () => {
    expect(getStep('4.2').view).toBe('decision-matrix');
    expect(getStep('5.2').view).toBe('cad-flow');
    expect(getStep('4.2').kinds.map((k) => k.kind)).toEqual(['attribute', 'score', 'mechanism', 'coverage', 'choice']);
  });

  test('getStep throws for unknown id', () => {
    expect(() => getStep('9')).toThrow();
    expect(getStep('1.3.2').kinds[0].kind).toBe('role-scenario');
  });
});

describe('card layout', () => {
  const kinds = STEPS.flatMap((s) => s.kinds)
  test('every card config references columns of its kind', () => {
    for (const k of kinds.filter((x) => x.card)) {
      const cols = k.columns.map((c) => c.key)
      const c = k.card!
      for (const key of [c.title, c.groupBy, ...(c.badges ?? []), ...(c.tags ?? []), ...(c.muted ?? [])].filter(Boolean)) {
        expect(cols, `${k.kind}.${key}`).toContain(key)
      }
    }
  })
  test('every list step kind has a card', () => {
    for (const s of STEPS.filter((x) => x.view === 'table')) for (const k of s.kinds) expect(k.card, `${s.id}/${k.kind}`).toBeDefined()
  })
  test('1.1 starts with the field image and 1.3 with the calculator link', () => {
    const field = getStep('1.1').kinds[0]
    expect(field.kind).toBe('field')
    expect(field.columns.find((c) => c.key === 'imagem')?.type).toBe('image')
    const calc = getStep('1.3').kinds[0]
    expect(calc.kind).toBe('calculator')
    expect(calc.columns.find((c) => c.key === 'link')?.type).toBe('link')
  })
  test('prompts for 1.1, 1.3 and 1.6', () => {
    for (const id of ['1.1', '1.3', '1.6']) expect(getStep(id).prompt?.length).toBeGreaterThan(20)
  })
})

describe('4.2 rubric and mechanisms', () => {
  test('rubric covers the default attributes except Versionabilidade', async () => {
    const { DEFAULT_ATTRIBUTES, rubricFor } = await import('./rubric')
    expect(DEFAULT_ATTRIBUTES.map(([a]) => a)).toEqual(['Simplicity', 'Versionabilidade', 'Driver friendly', 'CoG', 'Knowledge Base', 'Manufacturability', 'Cost'])
    for (const [a] of DEFAULT_ATTRIBUTES.filter(([a]) => a !== 'Versionabilidade')) expect(rubricFor(a)?.niveis).toHaveLength(5)
    expect(rubricFor('simplicity')).toBeDefined()
    expect(rubricFor('Versionabilidade')).toBeUndefined()
  })
  test('4.2 has the mechanism kind and calculator columns', () => {
    const s = getStep('4.2')
    expect(s.kinds.find((k) => k.kind === 'mechanism')?.columns.map((c) => c.key)).toEqual(['archetypeId', 'nome', 'tipo', 'montadoEm', 'extras'])
    expect(s.kinds.find((k) => k.kind === 'score')?.columns.map((c) => c.key)).toEqual(expect.arrayContaining(['reaproveitados', 'total', 'cog_cm']))
    // CoG bounds are stored on the attribute item but edited in the CoG grade row, not as attribute table columns.
    expect(s.kinds.find((k) => k.kind === 'attribute')?.columns.map((c) => c.key)).toEqual(['atributo', 'peso'])
  })
})
