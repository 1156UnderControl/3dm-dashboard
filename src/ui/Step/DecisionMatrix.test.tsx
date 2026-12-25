import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: { fake: true }, rtdb: {} }))
vi.mock('../../data/items', () => ({
  createItem: vi.fn(() => Promise.resolve('new1')), updateItem: vi.fn(), acceptItem: vi.fn(), rejectItem: vi.fn(), deleteItem: vi.fn(),
}))
vi.mock('../../data/presence', () => ({ setPresence: vi.fn(() => Promise.resolve()) }))
const mkI = (id: string, stepId: string, kind: string, data: Record<string, unknown>) => ({
  id, stepId, kind, data, origin: 'human', state: 'active', order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const byStep: Record<string, unknown[]> = {
  '2': [mkI('p1', '2', 'priority', { item: 'Coletar FUEL', bucket: 'Precisamos' }),
    mkI('p2', '2', 'priority', { item: 'Escalar', bucket: 'Queremos' }),
    mkI('p3', '2', 'priority', { item: 'Ignorado', bucket: 'Ignorar' })],
  '4.1': [mkI('a1', '4.1', 'archetype', { nome: 'Arq A' }), mkI('a2', '4.1', 'archetype', { nome: 'Arq B' })],
}
vi.mock('../../data/hooks', () => ({
  useItems: (_s: string, step: string) => ({ data: byStep[step] ?? [], loading: false, error: null }),
}))
const scoreMock = vi.fn()
const closeMock = vi.fn()
vi.mock('../../threedm/matrix', () => ({ scoreMatrix: (i: unknown) => scoreMock(i), closeCall: (...a: unknown[]) => closeMock(...a) }))

import { createItem, updateItem } from '../../data/items'
import { getStep } from '../../threedm/template'
import type { Item } from '../../threedm/types'
import DecisionMatrix from './DecisionMatrix'

const stepDef = getStep('4.2')
const own = (extra: Item[] = []) => [
  mkI('at1', '4.2', 'attribute', { atributo: 'Simplicity', peso: 0.2 }), ...extra,
] as Item[]
const renderIt = (items: Item[]) =>
  render(<DecisionMatrix sid="s1" stepDef={stepDef} items={items} readOnly={false} by="me@x" presence={{}} />)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(createItem).mockImplementation(() => Promise.resolve('new1'))
  scoreMock.mockReturnValue({ a1: { coveragePct: 0.5, finalPct: 83, missingNeeds: [] }, a2: { coveragePct: 0.5, finalPct: 40, missingNeeds: [] } })
  closeMock.mockReturnValue(null)
})

describe('DecisionMatrix', () => {
  it('shows final percent from scoreMatrix', () => {
    renderIt(own())
    expect(screen.getByTestId('final-a1')).toHaveTextContent('83%')
    expect(screen.getByTestId('coverage-a1')).toHaveTextContent('50%')
    expect(screen.queryByTestId('weighted-a1')).toBeNull()
    expect(screen.queryByText(/Precisamos não atendidas/)).toBeNull()
  })

  it('warns on a close call', () => {
    scoreMock.mockReturnValue({ a1: { coveragePct: 0.88, finalPct: 83, missingNeeds: [] }, a2: { coveragePct: 1, finalPct: 79, missingNeeds: [] } })
    closeMock.mockReturnValue({ top: 'a1', rival: 'a2' })
    renderIt(own())
    expect(screen.getByText('Arq A tem a maior nota (83%), mas Arq B cobre mais prioridades (100% contra 88%) e está só 4 pontos atrás.')
      .closest('[data-tone]')).toHaveAttribute('data-tone', 'warning')
  })

  it('shows the rubric line for the current grade', () => {
    renderIt([mkI('at2', '4.2', 'attribute', { atributo: 'Driver friendly', peso: 0.15 }),
      mkI('sc1', '4.2', 'score', { archetypeId: 'a1', attribute: 'Driver friendly', nota: 4 })] as Item[])
    expect(screen.getByText('4: Controles quase todos intuitivos, curva de aprendizado curta')).toBeInTheDocument()
  })

  it('Gabarito opens the five levels', async () => {
    renderIt([mkI('at2', '4.2', 'attribute', { atributo: 'Driver friendly', peso: 0.15 })] as Item[])
    await userEvent.click(screen.getByRole('button', { name: 'Gabarito' }))
    expect(screen.getByText('1: Interface pouco intuitiva, curva de aprendizado íngreme')).toBeInTheDocument()
    expect(screen.getByText('5: Intuitivo e fácil de operar')).toBeInTheDocument()
  })

  it('warns about uncovered Precisamos', () => {
    scoreMock.mockReturnValue({ a1: { coveragePct: 0, finalPct: 0, missingNeeds: ['p1'] }, a2: { coveragePct: 0, finalPct: 0, missingNeeds: [] } })
    renderIt(own())
    expect(screen.getByText(/Precisamos não atendidas/)).toHaveTextContent('Coletar FUEL')
    // A warning, not an error: amber notice with an icon.
    expect(screen.getByText(/Precisamos não atendidas/).closest('[data-tone]')).toHaveAttribute('data-tone', 'warning')
  })

  it('toggling coverage creates an item, then updates', async () => {
    renderIt(own())
    await userEvent.click(screen.getByLabelText('Coletar FUEL / Arq A'))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x',
      { stepId: '4.2', kind: 'coverage', data: { archetypeId: 'a1', priorityId: 'p1', atende: true } })
  })

  it('toggling existing coverage updates it', async () => {
    const cov = mkI('c1', '4.2', 'coverage', { archetypeId: 'a1', priorityId: 'p1', atende: true }) as Item
    renderIt(own([cov]))
    await userEvent.click(screen.getByLabelText('Coletar FUEL / Arq A'))
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', cov, { atende: false })
  })

  it('clamps score to 0-5', async () => {
    renderIt(own())
    const input = screen.getByLabelText('Simplicity / Arq A')
    await userEvent.type(input, '9')
    await userEvent.tab()
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x',
      { stepId: '4.2', kind: 'score', data: { archetypeId: 'a1', attribute: 'Simplicity', nota: 5 } })
  })

  it('Escolher requires justificativa', async () => {
    renderIt(own())
    await userEvent.selectOptions(screen.getByLabelText('Arquétipo escolhido'), 'a1')
    expect(screen.getByRole('button', { name: 'Escolher' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Justificativa'), 'melhor')
    await userEvent.click(screen.getByRole('button', { name: 'Escolher' }))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x',
      { stepId: '4.2', kind: 'choice', data: { archetypeId: 'a1', justificativa: 'melhor' } })
  })

  it('rapid coverage toggles on an empty cell create once then update', async () => {
    renderIt(own())
    const box = screen.getByLabelText('Coletar FUEL / Arq A')
    await userEvent.click(box)
    await userEvent.click(box)
    await vi.waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1))
    expect(createItem).toHaveBeenCalledTimes(1)
    expect(vi.mocked(updateItem).mock.calls[0][3]).toMatchObject({ id: 'new1' })
  })

  it('double-click Escolher creates one choice', async () => {
    renderIt(own())
    await userEvent.selectOptions(screen.getByLabelText('Arquétipo escolhido'), 'a1')
    await userEvent.type(screen.getByLabelText('Justificativa'), 'melhor')
    const btn = screen.getByRole('button', { name: 'Escolher' })
    await userEvent.dblClick(btn)
    expect(createItem).toHaveBeenCalledTimes(1)
  })

  it('double-click Usar atributos padrão seeds 7 attributes once', async () => {
    vi.mocked(createItem).mockImplementation(() => new Promise((r) => setTimeout(() => r('x'), 30)))
    renderIt([])
    const btn = screen.getByRole('button', { name: 'Usar atributos padrão' })
    await userEvent.dblClick(btn)
    await vi.waitFor(() => expect(createItem).toHaveBeenCalledTimes(7), { timeout: 3000 })
    // wait for the last save to finish so its state update doesn't land after teardown
    await vi.waitFor(() => expect(btn).toBeEnabled())
    expect(createItem).toHaveBeenCalledTimes(7)
  })

  it('knowledge base counts set the grade', async () => {
    renderIt([mkI('kb', '4.2', 'attribute', { atributo: 'Knowledge Base', peso: 0.2 })] as Item[])
    await userEvent.type(screen.getByLabelText('Reaproveitados / Arq A'), '3')
    await userEvent.tab()
    await userEvent.type(screen.getByLabelText('Total / Arq A'), '4')
    await userEvent.tab()
    const last = [...vi.mocked(createItem).mock.calls.map((c) => c[3].data), ...vi.mocked(updateItem).mock.calls.map((c) => c[4])].at(-1)
    expect(last).toMatchObject({ total: 4, nota: 4 })
  })

  it('CoG needs valid bounds', async () => {
    renderIt([mkI('cog', '4.2', 'attribute', { atributo: 'CoG', peso: 0.1 })] as Item[])
    expect(screen.getAllByText('Defina os limites').length).toBeGreaterThan(0)
    await userEvent.type(screen.getByLabelText('CoG (cm) / Arq A'), '35')
    await userEvent.tab()
    const all = [...vi.mocked(createItem).mock.calls.map((c) => c[3].data), ...vi.mocked(updateItem).mock.calls.map((c) => c[4])]
    expect(all.some((d) => 'nota' in (d as object))).toBe(false)
  })

  it('CoG grade from bounds', async () => {
    renderIt([mkI('cog', '4.2', 'attribute', { atributo: 'CoG', peso: 0.1, cog_min: 25, cog_max: 45 })] as Item[])
    await userEvent.type(screen.getByLabelText('CoG (cm) / Arq A'), '35')
    await userEvent.tab()
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x',
      { stepId: '4.2', kind: 'score', data: { archetypeId: 'a1', attribute: 'CoG', cog_cm: 35, nota: 3 } })
  })

  it('Calcular opens the simplicity calculator', async () => {
    renderIt(own())
    await userEvent.click(screen.getAllByRole('button', { name: 'Calcular' })[0])
    expect(screen.getByRole('dialog', { name: 'Simplicidade · Arq A' })).toBeInTheDocument()
  })

  it('grade rows follow the attribute order and the heading says 1 a 5', () => {
    const at = (id: string, atributo: string, order: number) => ({ ...mkI(id, '4.2', 'attribute', { atributo, peso: 0.1 }), order })
    renderIt([at('x2', 'Cost', 2), at('x1', 'Simplicity', 1)] as Item[])
    expect(screen.getByRole('heading', { name: 'Notas (1 a 5)' })).toBeInTheDocument()
    const inputs = screen.getAllByLabelText(/ \/ Arq A$/).map((i) => i.getAttribute('aria-label'))
    expect(inputs.indexOf('Simplicity / Arq A')).toBeLessThan(inputs.indexOf('Cost / Arq A'))
  })

  it('weight sliders save the attribute weight', () => {
    renderIt(own())
    const slider = screen.getByRole('slider', { name: 'Peso de Simplicity' })
    fireEvent.change(slider, { target: { value: '0.3' } })
    fireEvent.pointerUp(slider)
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', expect.objectContaining({ id: 'at1' }), { peso: 0.3 })
  })
})
