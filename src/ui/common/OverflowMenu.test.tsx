import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OverflowMenu from './OverflowMenu'

describe('OverflowMenu', () => {
  it('opens, runs an item and closes', async () => {
    const onDelete = vi.fn()
    render(<OverflowMenu items={[{ label: 'Histórico', onSelect: vi.fn() }, { label: 'Excluir', onSelect: onDelete, destructive: true }]} />)
    expect(screen.queryByRole('menu')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }))
    expect(onDelete).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })
  it('Esc closes and arrows move focus', async () => {
    render(<OverflowMenu items={[{ label: 'A', onSelect: vi.fn() }, { label: 'B', onSelect: vi.fn() }]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    const [a, b] = screen.getAllByRole('menuitem')
    expect(a).toHaveFocus()
    fireEvent.keyDown(a, { key: 'ArrowDown' })
    expect(b).toHaveFocus()
    fireEvent.keyDown(b, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
