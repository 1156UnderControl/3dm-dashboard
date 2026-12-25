import { useState } from 'react'
import { Link } from 'react-router'
import type { PresenceMap } from '../../data/presence'
import type { StepDef } from '../../threedm/template'
import type { Group, StepState, StepStatus } from '../../threedm/types'
import { PipelineSkeleton } from '../common/Loading'

const STATUS: Record<StepStatus, { label: string; dot: string }> = {
  nao_iniciado: { label: 'Não iniciado', dot: 'bg-[#c7c7cc]' },
  em_andamento: { label: 'Em andamento', dot: 'bg-brand' },
  em_revisao: { label: 'Em revisão', dot: 'bg-[#ff9500]' },
  concluido: { label: 'Concluído', dot: 'bg-[#34c759]' },
}

export interface PipelineProps {
  sid: string
  stages: { stage: number; title: string }[]
  steps: StepDef[]
  stepStates: StepState[]
  groups: Group[]
  aiPendingByStep: Record<string, number>
  presence: PresenceMap
  /** YYYY-MM-DD */
  today: string
  /** Step states not loaded yet: show placeholders instead of every step as "Não iniciado". */
  loading?: boolean
}

const fmtDate = (d: string) => d.split('-').reverse().slice(0, 2).join('/')
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?'

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}
      className="h-2 w-full overflow-hidden rounded-full bg-[#e5e5ea]">
      <div className="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${value}%` }} />
    </div>
  )
}

const tile = 'rounded-card bg-white p-4 shadow-card'

/**
 * Season overview: summary tiles, then one block per stage (progress in the header, collapsible) with a row per step:
 * status, title, group, deadline (overdue in red), people on it now and AI items waiting for review.
 */
export function Pipeline({ sid, stages, steps, stepStates, groups, aiPendingByStep, presence, today, loading = false }: PipelineProps) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  const states = new Map(stepStates.map((s) => [s.stepId, s]))
  const groupNames = new Map(groups.map((g) => [g.id, g.name]))
  const people = Object.values(presence)
  const statusOf = (id: string): StepStatus => states.get(id)?.status ?? 'nao_iniciado'
  const done = steps.filter((s) => statusOf(s.id) === 'concluido').length
  const next = steps
    .map((s) => ({ id: s.id, deadline: states.get(s.id)?.deadline }))
    .filter((s): s is { id: string; deadline: string } => !!s.deadline && s.deadline >= today && statusOf(s.id) !== 'concluido')
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0]
  const aiTotal = Object.values(aiPendingByStep).reduce((a, n) => a + n, 0)
  const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0)
  const toggle = (stage: number) => setCollapsed((c) => { const n = new Set(c); if (n.has(stage)) n.delete(stage); else n.add(stage); return n })

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">Pipeline</h1>
        <span className="text-sm text-label-2"><span aria-hidden className="mr-1 text-[#34c759]">●</span>{people.length} online</span>
      </div>
      {loading ? <PipelineSkeleton /> : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <div data-testid="tile-done" className={tile}>
              <div className="text-xs text-label-2">Etapas concluídas</div>
              <div className="mb-2 text-[22px] font-semibold tabular-nums tracking-tight">{done} de {steps.length}</div>
              <Bar value={pct(done, steps.length)} label="Etapas concluídas" />
            </div>
            <div data-testid="tile-next" className={tile}>
              <div className="text-xs text-label-2">Próxima entrega</div>
              <div className="text-[22px] font-semibold tabular-nums tracking-tight">{next ? `${fmtDate(next.deadline)} · ${next.id}` : '—'}</div>
            </div>
            <div data-testid="tile-ai" className={tile}>
              <div className="text-xs text-label-2">Itens da IA para revisar</div>
              <div className="text-[22px] font-semibold tabular-nums tracking-tight">{aiTotal}</div>
            </div>
          </div>
          <div className="space-y-4">
            {stages.map((stage) => {
              const mine = steps.filter((s) => s.stage === stage.stage)
              const doneHere = mine.filter((s) => statusOf(s.id) === 'concluido').length
              const open = !collapsed.has(stage.stage)
              return (
                <section key={stage.stage} data-testid="stage-group" className="overflow-hidden rounded-card bg-white shadow-card">
                  <div className="grid grid-cols-[1fr_minmax(8rem,14rem)] items-center gap-4 border-b border-black/5 bg-[#fbfbfd] px-4 py-3">
                    <button type="button" aria-expanded={open} onClick={() => toggle(stage.stage)}
                      className="flex items-center gap-2 text-left text-[15px] font-semibold">
                      <span aria-hidden className={`text-label-2 transition-transform ${open ? '' : '-rotate-90'}`}>⌄</span>
                      {stage.stage} · {stage.title}
                    </button>
                    <div className="flex items-center gap-3">
                      <Bar value={pct(doneHere, mine.length)} label={`Progresso de ${stage.title}`} />
                      <span className="w-14 shrink-0 text-right text-xs tabular-nums text-label-2">{doneHere} de {mine.length}</span>
                    </div>
                  </div>
                  {open && (
                    <ul>
                      {mine.map((step) => {
                        const st = states.get(step.id)
                        const status = statusOf(step.id)
                        const overdue = !!st?.deadline && st.deadline < today && status !== 'concluido'
                        const group = st?.groupId ? groupNames.get(st.groupId) : undefined
                        const pending = aiPendingByStep[step.id] ?? 0
                        const here = people.filter((p) => p.stepId === step.id)
                        return (
                          <li key={step.id} className="border-t border-black/5 first:border-t-0">
                            <Link to={`/s/${sid}/step/${step.id}`} data-testid="step-row" data-step={step.id} {...(overdue ? { 'data-overdue': '' } : {})}
                              className="grid grid-cols-[0.75rem_1fr_auto] items-center gap-3 px-4 py-2.5 text-sm hover:bg-fill sm:grid-cols-[0.75rem_1fr_8rem_9rem_4.5rem_5rem]">
                              <span aria-hidden className={`h-2 w-2 rounded-full ${STATUS[status].dot}`} />
                              <span className="min-w-0 truncate">{step.id} {step.title}<span className="sr-only"> ({STATUS[status].label})</span></span>
                              <span className="hidden truncate text-xs text-label-2 sm:block">{group ?? '—'}</span>
                              <span className={`text-xs tabular-nums ${overdue ? 'font-semibold text-danger' : 'text-label-2'}`}>
                                {st?.deadline ? `${fmtDate(st.deadline)}${overdue ? ' · atrasada' : ''}` : 'sem prazo'}
                              </span>
                              <span className="hidden -space-x-1.5 sm:flex" aria-label={here.length ? `${here.length} nesta etapa` : undefined}>
                                {here.slice(0, 3).map((p, i) => (
                                  <span key={i} title={p.name} className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-emerald-700 text-[11px] font-semibold text-white">{initials(p.name)}</span>
                                ))}
                              </span>
                              <span className="hidden justify-self-end sm:block">
                                {pending > 0 && <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold text-violet-800">{pending} da IA</span>}
                              </span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
