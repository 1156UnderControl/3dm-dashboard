import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: { fake: true }, rtdb: {} }))
vi.mock('../../data/items', () => ({
  createItem: vi.fn(), updateItem: vi.fn(), acceptItem: vi.fn(), rejectItem: vi.fn(), deleteItem: vi.fn(),
}))
vi.mock('../../data/presence', () => ({ setPresence: vi.fn(() => Promise.resolve()) }))

import { acceptItem, createItem, deleteItem, updateItem } from '../../data/items'
import { getStep } from '../../threedm/template'
import type { Item } from '../../threedm/types'
import { ItemCards } from './ItemCards'

const step = getStep('1.2')
const ruleKind = step.kinds[0]
const mk = (over: Partial<Item> & { data?: Record<string, unknown> }): Item => ({
  id: 'i1', stepId: '1.2', kind: 'rule', data: {}, origin: 'human', state: 'active',
  order: 1, createdBy: 'a@x', updatedBy: 'a@x', updatedAt: 1, ...over,
})
const g403 = mk({ id: 'i1', data: { regra: 'G403', penalidade: 'MAJOR FOUL', porque: 'Não pode…', texto: 'In AUTO…', categoria: 'Gameplay' } })

const renderCards = (items: Item[], extra: Partial<React.ComponentProps<typeof ItemCards>> = {}) =>
  render(<ItemCards sid="s1" stepDef={step} kindDef={ruleKind} items={items} readOnly={false} by="me@x" presence={{}} {...extra} />)
const headings = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

beforeEach(() => vi.clearAllMocks())

describe('ItemCards', () => {
  it('groups rules into named blocks in template order', () => {
    const items = [mk({ id: 'a', data: { regra: 'R401', categoria: 'Bumper' } }), g403, mk({ id: 'b', data: { regra: 'G407', categoria: 'Gameplay' } })]
    const { unmount } = renderCards(items)
    expect(headings()).toEqual(['Regras de jogo · 2', 'Regras do robô · 0', 'BUMPER · 1', 'Outras regras · 0'])
    unmount()
    renderCards(items, { mode: 'present' })
    expect(headings()).toEqual(['Regras de jogo · 2', 'BUMPER · 1'])
  })

  it('items outside the known groups still show', () => {
    renderCards([mk({ id: 'a', data: { regra: 'X1', categoria: '' } }), mk({ id: 'b', data: { regra: 'X2', categoria: 'Campo' } })])
    expect(headings().slice(-2)).toEqual(['Campo · 1', 'Sem Categoria · 1'])
  })

  it('card shows title, badge and fields as text, not inputs', () => {
    renderCards([g403])
    const card = screen.getByTestId('item-card')
    for (const t of ['G403', 'MAJOR FOUL', 'Não pode…', 'In AUTO…']) expect(within(card).getByText(t)).toBeInTheDocument()
    expect(within(card).queryByRole('textbox')).toBeNull()
  })

  it('clicking a field edits it and saves on blur', async () => {
    renderCards([g403])
    await userEvent.click(screen.getByText('Não pode…'))
    const box = screen.getByRole('textbox', { name: 'Por que é importante?' })
    await userEvent.type(box, ' x')
    await userEvent.tab()
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', g403, { porque: 'Não pode… x' })
    expect(screen.queryByRole('textbox', { name: 'Por que é importante?' })).toBeNull()
  })

  it('Adicionar adds to that block', async () => {
    renderCards([g403])
    const bumper = screen.getByRole('heading', { name: 'BUMPER · 0' }).closest('section')!
    await userEvent.click(within(bumper).getByRole('button', { name: 'Adicionar regra' }))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', { stepId: '1.2', kind: 'rule', data: { categoria: 'Bumper' } })
  })

  it('AI card accept and reject', async () => {
    renderCards([mk({ ...g403, origin: 'ai' })])
    expect(screen.getByRole('button', { name: 'Rejeitar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar' }))
    expect(acceptItem).toHaveBeenCalled()
  })

  it('shows who is editing a field', () => {
    renderCards([g403], { selfUid: 'u1', presence: { u2: { name: 'Fulano', field: 'i1.porque', at: 1 } } })
    expect(screen.getByText('Fulano está editando')).toBeInTheDocument()
  })

  it('read-only cards cannot be edited', async () => {
    renderCards([g403], { readOnly: true })
    await userEvent.click(screen.getByText('Não pode…'))
    expect(screen.queryByRole('textbox')).toBeNull()
    for (const name of ['Adicionar regra', 'Aceitar', 'Excluir']) expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('skill KPIs render as tags', () => {
    const skills = getStep('1.4')
    render(<ItemCards sid="s1" stepDef={skills} kindDef={skills.kinds[0]} readOnly={false} by="me@x" presence={{}}
      items={[mk({ stepId: '1.4', kind: 'skill', data: { habilidade: 'Pontuar FUEL', categoria: 'FUEL', kpis: 'Precisão; COG' } })]} />)
    expect(screen.getByText('Precisão')).toBeInTheDocument()
    expect(screen.getByText('COG')).toBeInTheDocument()
  })

  it('loading shows skeleton cards', () => {
    renderCards([], { loading: true })
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…')
    expect(screen.queryByTestId('item-card')).toBeNull()
  })

  it('archetype card lists abilities with notes', () => {
    const arch = getStep('4.1')
    render(<ItemCards sid="s1" stepDef={arch} kindDef={arch.kinds[0]} readOnly={false} by="me@x" presence={{}}
      items={[mk({ stepId: '4.1', kind: 'archetype', data: { nome: 'Spindexer com turret', habilidades: 'Shooter com turret — precisa ser curtinha\nIntake com 1 rolete' } })]} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Shooter com turret')
    expect(within(items[0]).getByText('precisa ser curtinha')).toHaveClass('text-slate-500')
    expect(screen.getByText('2D')).toBeInTheDocument()
    expect(screen.getByText('3D')).toBeInTheDocument()
  })

  it('primary fields come before muted ones', () => {
    renderCards([g403])
    const text = screen.getByTestId('item-card').textContent!
    expect(text.indexOf('Não pode…')).toBeLessThan(text.indexOf('In AUTO…'))
  })

  it('no extra bottom add button when every group has its own', () => {
    renderCards([g403])
    expect(screen.getAllByRole('button', { name: 'Adicionar regra' })).toHaveLength(4)
  })

  it('rare actions live in the ⋯ menu', async () => {
    const onHistory = vi.fn()
    renderCards([g403], { onHistory })
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Histórico' }))
    expect(onHistory).toHaveBeenCalledWith(g403)
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }))
    expect(deleteItem).toHaveBeenCalled()
  })

  it('a step can add its own block at the bottom of each card', () => {
    renderCards([g403], { cardFooter: (item) => <p>Extra de {String(item.data.regra)}</p> })
    expect(screen.getByText('Extra de G403')).toBeInTheDocument()
  })
})
