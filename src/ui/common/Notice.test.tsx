import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Notice from './Notice'

describe('Notice', () => {
  it('warning: amber box with a warning icon, announced politely', () => {
    render(<Notice tone="warning">Arq A: Precisamos não atendidas: Coletar FUEL</Notice>)
    const box = screen.getByRole('status')
    expect(box).toHaveAttribute('data-tone', 'warning')
    expect(box.className).toContain('bg-amber-50')
    expect(box.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(box).toHaveTextContent('Precisamos não atendidas')
  })
  it('error: red box, announced as an alert', () => {
    render(<Notice tone="error">Falha ao salvar</Notice>)
    expect(screen.getByRole('alert')).toHaveAttribute('data-tone', 'error')
  })
})
