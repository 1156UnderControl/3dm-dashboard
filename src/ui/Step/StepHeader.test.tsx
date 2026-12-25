import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: { fake: true }, rtdb: {} }))
vi.mock('../../data/steps', () => ({ updateStep: vi.fn(), closeStep: vi.fn(), reopenStep: vi.fn() }))
const loadStepItems = vi.hoisted(() => vi.fn(async () => [{
  id: 'r1', stepId: '1.2', kind: 'rule', data: { regra: 'G403', porque: 'Não pode interagir no auto', penalidade: 'MAJOR FOUL' },
  origin: 'human', state: 'active', order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
}]))
vi.mock('../../data/items', () => ({ loadStepItems }))

import { reopenStep, updateStep } from '../../data/steps'
import { getStep } from '../../threedm/template'
import type { StepState } from '../../threedm/types'
import StepHeader, { StepConclusion } from './StepHeader'

const render1 = (state: Partial<StepState>, isAdmin = true, readOnly = false) => {
  const st = { stepId: '1.2', status: 'em_andamento' as const, conclusion: '', ...state }
  return render(<>
    <StepHeader sid="s1" stepDef={getStep('1.2')} state={st} groups={[]} by="me@x" readOnly={readOnly} isAdmin={isAdmin} items={[]} onPresent={() => {}} />
    <StepConclusion sid="s1" stepDef={getStep('1.2')} state={st} by="me@x" readOnly={readOnly} isAdmin={isAdmin} />
  </>)
}

beforeEach(() => vi.clearAllMocks())

describe('StepHeader', () => {
  it('status select has no Concluído option while open', () => {
    render1({})
    expect(screen.queryByRole('option', { name: 'Concluído' })).toBeNull()
  })

  it('status select is disabled when closed', () => {
    render1({ status: 'concluido' })
    expect(screen.getByLabelText('Status')).toBeDisabled()
  })

  it('Reabrir needs a non-empty motivo', async () => {
    render1({ status: 'concluido' })
    await userEvent.click(screen.getByRole('button', { name: 'Reabrir' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar reabertura' }))
    await userEvent.type(screen.getByLabelText('Motivo da reabertura'), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar reabertura' }))
    expect(reopenStep).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Motivo da reabertura'), 'erro')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar reabertura' }))
    expect(reopenStep).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', '1.2', 'erro')
  })

  it('member does not see Concluir etapa / Reabrir; admin does', () => {
    const { unmount } = render1({}, false)
    expect(screen.queryByRole('button', { name: 'Concluir etapa' })).toBeNull()
    unmount()
    const r2 = render1({ status: 'concluido' }, false)
    expect(screen.queryByRole('button', { name: 'Reabrir' })).toBeNull()
    expect(screen.getByLabelText('Status')).toHaveDisplayValue('Concluído')
    r2.unmount()
    render1({})
    expect(screen.getByRole('button', { name: 'Concluir etapa' })).toBeInTheDocument()
  })

  it('deadline saves on blur only when changed, not per change', async () => {
    render1({ deadline: '2026-12-01' })
    const input = screen.getByLabelText('Prazo')
    fireEvent.change(input, { target: { value: '2026-12-05' } })
    fireEvent.change(input, { target: { value: '2026-12-06' } })
    expect(updateStep).not.toHaveBeenCalled()
    fireEvent.blur(input)
    expect(updateStep).toHaveBeenCalledTimes(1)
    expect(updateStep).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', '1.2', { deadline: '2026-12-06' })
    fireEvent.focus(input); fireEvent.blur(input)
    expect(updateStep).toHaveBeenCalledTimes(1)
  })

  it('guidance is always visible', () => {
    render1({})
    expect(screen.getByText(getStep('1.2').guidance!)).toBeInTheDocument()
    expect(screen.getByText('O que deve conter')).toBeInTheDocument()
  })

  it('copies the prompt', async () => {
    const writeText = vi.fn(async (_text: string) => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render1({})
    await userEvent.click(screen.getByRole('button', { name: 'Copiar prompt' }))
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0][0]).toContain('Etapa 1.2')
    // The key rules of 1.2 (and the scoring of 1.1) are loaded for the prompt.
    expect(loadStepItems).toHaveBeenCalledWith({ fake: true }, 's1', ['1.1', '1.2'])
    expect(writeText.mock.calls[0][0]).toContain('G403 (MAJOR FOUL): Não pode interagir no auto')
    expect(await screen.findByText('Prompt copiado')).toBeInTheDocument()
  })

  it('falls back to showing the prompt when clipboard fails', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => { throw new Error('denied') }) }, configurable: true })
    render1({})
    await userEvent.click(screen.getByRole('button', { name: 'Copiar prompt' }))
    expect((await screen.findByRole('textbox', { name: 'Prompt para copiar' }) as HTMLTextAreaElement).value).toContain('Etapa 1.2')
  })

  it('Apresentar calls onPresent', async () => {
    const onPresent = vi.fn()
    render(<StepHeader sid="s1" stepDef={getStep('1.2')} groups={[]} by="me@x" readOnly={false} items={[]} onPresent={onPresent} />)
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar' }))
    expect(onPresent).toHaveBeenCalledTimes(1)
  })

  it('toolbar chips respect role and archive', () => {
    const { unmount } = render1({}, true, true)
    for (const name of ['Grupo', 'Prazo', 'Status']) expect(screen.getByLabelText(name)).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Concluir etapa' })).toBeNull()
    unmount()
    render1({}, false)
    expect(screen.getByLabelText('Grupo')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Concluir etapa' })).toBeNull()
  })

  it('title is large with the id, and the conclusion comes after the header', () => {
    render1({})
    expect(screen.getByRole('heading', { level: 1, name: '1.2 Decomposição do jogo' })).toBeInTheDocument()
    const order = [screen.getByLabelText('Status'), screen.getByLabelText('Conclusão')]
    expect(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
