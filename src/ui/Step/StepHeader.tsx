import { useState } from 'react'
import { db } from '../../firebase'
import { closeStep, reopenStep, updateStep } from '../../data/steps'
import type { StepDef } from '../../threedm/template'
import type { Group, Item, StepState, StepStatus } from '../../threedm/types'
import type { SeasonExtraction } from '../../ai/seasonSchema'
import { buildStepPrompt } from '../../ai/stepPrompt'
import Button from '../common/Button'
import { SelectField, TextArea } from '../common/fields'
import { fieldClass } from '../common/fieldClass'

const STATUS_LABEL: Record<StepStatus, string> = {
  nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', em_revisao: 'Em revisão', concluido: 'Concluído',
}

export default function StepHeader({ sid, stepDef, state, groups, by, readOnly, isAdmin = false, items, model, onPresent }: {
  sid: string; stepDef: StepDef; state?: StepState; groups: Group[]; by: string; readOnly: boolean
  /** Closing/reopening a stage is admin-only (spec §3); members only see the status. */
  isAdmin?: boolean
  /** The step's items and the season model, for "Copiar prompt". */
  items: Item[]; model?: SeasonExtraction
  onPresent: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [deadlineDraft, setDeadlineDraft] = useState<string | null>(null)
  const conclusion = draft ?? state?.conclusion ?? ''
  const [reopening, setReopening] = useState(false)
  const [reason, setReason] = useState('')
  const [copied, setCopied] = useState(false)
  const [manualPrompt, setManualPrompt] = useState<string | null>(null)
  const status = state?.status ?? 'nao_iniciado'
  const closed = status === 'concluido'
  const patch = (p: Partial<StepState>) => void updateStep(db, sid, by, stepDef.id, p)
  const copyPrompt = async () => {
    const text = buildStepPrompt(stepDef, items, model)
    try {
      await navigator.clipboard.writeText(text)
      setManualPrompt(null); setCopied(true)
      setTimeout(() => setCopied(false), 3000)
    } catch {
      setManualPrompt(text) // no clipboard (insecure context or denied): let people copy it by hand
    }
  }

  return (
    <header className="mb-4 rounded-md border bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-xl font-semibold">{stepDef.id} · {stepDef.title}</h2>
        <span className="flex flex-wrap items-center gap-2">
          {copied && <span role="status" className="text-sm text-slate-600">Prompt copiado</span>}
          <Button size="sm" onClick={() => void copyPrompt()}>Copiar prompt</Button>
          <Button size="sm" onClick={onPresent}>Apresentar</Button>
        </span>
      </div>
      <p className="text-sm text-slate-600">{stepDef.description}</p>
      {stepDef.guidance && (
        <div className="mt-2 rounded-md bg-blue-50 p-3 text-sm">
          <div className="mb-0.5 font-semibold text-blue-900">O que deve conter</div>
          <p className="text-slate-800">{stepDef.guidance}</p>
        </div>
      )}
      {manualPrompt !== null && (
        <label className="mt-2 block text-sm">Não foi possível copiar automaticamente. Selecione e copie:
          <TextArea aria-label="Prompt para copiar" readOnly value={manualPrompt} rows={6} size="sm" className="w-full font-mono"
            onFocus={(e) => e.currentTarget.select()} autoFocus />
        </label>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Grupo
          <SelectField disabled={readOnly} value={state?.groupId ?? ''} size="md" className="w-full"
            onChange={(e) => patch({ groupId: e.target.value })}>
            <option value="">—</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </SelectField>
        </label>
        <label className="text-sm">Prazo
          <input type="date" disabled={readOnly} value={deadlineDraft ?? state?.deadline ?? ''} className={fieldClass({ size: 'md', extra: 'w-full' })}
            onChange={(e) => setDeadlineDraft(e.target.value)}
            onBlur={() => {
              if (deadlineDraft !== null && deadlineDraft !== (state?.deadline ?? '')) patch({ deadline: deadlineDraft })
              setDeadlineDraft(null)
            }} />
        </label>
        <label className="text-sm">Status
          <SelectField disabled={readOnly || closed} value={status} size="md" className="w-full"
            onChange={(e) => patch({ status: e.target.value as StepStatus })}>
            {(Object.keys(STATUS_LABEL) as StepStatus[])
              .filter((s) => s !== 'concluido' || closed)
              .map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </SelectField>
        </label>
      </div>
      <label className="mt-3 block text-sm">Conclusão
        <TextArea disabled={readOnly} value={conclusion} rows={3} size="md" className="w-full"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { if (draft !== null && draft !== (state?.conclusion ?? '')) patch({ conclusion: draft }); setDraft(null) }} />
      </label>
      {!readOnly && isAdmin && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!closed && (
            <Button variant="primary" onClick={() => void closeStep(db, sid, by, stepDef.id, conclusion)}>
              Concluir etapa
            </Button>
          )}
          {closed && !reopening && (
            <Button onClick={() => setReopening(true)}>Reabrir</Button>
          )}
          {closed && reopening && (
            <form className="flex gap-2" onSubmit={(e) => {
              e.preventDefault()
              if (!reason.trim()) return
              void reopenStep(db, sid, by, stepDef.id, reason.trim()); setReopening(false); setReason('')
            }}>
              <input aria-label="Motivo da reabertura" placeholder="Motivo da reabertura" required value={reason}
                onChange={(e) => setReason(e.target.value)} className={fieldClass({ size: 'md' })} />
              <Button type="submit" variant="primary">Confirmar reabertura</Button>
              <Button variant="plain" onClick={() => setReopening(false)}>Cancelar</Button>
            </form>
          )}
        </div>
      )}
    </header>
  )
}
