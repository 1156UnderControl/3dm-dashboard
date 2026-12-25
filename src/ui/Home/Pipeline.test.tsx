import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { STAGES, STEPS } from '../../threedm/template'
import type { StepState } from '../../threedm/types'
import { Pipeline } from './Pipeline'

const stepStates: StepState[] = [
  { stepId: '1.1', status: 'em_andamento', conclusion: '', deadline: '2026-10-01', groupId: 'g1' },
  { stepId: '1.2', status: 'concluido', conclusion: 'ok', deadline: '2026-10-01' },
  { stepId: '2', status: 'em_revisao', conclusion: '', deadline: '2026-12-01' },
]

const renderPipeline = (extra: Partial<React.ComponentProps<typeof Pipeline>> = {}) => render(
  <MemoryRouter>
    <Pipeline
      sid="s1" stages={STAGES} steps={STEPS} stepStates={stepStates}
      groups={[{ id: 'g1', name: 'Mecânica', memberEmails: [] }]}
      aiPendingByStep={{ '1.2': 3 }}
      presence={{ u1: { name: 'Ana Souza', stepId: '1.1', at: 1 }, u2: { name: 'Beto', at: 2 } }}
      today="2026-11-03" {...extra}
    />
  </MemoryRouter>,
)

describe('Pipeline', () => {
  it('while loading shows a skeleton, not default statuses', () => {
    renderPipeline({ loading: true })
    expect(screen.queryAllByTestId('step-row')).toHaveLength(0)
    expect(screen.queryByText('Não iniciado')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
  })

  it('one block per stage with 7/1/1/2/3 step rows', () => {
    renderPipeline()
    const groups = screen.getAllByTestId('stage-group')
    expect(groups).toHaveLength(5)
    expect(groups.map((g) => within(g).getAllByTestId('step-row').length)).toEqual([7, 1, 1, 2, 3])
  })

  it('summary tiles: done, next delivery, AI items', () => {
    renderPipeline()
    expect(screen.getByTestId('tile-done')).toHaveTextContent('1 de 14')
    expect(screen.getByTestId('tile-next')).toHaveTextContent('01/12 · 2')
    expect(screen.getByTestId('tile-ai')).toHaveTextContent('3')
  })

  it('each stage shows its progress', () => {
    renderPipeline()
    const stage1 = screen.getAllByTestId('stage-group')[0]
    expect(within(stage1).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '14')
    expect(stage1).toHaveTextContent('1 de 7')
  })

  it('rows: status, group, deadline, people here and AI badge', () => {
    renderPipeline()
    const row = (id: string) => screen.getAllByTestId('step-row').find((r) => r.getAttribute('data-step') === id)!
    expect(row('1.1')).toHaveTextContent('Mecânica')
    expect(row('1.1')).toHaveTextContent('AS')
    expect(row('1.2')).toHaveTextContent('Concluído')
    expect(row('1.2')).toHaveTextContent('3 da IA')
    expect(row('1.3')).toHaveTextContent('sem prazo')
    expect(row('1.1')).toHaveAttribute('href', '/s/s1/step/1.1')
    expect(screen.getByText('2 online')).toBeInTheDocument()
  })

  it('marks overdue non-closed steps only', () => {
    renderPipeline()
    const row = (id: string) => screen.getAllByTestId('step-row').find((r) => r.getAttribute('data-step') === id)!
    expect(row('1.1')).toHaveAttribute('data-overdue')
    expect(row('1.1')).toHaveTextContent('01/10 · atrasada')
    expect(row('1.2')).not.toHaveAttribute('data-overdue')
    expect(row('2')).not.toHaveAttribute('data-overdue')
  })

  it('a stage block can be collapsed', async () => {
    renderPipeline()
    const stage1 = screen.getAllByTestId('stage-group')[0]
    const toggle = within(stage1).getByRole('button', { name: /Análise do jogo/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(stage1).queryAllByTestId('step-row')).toHaveLength(0)
  })
})
