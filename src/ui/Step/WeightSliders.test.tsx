import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Item } from '../../threedm/types'
import WeightSliders from './WeightSliders'

const at = (id: string, atributo: string, peso: number): Item => ({
  id, stepId: '4.2', kind: 'attribute', data: { atributo, peso }, origin: 'human', state: 'active', order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const items = [at('s', 'Simplicity', 0.2), at('c', 'Cost', 0.3)]

describe('WeightSliders', () => {
  it('shows each weight, its share and the sum', () => {
    render(<WeightSliders attributes={items} readOnly={false} onSave={vi.fn()} />)
    expect(screen.getByRole('slider', { name: 'Peso de Simplicity' })).toHaveValue('0.2')
    expect(screen.getByText('40% da nota')).toBeInTheDocument()
    expect(screen.getByText('Soma dos pesos: 0,5')).toBeInTheDocument()
  })
  it('saves when the slider is released, not while dragging', () => {
    const onSave = vi.fn()
    render(<WeightSliders attributes={items} readOnly={false} onSave={onSave} />)
    const slider = screen.getByRole('slider', { name: 'Peso de Cost' })
    fireEvent.change(slider, { target: { value: '0.35' } })
    fireEvent.change(slider, { target: { value: '0.4' } })
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Soma dos pesos: 0,6')).toBeInTheDocument()
    fireEvent.pointerUp(slider)
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith(items[1], 0.4)
  })
  it('Ajustar para somar 1 rescales every weight', async () => {
    const onSave = vi.fn()
    render(<WeightSliders attributes={items} readOnly={false} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar para somar 1' }))
    expect(onSave).toHaveBeenCalledWith(items[0], 0.4)
    expect(onSave).toHaveBeenCalledWith(items[1], 0.6)
  })
  it('no adjust button when the sum is already 1', () => {
    render(<WeightSliders attributes={[at('s', 'Simplicity', 0.4), at('c', 'Cost', 0.6)]} readOnly={false} onSave={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Ajustar para somar 1' })).toBeNull()
  })
  it('read-only disables the sliders', () => {
    render(<WeightSliders attributes={items} readOnly onSave={vi.fn()} />)
    expect(screen.getByRole('slider', { name: 'Peso de Cost' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Ajustar para somar 1' })).toBeNull()
  })

  it('Usar o padrão restores the default weights', async () => {
    const onSave = vi.fn()
    render(<WeightSliders attributes={[at('s', 'Simplicity', 0.5), at('c', 'Cost', 0.15), at('x', 'Outro', 0.1)]} readOnly={false} onSave={onSave}
      defaults={[['Simplicity', 0.2], ['Cost', 0.15]]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Usar o padrão' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 's' }), 0.2)
  })
  it('no Usar o padrão button when the weights are already the default', () => {
    render(<WeightSliders attributes={[at('s', 'Simplicity', 0.2)]} readOnly={false} onSave={vi.fn()} defaults={[['Simplicity', 0.2]]} />)
    expect(screen.queryByRole('button', { name: 'Usar o padrão' })).toBeNull()
  })
  it('a sum other than 1 is not shown as an error', () => {
    render(<WeightSliders attributes={items} readOnly={false} onSave={vi.fn()} />)
    expect(screen.getByText('Soma dos pesos: 0,5')).not.toHaveClass('text-amber-700')
  })
})
