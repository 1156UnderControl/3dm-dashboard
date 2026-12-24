import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { StepDef } from '../../threedm/template'
import type { StepState } from '../../threedm/types'
import Button from '../common/Button'

const fmtDate = (d: string) => d.split('-').reverse().join('/')

/**
 * Full-screen, read-first view of a step for team meetings. Cards inside still edit on click.
 * Esc leaves, except while a field editor (input/textarea/select) has focus: there it cancels the edit.
 */
export default function StepPresentation({ stepDef, state, groupName, children, onClose }: {
  stepDef: StepDef; state?: StepState; groupName?: string; children: ReactNode; onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    ref.current?.focus()
    return () => opener?.focus?.()
  }, [])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if ((e.target as HTMLElement).closest('input, textarea, select')) return
    e.preventDefault()
    onClose()
  }
  const meta = [groupName && `Grupo ${groupName}`, state?.deadline && `Concluir até ${fmtDate(state.deadline)}`].filter(Boolean).join(' · ')
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Apresentação da etapa ${stepDef.id}`} onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 overflow-y-auto bg-white text-lg outline-none">
      <div className="mx-auto max-w-6xl space-y-6 p-6 sm:p-10">
        <header className="space-y-2">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-3xl font-bold">{stepDef.id} · {stepDef.title}</h1>
            <Button onClick={onClose}>Sair da apresentação</Button>
          </div>
          {meta && <p className="text-slate-600">{meta}</p>}
          {stepDef.guidance && (
            <div className="rounded-lg bg-blue-50 p-4">
              <div className="mb-1 text-base font-semibold text-blue-900">O que deve conter</div>
              <p className="text-slate-800">{stepDef.guidance}</p>
            </div>
          )}
        </header>
        {children}
      </div>
    </div>
  )
}
