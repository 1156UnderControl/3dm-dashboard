import { useRef, useState } from 'react'
import { db } from '../../firebase'
import { createItem, updateItem } from '../../data/items'
import { useItems } from '../../data/hooks'
import { closeCall, scoreMatrix } from '../../threedm/matrix'
import { DEFAULT_ATTRIBUTES, rubricFor } from '../../threedm/rubric'
import { cogGrade, knowledgeGrade } from '../../threedm/grades'
import type { Item } from '../../threedm/types'
import ItemTable, { type ItemTableProps } from './ItemTable'
import Button from '../common/Button'
import SimplicityCalculator from './SimplicityCalculator'
import Notice from '../common/Notice'
import WeightSliders from './WeightSliders'
import { SelectField, TextArea } from '../common/fields'
import { checkboxClass, fieldClass } from '../common/fieldClass'

const pct = (n: number) => `${Math.round(n * 100)}%`
type Props = Omit<ItemTableProps, 'kindDef'>

function ScoreInput({ label, value, disabled, onSave }: { label: string; value: number | undefined; disabled: boolean; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input type="number" min={1} max={5} step="0.1" aria-label={label} disabled={disabled} className={fieldClass({ size: 'sm', extra: 'w-16 tabular-nums' })}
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

/** Small number field for the inline calculators: keeps a draft, saves on blur when it changed. */
function NumInput({ label, value, disabled, onSave }: { label: string; value: number | undefined; disabled: boolean; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input type="number" aria-label={label} disabled={disabled} className={fieldClass({ size: 'sm', extra: 'w-16 tabular-nums' })}
      value={draft ?? (value === undefined ? '' : String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft === null) return
        const n = Number(draft)
        const was = draft
        setDraft(null)
        if (was.trim() === '' || Number.isNaN(n) || n === value) return
        onSave(n)
      }} />
  )
}

const isAttr = (name: string, target: string) => name.trim().toLowerCase() === target.toLowerCase()

export default function DecisionMatrix(props: Props) {
  const { sid, stepDef, items, readOnly, by } = props
  const { data: prioItems } = useItems(sid, '2')
  const { data: archItems } = useItems(sid, '4.1')
  const [chosen, setChosen] = useState<string | null>(null)
  const [just, setJust] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [rubricOpen, setRubricOpen] = useState<string | null>(null)
  const [simplicity, setSimplicity] = useState<{ archetypeId: string; attribute: string } | null>(null)
  /** Calculator inputs saved in this session, so a grade can use them before the snapshot comes back. */
  const [calc, setCalc] = useState<Record<string, Record<string, number>>>({})
  const busyRef = useRef(false)
  const pending = useRef<Map<string, { id: string; p: Promise<string>; data: Record<string, unknown> }>>(new Map())

  const active = (xs: Item[], kind: string) => xs.filter((i) => i.kind === kind && i.state !== 'rejected').sort((a, b) => a.order - b.order)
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
  /** Merges calculator fields into the score item of archetype × attribute (creating it once). */
  const patchScore = (archetypeId: string, attribute: string, patch: Record<string, unknown>) => {
    const ex = scoreItems.find((c) => c.data.archetypeId === archetypeId && c.data.attribute === attribute)
    void upsert(`score:${archetypeId}:${attribute}`, ex, 'score', ex ? patch : { archetypeId, attribute, ...patch })
  }
  const calcValue = (archetypeId: string, attribute: string, field: string): number | undefined => {
    const local = calc[`${archetypeId}:${attribute}`]?.[field]
    if (local !== undefined) return local
    const v = scoreItems.find((c) => c.data.archetypeId === archetypeId && c.data.attribute === attribute)?.data[field]
    return typeof v === 'number' ? v : undefined
  }
  /** Saves one calculator input and, when the calculator yields a grade, the grade in the same write. */
  const saveCalc = (archetypeId: string, attribute: string, field: string, value: number, grade: (get: (f: string) => number | undefined) => number | null) => {
    const k = `${archetypeId}:${attribute}`
    setCalc((c) => ({ ...c, [k]: { ...c[k], [field]: value } }))
    const get = (f: string) => (f === field ? value : calcValue(archetypeId, attribute, f))
    const nota = grade(get)
    patchScore(archetypeId, attribute, nota === null ? { [field]: value } : { [field]: value, nota })
  }
  const attrItem = (name: string) => attrItems.find((a) => String(a.data.atributo ?? '') === name)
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
            <thead className="bg-slate-50"><tr><th className={th}>Prioridade</th>{archetypes.map((a) => <th key={a.id} className={`${th} text-center`}>{aname(a)}</th>)}</tr></thead>
            <tbody className="divide-y">
              {priorities.map((p) => (
                <tr key={p.id}>
                  <td className="px-2 py-2 align-middle">{pname(p.id)} <span className="text-xs text-label-2">({String(p.data.bucket)})</span></td>
                  {archetypes.map((a) => (
                    <td key={a.id} className="px-2 py-2 text-center align-middle">
                      <input type="checkbox" className={checkboxClass} aria-label={`${pname(p.id)} / ${aname(a)}`} disabled={readOnly}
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
      <WeightSliders attributes={attrItems} readOnly={readOnly} defaults={DEFAULT_ATTRIBUTES}
        onSave={(it, peso) => void updateItem(db, sid, by, it, { peso })} />

      <section className="mb-6">
        <h3 className="mb-2 font-semibold">Notas (1 a 5)</h3>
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
                      {isAttr(at.atributo, 'CoG') && (() => {
                        const it = attrItem(at.atributo)
                        const num = (v: unknown) => (typeof v === 'number' ? v : undefined)
                        return it && (
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-600">
                            <NumInput label="CoG mínimo (cm)" disabled={readOnly} value={num(it.data.cog_min)}
                              onSave={(n) => void updateItem(db, sid, by, it, { cog_min: n })} />
                            a
                            <NumInput label="CoG máximo (cm)" disabled={readOnly} value={num(it.data.cog_max)}
                              onSave={(n) => void updateItem(db, sid, by, it, { cog_max: n })} />
                            cm
                          </div>
                        )
                      })()}
                      {rubric && (
                        <Button size="sm" variant="plain" className="ml-1 text-brand" aria-expanded={open}
                          onClick={() => setRubricOpen(open ? null : at.atributo)}>Gabarito</Button>
                      )}
                    </td>
                    {archetypes.map((a) => {
                      const nota = gradeOf(a.id, at.atributo)
                      return (
                        <td key={a.id} className="px-2 py-1 align-top">
                          <ScoreInput label={`${at.atributo} / ${aname(a)}`} disabled={readOnly} value={nota}
                            onSave={(n) => setScore(a.id, at.atributo, n)} />
                          {isAttr(at.atributo, 'Simplicity') && !readOnly && (
                            <Button size="sm" className="mt-1" onClick={() => setSimplicity({ archetypeId: a.id, attribute: at.atributo })}>Calcular</Button>
                          )}
                          {isAttr(at.atributo, 'Knowledge Base') && (
                            <div className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                              <NumInput label={`Reaproveitados / ${aname(a)}`} disabled={readOnly} value={calcValue(a.id, at.atributo, 'reaproveitados')}
                                onSave={(n) => saveCalc(a.id, at.atributo, 'reaproveitados', n, (g) => knowledgeGrade(n, g('total') ?? NaN))} />
                              de
                              <NumInput label={`Total / ${aname(a)}`} disabled={readOnly} value={calcValue(a.id, at.atributo, 'total')}
                                onSave={(n) => saveCalc(a.id, at.atributo, 'total', n, (g) => knowledgeGrade(g('reaproveitados') ?? NaN, n))} />
                              reaproveitados
                            </div>
                          )}
                          {isAttr(at.atributo, 'CoG') && (() => {
                            const it = attrItem(at.atributo)
                            const lo = Number(it?.data.cog_min); const hi = Number(it?.data.cog_max)
                            const bounds = it?.data.cog_min !== undefined && it?.data.cog_max !== undefined && lo < hi
                            return (
                              <div className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                                <NumInput label={`CoG (cm) / ${aname(a)}`} disabled={readOnly} value={calcValue(a.id, at.atributo, 'cog_cm')}
                                  onSave={(n) => saveCalc(a.id, at.atributo, 'cog_cm', n, () => (bounds ? cogGrade(n, lo, hi) : null))} />
                                cm{!bounds && <span className="text-amber-700">Defina os limites</span>}
                              </div>
                            )
                          })()}
                          {rubric && nota !== undefined && nota >= 1 && (
                            <div className="mt-0.5 max-w-48 text-xs text-slate-600">{Math.round(nota)}: {rubric.niveis[Math.round(nota) - 1]}</div>
                          )}
                        </td>
                      )
                    })}
                  </tr>,
                  open && rubric && (
                    <tr key={`${at.atributo}-rubric`} className="bg-brand/5">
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
            <Notice key={a.id} tone="warning" className="mt-2">
              <strong className="font-semibold">{aname(a)}:</strong> Precisamos não atendidas: {missing.map(pname).join(', ')}
            </Notice>
          ) : null
        })}
        {close && (
          <Notice tone="warning" className="mt-2">
            {`${archName(close.top)} tem a maior nota (${result[close.top].finalPct}%), mas ${archName(close.rival)} cobre mais prioridades (${pct(result[close.rival].coveragePct)} contra ${pct(result[close.top].coveragePct)}) e está só ${result[close.top].finalPct - result[close.rival].finalPct} pontos atrás.`}
          </Notice>
        )}
      </section>

      {simplicity && (
        <SimplicityCalculator sid={sid} by={by} stepId={stepDef.id} readOnly={readOnly}
          archetype={{ id: simplicity.archetypeId, nome: archName(simplicity.archetypeId) }}
          mechanisms={active(items, 'mechanism').filter((m) => m.data.archetypeId === simplicity.archetypeId)}
          onUseGrade={(g) => setScore(simplicity.archetypeId, simplicity.attribute, g)}
          onClose={() => setSimplicity(null)} />
      )}

      <section className="mb-6">
        <h3 className="mb-2 font-semibold">Escolha</h3>
        <div className="flex flex-col gap-2">
          <SelectField label="Arquétipo escolhido" aria-label="Arquétipo escolhido" disabled={readOnly} value={choiceArch} size="md"
            onChange={(e) => setChosen(e.target.value)}>
            <option value="">—</option>
            {archetypes.map((a) => <option key={a.id} value={a.id}>{aname(a)}</option>)}
          </SelectField>
          <TextArea label="Justificativa" aria-label="Justificativa" disabled={readOnly} rows={3} value={choiceJust} size="md"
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
