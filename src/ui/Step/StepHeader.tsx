import { useState } from 'react'
import { db } from '../../firebase'
import { closeStep, reopenStep, updateStep } from '../../data/steps'
import type { StepDef } from '../../threedm/template'
import type { Group, Item, StepState, StepStatus } from '../../threedm/types'
import type { SeasonExtraction } from '../../ai/seasonSchema'
import { buildStepPrompt } from '../../ai/stepPrompt'
import { loadStepItems } from '../../data/items'
import Button from '../common/Button'
import { DateField, SelectField, TextArea, TextField } from '../common/fields'

const STATUS_LABEL: Record<StepStatus, string> = {
  nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', em_revisao: 'Em revisão', concluido: 'Concluído',
}
const STATUS_DOT: Record<StepStatus, string> = {
  nao_iniciado: 'bg-[#c7c7cc]', em_andamento: 'bg-brand', em_revisao: 'bg-[#ff9500]', concluido: 'bg-[#34c759]',
}
const chip = 'inline-flex items-center gap-1.5 text-xs text-label-2'

/**
 * Top of a step: a toolbar with group, deadline and status as compact fields, Copiar prompt and Apresentar;
 * then the large title, the description and the "O que deve conter" card.
 */
export default function StepHeader({ sid, stepDef, state, groups, by, readOnly, items, model, onPresent }: {
  sid: string; stepDef: StepDef; state?: StepState; groups: Group[]; by: string; readOnly: boolean
  isAdmin?: boolean
  /** The step's items and the season model, for "Copiar prompt". */
  items: Item[]; model?: SeasonExtraction
  onPresent: () => void
}) {
  const [deadlineDraft, setDeadlineDraft] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [manualPrompt, setManualPrompt] = useState<string | null>(null)
  const status = state?.status ?? 'nao_iniciado'
  const closed = status === 'concluido'
  const patch = (p: Partial<StepState>) => void updateStep(db, sid, by, stepDef.id, p)
  const copyPrompt = async () => {
    // Scoring and RPs (1.1) and key rules and answers (1.2) make the prompt specific to this game.
    const context = await loadStepItems(db, sid, ['1.1', '1.2']).catch(() => [])
    const text = buildStepPrompt(stepDef, items, model, context)
    try {
      await navigator.clipboard.writeText(text)
      setManualPrompt(null); setCopied(true)
      setTimeout(() => setCopied(false), 3000)
    } catch {
      setManualPrompt(text) // no clipboard (insecure context or denied): let people copy it by hand
    }
  }

  return (
    <header className="mb-6 space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className={chip}>Grupo
          <SelectField aria-label="Grupo" disabled={readOnly} value={state?.groupId ?? ''} size="sm" className="w-auto min-w-28"
            onChange={(e) => patch({ groupId: e.target.value })}>
            <option value="">—</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </SelectField>
        </label>
        <label className={chip}>Prazo
          <DateField aria-label="Prazo" disabled={readOnly} value={deadlineDraft ?? state?.deadline ?? ''} size="sm" className="w-auto"
            onChange={(e) => setDeadlineDraft(e.target.value)}
            onBlur={() => {
              if (deadlineDraft !== null && deadlineDraft !== (state?.deadline ?? '')) patch({ deadline: deadlineDraft })
              setDeadlineDraft(null)
            }} />
        </label>
        <label className={chip}>
          <span aria-hidden className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
          <SelectField aria-label="Status" disabled={readOnly || closed} value={status} size="sm" className="w-auto min-w-32"
            onChange={(e) => patch({ status: e.target.value as StepStatus })}>
            {(Object.keys(STATUS_LABEL) as StepStatus[])
              .filter((s) => s !== 'concluido' || closed)
              .map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </SelectField>
        </label>
        <span className="ml-auto flex items-center gap-2">
          {copied && <span role="status" className="text-xs text-label-2">Prompt copiado</span>}
          <Button size="sm" onClick={() => void copyPrompt()}>Copiar prompt</Button>
          <Button size="sm" variant="primary" onClick={onPresent}>Apresentar</Button>
        </span>
      </div>
      {manualPrompt !== null && (
        <TextArea label="Não foi possível copiar automaticamente. Selecione e copie:" aria-label="Prompt para copiar" readOnly
          value={manualPrompt} rows={6} size="sm" className="font-mono" onFocus={(e) => e.currentTarget.select()} autoFocus />
      )}
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">
          <span className="text-label-2">{stepDef.id}</span> {stepDef.title}
        </h1>
        <p className="mt-1 text-label-2">{stepDef.description}</p>
      </div>
      {stepDef.guidance && (
        <div className="rounded-card border-l-4 border-brand bg-white p-4 shadow-card">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand">O que deve conter</div>
          <p className="text-sm text-label">{stepDef.guidance}</p>
        </div>
      )}
    </header>
  )
}

/** End of a step: the conclusion, and for admins the close / reopen action (with its reason). */
export function StepConclusion({ sid, stepDef, state, by, readOnly, isAdmin = false }: {
  sid: string; stepDef: StepDef; state?: StepState; by: string; readOnly: boolean
  /** Closing/reopening a stage is admin-only (spec §3); members only see the status. */
  isAdmin?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const conclusion = draft ?? state?.conclusion ?? ''
  const [reopening, setReopening] = useState(false)
  const [reason, setReason] = useState('')
  const closed = (state?.status ?? 'nao_iniciado') === 'concluido'
  const patch = (p: Partial<StepState>) => void updateStep(db, sid, by, stepDef.id, p)
  return (
    <section className="mb-6 space-y-3 rounded-card bg-white p-4 shadow-card">
      <TextArea label="Conclusão" disabled={readOnly} value={conclusion} rows={3}
        placeholder="O que a equipe concluiu nesta etapa"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== null && draft !== (state?.conclusion ?? '')) patch({ conclusion: draft }); setDraft(null) }} />
      {!readOnly && isAdmin && (
        <div className="flex flex-wrap items-center gap-2">
          {!closed && (
            <Button variant="primary" onClick={() => void closeStep(db, sid, by, stepDef.id, conclusion)}>Concluir etapa</Button>
          )}
          {closed && !reopening && <Button onClick={() => setReopening(true)}>Reabrir</Button>}
          {closed && reopening && (
            <form className="flex flex-1 flex-wrap items-center gap-2" onSubmit={(e) => {
              e.preventDefault()
              if (!reason.trim()) return
              void reopenStep(db, sid, by, stepDef.id, reason.trim()); setReopening(false); setReason('')
            }}>
              <div className="min-w-48 flex-1">
                <TextField aria-label="Motivo da reabertura" placeholder="Motivo da reabertura" required value={reason}
                  onChange={(e) => setReason(e.target.value)} />
              </div>
              <Button type="submit" variant="primary">Confirmar reabertura</Button>
              <Button variant="plain" onClick={() => setReopening(false)}>Cancelar</Button>
            </form>
          )}
        </div>
      )}
    </section>
  )
}
