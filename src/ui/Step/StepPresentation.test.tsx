import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { getStep } from '../../threedm/template'
import StepPresentation from './StepPresentation'

const step = getStep('1.2')
const renderIt = (onClose = vi.fn(), children: React.ReactNode = <p>conteúdo</p>) => {
  render(<StepPresentation stepDef={step} state={{ stepId: '1.2', status: 'em_andamento', conclusion: '', deadline: '2027-01-10' }}
    groupName="Estratégia" onClose={onClose}>{children}</StepPresentation>)
  return onClose
}

describe('StepPresentation', () => {
  it('renders the step title, group, deadline and guidance', () => {
    renderIt()
    const dialog = screen.getByRole('dialog', { name: 'Apresentação da etapa 1.2' })
    expect(dialog).toHaveTextContent('1.2 · Decomposição do jogo')
    expect(dialog).toHaveTextContent('Grupo Estratégia · Concluir até 10/01/2027')
    expect(dialog).toHaveTextContent(step.guidance!)
    expect(screen.getByText('conteúdo')).toBeInTheDocument()
  })
  it('Esc closes', () => {
    const onClose = renderIt()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('Esc cancels an edit before closing', () => {
    const onClose = renderIt(vi.fn(), <input aria-label="campo" />)
    fireEvent.keyDown(screen.getByLabelText('campo'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })
  it('Sair da apresentação closes', async () => {
    const onClose = renderIt()
    await userEvent.click(screen.getByRole('button', { name: 'Sair da apresentação' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
