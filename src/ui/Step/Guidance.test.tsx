import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { getStep } from '../../threedm/template'
import Guidance from './Guidance'

describe('Guidance', () => {
  it('3 lists the bad and good examples as pairs, not inside the paragraph', () => {
    const step = getStep('3')
    render(<Guidance step={step} />)
    expect(screen.getByText(/perguntas para responder/)).not.toHaveTextContent('Ver se chuta longe')
    const rows = within(screen.getByRole('list', { name: 'Exemplos' })).getAllByRole('listitem')
    expect(rows.length).toBe(step.examples!.length)
    expect(rows[0]).toHaveTextContent('Ruim')
    expect(rows[0]).toHaveTextContent('Ver se chuta longe')
    expect(rows[0]).toHaveTextContent('Bom')
    expect(rows[0]).toHaveTextContent('Qual a compressão ideal (em mm)')
  })

  it('a step without examples has no list', () => {
    render(<Guidance step={getStep('1.2')} />)
    expect(screen.queryByRole('list')).toBeNull()
  })
})
