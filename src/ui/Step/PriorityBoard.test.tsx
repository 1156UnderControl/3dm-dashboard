import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: { fake: true }, rtdb: {} }))
vi.mock('../../data/items', () => ({
  createItem: vi.fn(), updateItem: vi.fn(), acceptItem: vi.fn(), rejectItem: vi.fn(), deleteItem: vi.fn(),
}))
vi.mock('../../data/presence', () => ({ setPresence: vi.fn(() => Promise.resolve()) }))
const skills: unknown[] = []
vi.mock('../../data/hooks', () => ({
  useItems: () => ({ data: skills, loading: false, error: null }),
}))

import { createItem, deleteItem, updateItem } from '../../data/items'
import { getStep } from '../../threedm/template'
import type { Item } from '../../threedm/types'
import PriorityBoard from './PriorityBoard'

const stepDef = getStep('2')
const kindDef = stepDef.kinds[0]
const mk = (over: Partial<Item>): Item => ({
  id: 'p1', stepId: '2', kind: 'priority', data: { item: 'Coletar FUEL', bucket: 'Precisamos' }, origin: 'human',
  state: 'active', order: 1, createdBy: 'a@x', updatedBy: 'a@x', updatedAt: 1, ...over,
})
const sk = (id: string, habilidade: string): Item => ({
  id, stepId: '1.4', kind: 'skill', data: { habilidade }, origin: 'human', state: 'active', order: 1,
  createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const renderBoard = (items: Item[]) =>
  render(<PriorityBoard sid="s1" stepDef={stepDef} kindDef={kindDef} items={items} readOnly={false} by="me@x" presence={{}} />)

beforeEach(() => { vi.clearAllMocks(); skills.length = 0 })

describe('PriorityBoard', () => {
  it('dragging a card by its handle onto another category moves it there', () => {
    const item = mk({})
    renderBoard([item])
    const data: Record<string, string> = {}
    const dataTransfer = {
      setData: (t: string, v: string) => { data[t] = v }, getData: (t: string) => data[t] ?? '',
      get types() { return Object.keys(data) }, setDragImage: vi.fn(), effectAllowed: '', dropEffect: '',
    }
    fireEvent.dragStart(screen.getByTitle('Arrastar Coletar FUEL'), { dataTransfer })
    const target = screen.getByTestId('col-Ignorar')
    fireEvent.dragOver(target, { dataTransfer })
    expect(target).toHaveAttribute('data-drop-target')
    fireEvent.drop(target, { dataTransfer })
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', item, { bucket: 'Ignorar' })
    expect(target).not.toHaveAttribute('data-drop-target')
  })

  it('dropping a card on its own category does nothing', () => {
    renderBoard([mk({})])
    const data: Record<string, string> = {}
    const dataTransfer = { setData: (t: string, v: string) => { data[t] = v }, getData: (t: string) => data[t] ?? '', get types() { return Object.keys(data) }, setDragImage: vi.fn() }
    fireEvent.dragStart(screen.getByTitle('Arrastar Coletar FUEL'), { dataTransfer })
    fireEvent.drop(screen.getByTestId('col-Precisamos'), { dataTransfer })
    expect(updateItem).not.toHaveBeenCalled()
  })

  it('without dragging, the ⋯ menu moves a card to the other categories', async () => {
    const item = mk({})
    renderBoard([item])
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    expect(screen.queryByRole('menuitem', { name: 'Mover para Precisamos' })).toBeNull()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para Queremos' }))
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', item, { bucket: 'Queremos' })
  })

  it('there is no Mover para… select any more', () => {
    renderBoard([mk({})])
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('places cards in columns, unclassified in Sem classificação', () => {
    renderBoard([mk({}), mk({ id: 'p2', data: { item: 'X', bucket: '' } })])
    expect(within(screen.getByTestId('col-Precisamos')).getByDisplayValue('Coletar FUEL')).toBeInTheDocument()
    expect(within(screen.getByTestId('col-sem')).getByDisplayValue('X')).toBeInTheDocument()
  })

  it('import skills does not duplicate existing items', async () => {
    skills.push(sk('s1', 'Coletar fuel'), sk('s2', 'Escalar'))
    renderBoard([mk({ data: { item: '  coletar FUEL ', bucket: '' } })])
    await userEvent.click(screen.getByRole('button', { name: 'Importar habilidades da 1.4' }))
    expect(createItem).toHaveBeenCalledTimes(1)
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x',
      { stepId: '2', kind: 'priority', data: { item: 'Escalar', bucket: '' } })
  })

  it('AI cards show badge and accept button', () => {
    renderBoard([mk({ origin: 'ai', citation: 'm' })])
    expect(screen.getByText('IA')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aceitar' })).toBeInTheDocument()
  })

  it('editing a card title and blurring calls updateItem once with the new title', async () => {
    const item = mk({})
    renderBoard([item])
    const input = screen.getByLabelText('Item')
    await userEvent.clear(input)
    await userEvent.type(input, 'novo')
    await userEvent.tab()
    expect(updateItem).toHaveBeenCalledTimes(1)
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', item, { item: 'novo' })
  })

  it('blur without change does not save', async () => {
    renderBoard([mk({})])
    await userEvent.click(screen.getByLabelText('Item'))
    await userEvent.tab()
    expect(updateItem).not.toHaveBeenCalled()
  })

  it('human card has Excluir and Histórico in the ⋯ menu; AI card has no Excluir', async () => {
    const onHistory = vi.fn()
    const human = mk({})
    const { unmount } = render(<PriorityBoard sid="s1" stepDef={stepDef} kindDef={kindDef} items={[human]} readOnly={false} by="me@x" presence={{}} onHistory={onHistory} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }))
    expect(deleteItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', human)
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Histórico' }))
    expect(onHistory).toHaveBeenCalledWith(human)
    unmount()
    renderBoard([mk({ origin: 'ai' })])
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    expect(screen.queryByRole('menuitem', { name: 'Excluir' })).toBeNull()
  })

  it('parking lot comes first, then Precisamos, Queremos, Seria bom, and Ignorar last', () => {
    renderBoard([])
    const order = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(order).toEqual(['Parking lot · 0', 'Precisamos · 0', 'Queremos · 0', 'Seria bom · 0', 'Ignorar · 0'])
  })

  it('each category explains itself with the spreadsheet wording', () => {
    renderBoard([])
    expect(within(screen.getByTestId('col-Precisamos')).getByText(/sem isso o robô é inútil/i)).toBeInTheDocument()
    expect(within(screen.getByTestId('col-Queremos')).getByText(/aumenta muito a competitividade, mas não é vital/i)).toBeInTheDocument()
    expect(within(screen.getByTestId('col-Ignorar')).getByText(/não vamos pegar do chão/i)).toBeInTheDocument()
  })

  it('a priority is one line of text, like in the spreadsheet: no Meta or Motivo fields', () => {
    renderBoard([mk({ data: { item: 'Armazenar 35 bolas no mínimo', bucket: 'Queremos' } })])
    expect(screen.getByLabelText('Item')).toHaveValue('Armazenar 35 bolas no mínimo')
    expect(screen.queryByLabelText('Meta')).toBeNull()
    expect(screen.queryByLabelText('Motivo')).toBeNull()
  })

  it('adding in the parking lot creates an unclassified item; adding in a category uses it', async () => {
    renderBoard([])
    await userEvent.click(within(screen.getByTestId('col-sem')).getByRole('button', { name: 'Adicionar prioridade' }))
    expect(createItem).toHaveBeenLastCalledWith({ fake: true }, 's1', 'me@x', { stepId: '2', kind: 'priority', data: { item: '', bucket: '' } })
    await userEvent.click(within(screen.getByTestId('col-Queremos')).getByRole('button', { name: 'Adicionar prioridade' }))
    expect(createItem).toHaveBeenLastCalledWith({ fake: true }, 's1', 'me@x', { stepId: '2', kind: 'priority', data: { item: '', bucket: 'Queremos' } })
  })

  it('presentation shows the board without editing controls', () => {
    render(<PriorityBoard sid="s1" stepDef={stepDef} kindDef={kindDef} items={[mk({})]} readOnly={false} by="me@x" presence={{}} mode="present" />)
    expect(screen.queryByRole('button', { name: 'Adicionar prioridade' })).toBeNull()
    expect(screen.queryByTitle(/^Arrastar/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mais ações' })).toBeNull()
  })

  it('archived (readOnly) cards are not editable', () => {
    render(<PriorityBoard sid="s1" stepDef={stepDef} kindDef={kindDef} items={[mk({})]} readOnly by="me@x" presence={{}} />)
    expect(screen.getByLabelText('Item')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull()
  })
})
