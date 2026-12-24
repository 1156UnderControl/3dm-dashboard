import { useRef, useState } from 'react'
import { db } from '../../firebase'
import { createItem, updateItem } from '../../data/items'
import { useItems } from '../../data/hooks'
import { closeCall, scoreMatrix } from '../../threedm/matrix'
import { DEFAULT_ATTRIBUTES, rubricFor } from '../../threedm/rubric'
import type { Item } from '../../threedm/types'
import ItemTable, { type ItemTableProps } from './ItemTable'
import Button from '../common/Button'

const pct = (n: number) => `${Math.round(n * 100)}%`
type Props = Omit<ItemTableProps, 'kindDef'>

function ScoreInput({ label, value, disabled, onSave }: { label: string; value: number | undefined; disabled: boolean; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input type="number" min={1} max={5} step="0.1" aria-label={label} disabled={disabled} className="w-16 rounded border px-1 py-0.5 text-sm"
      value={draft ?? (value === undefined ? '' : String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft === null) return
        const n = Number(draft)
        const was = draft
        setDraft(null)
        if (was.trim() === '' || Number.isNaN(n)) return
        const v = Math.min(5, Math.max(1, n))
        if (v !== value) onSave(v)
      }} />
  )
}

export default function DecisionMatrix(props: Props) {
  const { sid, stepDef, items, readOnly, by } = props
  const { data: prioItems } = useItems(sid, '2')
  const { data: archItems } = useItems(sid, '4.1')
  const [chosen, setChosen] = useState<string | null>(null)
  const [just, setJust] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [rubricOpen, setRubricOpen] = useState<string | null>(null)
  const busyRef = useRef(false)
  const pending = useRef<Map<string, { id: string; p: Promise<string>; data: Record<string, unknown> }>>(new Map())

  const active = (xs: Item[], kind: string) => xs.filter((i) => i.kind === kind && i.state !== 'rejected')
  const priorities = active(prioItems, 'priority').filter((p) => p.data.bucket === 'Precisamos' || p.data.bucket === 'Queremos')
  const archetypes = active(archItems, 'archetype')
  const attrItems = active(items, 'attribute')
  const attributes = attrItems.filter((a) => String(a.data.atributo ?? '').trim()).map((a) => ({ atributo: String(a.data.atributo), peso: Number(a.data.peso) || 0 }))
  const coverageItems = active(items, 'coverage')
  const scoreItems = active(items, 'score')
  const choice = [...active(items, 'choice')].sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const pname = (id: string) => String(priorities.find((p) => p.id === id)?.data.item ?? id)
  const aname = (a: Item) => String(a.data.nome ?? '') || a.id

  const result = scoreMatrix({
    archetypes: archetypes.map((a) => a.id),
    priorities: priorities.map((p) => ({ id: p.id, bucket: p.data.bucket as 'Precisamos' | 'Queremos' })),
    coverage: coverageItems.map((c) => ({ archetypeId: String(c.data.archetypeId), priorityId: String(c.data.priorityId), atende: c.data.atende === true })),
    attributes,
    scores: scoreItems.map((s) => ({ archetypeId: String(s.data.archetypeId), attribute: String(s.data.attribute), nota: Number(s.data.nota) || 0 })),
  })

  /** Update the existing item, or create it once (concurrent calls for the same key wait for the first create). */
  const upsert = async (key: string, existing: Item | undefined, kind: string, data: Record<string, unknown>) => {
    if (existing) { await updateItem(db, sid, by, existing, data); return }
    const inflight = pending.current.get(key)
    if (inflight) {
      const id = await inflight.p
      const synth = { id, stepId: stepDef.id, kind, data: inflight.data, origin: 'human', state: 'active', order: 0,
        createdBy: by, updatedBy: by, updatedAt: 0 } as Item
      inflight.data = { ...inflight.data, ...data }
      await updateItem(db, sid, by, synth, data)
      return
    }
    const entry = { id: '', data, p: createItem(db, sid, by, { stepId: stepDef.id, kind, data }) }
    pending.current.set(key, entry)
    try { await entry.p } catch (e) { pending.current.delete(key); throw e }
  }
  const toggle = (archetypeId: string, priorityId: string, atende: boolean) => {
    const ex = coverageItems.find((c) => c.data.archetypeId === archetypeId && c.data.priorityId === priorityId)
    void upsert(`cov:${archetypeId}:${priorityId}`, ex, 'coverage', ex ? { atende } : { archetypeId, priorityId, atende })
  }
  const setScore = (archetypeId: string, attribute: string, nota: number) => {
    const ex = scoreItems.find((c) => c.data.archetypeId === archetypeId && c.data.attribute === attribute)
    void upsert(`score:${archetypeId}:${attribute}`, ex, 'score', ex ? { nota } : { archetypeId, attribute, nota })
  }
  const choiceArch = chosen ?? String(choice?.data.archetypeId ?? '')
  const choiceJust = just ?? String(choice?.data.justificativa ?? '')
  const escolher = async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      await upsert('choice', choice, 'choice', { archetypeId: choiceArch, justificativa: choiceJust.trim() })
      setChosen(null); setJust(null)
    } finally { busyRef.current = false; setBusy(false) }
  }
  const seedDefaults = async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      for (const [atributo, peso] of DEFAULT_ATTRIBUTES) await createItem(db, sid, by, { stepId: stepDef.id, kind: 'attribute', data: { atributo, peso } })
    } finally { busyRef.current = false; setBusy(false) }
  }

  const th = 'px-2 py-1 text-left text-xs font-medium'
  const close = closeCall(result, archetypes.map((a) => a.id))
  const archName = (id: string) => aname(archetypes.find((a) => a.id === id)!)
  const gradeOf = (archetypeId: string, attribute: string) =>
    scoreItems.find((s) => s.data.archetypeId === archetypeId && s.data.attribute === attribute)?.data.nota as number | undefined
  return (
    <div>
      <section className="mb-6">
        <h3 className="mb-2 font-semibold">Cobertura das prioridades</h3>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr><th className={th}>Prioridade</th>{archetypes.map((a) => <th key={a.id} className={th}>{aname(a)}</th>)}</tr></thead>
            <tbody className="divide-y">
              {priorities.map((p) => (
                <tr key={p.id}>
                  <td className="px-2 py-1">{pname(p.id)} <span className="text-xs text-slate-500">({String(p.data.bucket)})</span></td>
                  {archetypes.map((a) => (
                    <td key={a.id} className="px-2 py-1">
                      <input type="checkbox" aria-label={`${pname(p.id)} / ${aname(a)}`} disabled={readOnly}
                        checked={coverageItems.some((c) => c.data.archetypeId === a.id && c.data.priorityId === p.id && c.data.atende === true)}
                        onChange={(e) => toggle(a.id, p.id, e.target.checked)} />
                    </td>
                  ))}
                </tr>
              ))}
              {(priorities.length === 0 || archetypes.length === 0) && (
                <tr><td className="px-2 py-3 text-slate-500" colSpan={archetypes.length + 1}>Defina prioridades (etapa 2) e arquétipos (etapa 4.1) para preencher a matriz.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ItemTable {...props} kindDef={stepDef.kinds.find((k) => k.kind === 'attribute')!} />
      {!readOnly && attrItems.length === 0 && (
        <Button className="mb-4" busy={busy} onClick={() => void seedDefaults()}>Usar atributos padrão</Button>
      )}

      <section className="mb-6">
        <h3 className="mb-2 font-semibold">Notas (0 a 5)</h3>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr><th className={th}>Atributo (peso)</th>{archetypes.map((a) => <th key={a.id} className={th}>{aname(a)}</th>)}</tr></thead>
            <tbody className="divide-y">
              {attributes.map((at) => {
                const rubric = rubricFor(at.atributo)
                const open = rubricOpen === at.atributo
                return [
                  <tr key={at.atributo}>
                    <td className="px-2 py-1 align-top">
                      {at.atributo} ({at.peso})
                      {rubric && (
                        <Button size="sm" variant="plain" className="ml-1 text-blue-700" aria-expanded={open}
                          onClick={() => setRubricOpen(open ? null : at.atributo)}>Gabarito</Button>
                      )}
                    </td>
                    {archetypes.map((a) => {
                      const nota = gradeOf(a.id, at.atributo)
                      return (
                        <td key={a.id} className="px-2 py-1 align-top">
                          <ScoreInput label={`${at.atributo} / ${aname(a)}`} disabled={readOnly} value={nota}
                            onSave={(n) => setScore(a.id, at.atributo, n)} />
                          {rubric && nota !== undefined && nota >= 1 && (
                            <div className="mt-0.5 max-w-48 text-xs text-slate-600">{Math.round(nota)}: {rubric.niveis[Math.round(nota) - 1]}</div>
                          )}
                        </td>
                      )
                    })}
                  </tr>,
                  open && rubric && (
                    <tr key={`${at.atributo}-rubric`} className="bg-blue-50">
                      <td colSpan={archetypes.length + 1} className="px-3 py-2 text-sm">
                        <p className="mb-1 text-slate-700">{rubric.explicacao}</p>
                        <ol className="grid gap-1 sm:grid-cols-5">
                          {rubric.niveis.map((n, i) => <li key={i} className="rounded bg-white px-2 py-1">{i + 1}: {n}</li>)}
                        </ol>
                      </td>
                    </tr>
                  ),
                ]
              })}
            </tbody>
            <tfoot className="bg-slate-50 text-sm">
              <tr><th className={th}>Cobertura das prioridades</th>{archetypes.map((a) => <td key={a.id} data-testid={`coverage-${a.id}`} className="px-2 py-1">{pct(result[a.id]?.coveragePct ?? 0)}</td>)}</tr>
              <tr><th className={th}>Nota final</th>{archetypes.map((a) => <td key={a.id} data-testid={`final-${a.id}`} className="px-2 py-1 font-semibold">{(result[a.id]?.finalPct ?? 0)}%</td>)}</tr>
            </tfoot>
          </table>
        </div>
        {archetypes.map((a) => {
          const missing = result[a.id]?.missingNeeds ?? []
          return missing.length > 0 ? (
            <p key={a.id} role="alert" className="mt-2 text-sm text-red-600">
              {aname(a)}: Precisamos não atendidas: {missing.map(pname).join(', ')}
            </p>
          ) : null
        })}
        {close && (
          <p role="status" className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">
            {`${archName(close.top)} tem a maior nota (${result[close.top].finalPct}%), mas ${archName(close.rival)} cobre mais prioridades (${pct(result[close.rival].coveragePct)} contra ${pct(result[close.top].coveragePct)}) e está só ${result[close.top].finalPct - result[close.rival].finalPct} pontos atrás.`}
          </p>
        )}
      </section>

      <section className="mb-6">
        <h3 className="mb-2 font-semibold">Escolha</h3>
        <div className="flex flex-col gap-2">
          <select aria-label="Arquétipo escolhido" disabled={readOnly} value={choiceArch} className="rounded border px-2 py-1 text-sm"
            onChange={(e) => setChosen(e.target.value)}>
            <option value="">—</option>
            {archetypes.map((a) => <option key={a.id} value={a.id}>{aname(a)}</option>)}
          </select>
          <textarea aria-label="Justificativa" disabled={readOnly} rows={3} value={choiceJust} className="rounded border px-2 py-1 text-sm"
            onChange={(e) => setJust(e.target.value)} />
          {!readOnly && (
            <Button variant="primary" className="self-start" busy={busy}
              disabled={!choiceArch || !choiceJust.trim()} onClick={() => void escolher()}>Escolher</Button>
          )}
        </div>
      </section>
    </div>
  )
}
