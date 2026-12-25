import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AddButton from './AddButton'
import { addLabel } from './addLabel'

describe('addLabel', () => {
  it('lowercases a Portuguese label', () => expect(addLabel('Análise histórica')).toBe('Adicionar análise histórica'))
  it('keeps acronyms', () => expect(addLabel('Subsistema no CAD')).toBe('Adicionar subsistema no CAD'))
  it('keeps English game terms in title case', () => expect(addLabel('Ranking Point')).toBe('Adicionar Ranking Point'))
})

describe('AddButton', () => {
  it('is a tinted button with a plus icon and the full name', async () => {
    const onClick = vi.fn()
    render(<AddButton label="Regra" onClick={onClick} />)
    const btn = screen.getByRole('button', { name: 'Adicionar regra' })
    expect(btn.className).toContain('bg-brand/10')
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalled()
  })
})
