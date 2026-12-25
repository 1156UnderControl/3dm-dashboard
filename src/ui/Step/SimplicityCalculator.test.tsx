import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: { fake: true }, rtdb: {} }))
vi.mock('../../data/items', () => ({ createItem: vi.fn(), updateItem: vi.fn(), deleteItem: vi.fn() }))

import { createItem } from '../../data/items'
import type { Item } from '../../threedm/types'
import SimplicityCalculator from './SimplicityCalculator'

const mech = (id: string, nome: string, montadoEm = '', tipo = 'rot-pos', extras = 0): Item => ({
  id, stepId: '4.2', kind: 'mechanism', data: { archetypeId: 'a1', nome, tipo, montadoEm, extras },
  origin: 'human', state: 'active', order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const mechs = [mech('t', 'Turret'), mech('h', 'Hood', 't'), mech('f', 'Flywheel / shooter', 'h', 'rot-cont'), mech('i', 'Intake com pivô')]
const renderIt = (items = mechs, onUseGrade = vi.fn(), onClose = vi.fn()) => {
  render(<SimplicityCalculator sid="s1" by="me@x" stepId="4.2" archetype={{ id: 'a1', nome: 'Arq A' }} mechanisms={items}
    readOnly={false} onUseGrade={onUseGrade} onClose={onClose} />)
  return { onUseGrade, onClose }
}

beforeEach(() => vi.clearAllMocks())

describe('SimplicityCalculator', () => {
  it('shows the longest chain and grade', () => {
    renderIt()
    expect(screen.getByRole('dialog', { name: 'Simplicidade · Arq A' })).toHaveTextContent('Chassi → Turret → Hood → Flywheel / shooter = 3 DoF → nota 3')
  })
  it('asks for mechanisms when empty', () => {
    renderIt([])
    expect(screen.getByText('Adicione os mecanismos do arquétipo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Usar nota/ })).toBeDisabled()
  })
  it('adds a mechanism from the library', async () => {
    renderIt()
    await userEvent.selectOptions(screen.getByLabelText('Mecanismo da biblioteca'), 'Elevador')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x',
      { stepId: '4.2', kind: 'mechanism', data: { archetypeId: 'a1', nome: 'Elevador', tipo: 'linear', montadoEm: '', extras: 1 } })
  })
  it('mounted-on options exclude itself', () => {
    renderIt()
    const select = screen.getByLabelText('Montado em / Turret')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Chassi', 'Hood', 'Flywheel / shooter', 'Intake com pivô'])
  })
  it('Usar nota calls onUseGrade and closes', async () => {
    const { onUseGrade, onClose } = renderIt()
    await userEvent.click(screen.getByRole('button', { name: 'Usar nota 3' }))
    expect(onUseGrade).toHaveBeenCalledWith(3)
    expect(onClose).toHaveBeenCalled()
  })
  it('Esc closes', () => {
    const { onClose } = renderIt()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})
