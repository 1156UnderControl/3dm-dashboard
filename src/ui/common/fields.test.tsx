import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SelectField, TextArea, TextField } from './fields'
import { fieldClass } from './fieldClass'

describe('fields', () => {
  it('TextField with label wires the label', () => {
    render(<TextField label="E-mail" />)
    expect(screen.getByLabelText('E-mail').tagName).toBe('INPUT')
  })
  it('invalid field links its message', () => {
    render(<TextField label="E-mail" error="E-mail inválido" />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('E-mail inválido')
    const input = screen.getByLabelText('E-mail')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
  })
  it('TextArea grows with its content', () => {
    render(<TextArea aria-label="Texto" rows={1} />)
    const ta = screen.getByLabelText('Texto') as HTMLTextAreaElement
    Object.defineProperty(ta, 'scrollHeight', { value: 240, configurable: true })
    fireEvent.input(ta, { target: { value: Array.from({ length: 10 }, (_, i) => `linha ${i}`).join('\n') } })
    expect(ta.style.height).toBe('240px')
  })
  it('fieldClass sizes', () => {
    expect(fieldClass({ size: 'sm' })).toContain('min-h-7')
    expect(fieldClass()).toContain('min-h-9')
    expect(fieldClass({ invalid: true })).toContain('border-danger')
    // A given width wins over the default full width (grade inputs, CoG bounds…).
    expect(fieldClass()).toContain('w-full')
    expect(fieldClass({ extra: 'w-16' }).split(' ')).not.toContain('w-full')
    expect(fieldClass({ extra: 'min-w-0 flex-1' }).split(' ')).toContain('w-full')
  })
  it('SelectField renders options and a label', () => {
    render(<SelectField label="Papel"><option value="m">Membro</option><option value="a">Admin</option></SelectField>)
    expect(screen.getByLabelText('Papel')).toHaveValue('m')
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })
})
