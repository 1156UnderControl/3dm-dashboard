import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { db } from '../../firebase'
import { createItem, deleteItem, updateItem } from '../../data/items'
import { MECHANISM_LIBRARY, simplicityGrade, stackedDof, type DofType, type Mechanism } from '../../threedm/grades'
import type { Item } from '../../threedm/types'
import Button from '../common/Button'
import { SelectField } from '../common/fields'
import { fieldClass } from '../common/fieldClass'

const TIPO_LABEL: Record<DofType, string> = { 'rot-pos': 'Gira para uma posição', 'rot-cont': 'Gira contínuo', linear: 'Linear' }
const fmtDof = (n: number) => String(n).replace('.', ',')

const toMechanism = (i: Item): Mechanism => ({
  id: i.id, nome: String(i.data.nome ?? ''), tipo: (i.data.tipo as DofType) ?? 'rot-pos',
  montadoEm: String(i.data.montadoEm ?? ''), extras: Number(i.data.extras) || 0,
})

/** Mechanism name field: keeps a draft and saves on blur. */
function NameInput({ item, disabled, onSave }: { item: Item; disabled: boolean; onSave: (v: string) => void }) {
  const stored = String(item.data.nome ?? '')
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input aria-label={`Nome / ${stored}`} disabled={disabled} value={draft ?? stored} className={fieldClass({ size: 'md', extra: 'w-40' })}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { if (draft !== null && draft.trim() !== stored) onSave(draft.trim()); setDraft(null) }} />
  )
}

/**
 * Stacked-DoF calculator for one archetype (1678 method): the team lists the mechanisms and what each is mounted on;
 * the longest chain gives the simplicity grade.
 */
export default function SimplicityCalculator({ sid, by, stepId, archetype, mechanisms, readOnly, onUseGrade, onClose }: {
  sid: string; by: string; stepId: string; archetype: { id: string; nome: string }; mechanisms: Item[]; readOnly: boolean
  onUseGrade: (grade: number) => void; onClose: () => void
}) {
  const [pick, setPick] = useState(MECHANISM_LIBRARY[0].nome)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const mechs = mechanisms.map(toMechanism)
  const { dof, path } = stackedDof(mechs)
  const grade = simplicityGrade(dof)
  const save = (item: Item, patch: Record<string, unknown>) => void updateItem(db, sid, by, item, patch)
  const add = () => {
    const lib = MECHANISM_LIBRARY.find((m) => m.nome === pick)!
    void createItem(db, sid, by, { stepId, kind: 'mechanism', data: { archetypeId: archetype.id, nome: lib.nome, tipo: lib.tipo, montadoEm: '', extras: lib.extras } })
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Simplicidade · ${archetype.nome}`} onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()} className="mt-10 w-full max-w-3xl space-y-4 rounded-lg bg-white p-5 shadow-xl outline-none">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold">Simplicidade · {archetype.nome}</h3>
          <Button size="sm" variant="plain" onClick={onClose}>Fechar</Button>
        </div>
        <p className="text-sm text-slate-600">
          Conte só a maior cadeia de mecanismos montados uns sobre os outros. O drivetrain não entra. Cada movimento vale 1;
          cada estágio extra de elevador ou barra extra de linkage vale +0,5. Pneumático conta como motor.
        </p>

        {mechanisms.length > 0 && (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-2 py-1">Mecanismo</th><th className="px-2 py-1">Tipo</th><th className="px-2 py-1">Montado em</th><th className="px-2 py-1">Estágios ou barras extras</th><th className="px-2 py-1" /></tr>
              </thead>
              <tbody className="divide-y">
                {mechanisms.map((it) => {
                  const m = toMechanism(it)
                  return (
                    <tr key={it.id}>
                      <td className="px-2 py-1"><NameInput item={it} disabled={readOnly} onSave={(nome) => save(it, { nome })} /></td>
                      <td className="px-2 py-1">
                        <SelectField aria-label={`Tipo / ${m.nome}`} disabled={readOnly} value={m.tipo} size="md"
                          onChange={(e) => save(it, { tipo: e.target.value })}>
                          {(Object.keys(TIPO_LABEL) as DofType[]).map((t) => <option key={t} value={t}>{TIPO_LABEL[t]}</option>)}
                        </SelectField>
                      </td>
                      <td className="px-2 py-1">
                        <SelectField aria-label={`Montado em / ${m.nome}`} disabled={readOnly} value={m.montadoEm} size="md"
                          onChange={(e) => save(it, { montadoEm: e.target.value })}>
                          <option value="">Chassi</option>
                          {mechs.filter((o) => o.id !== m.id).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                        </SelectField>
                      </td>
                      <td className="px-2 py-1">
                        <input type="number" min={0} step={1} aria-label={`Extras / ${m.nome}`} disabled={readOnly} value={m.extras}
                          className={fieldClass({ size: 'sm', extra: 'w-16' })}
                          onChange={(e) => save(it, { extras: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                      </td>
                      <td className="px-2 py-1">
                        {!readOnly && <Button size="sm" variant="destructive" onClick={() => void deleteItem(db, sid, by, it)}>Remover</Button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <SelectField aria-label="Mecanismo da biblioteca" value={pick} onChange={(e) => setPick(e.target.value)} size="md">
              {MECHANISM_LIBRARY.map((m) => <option key={m.nome} value={m.nome}>{m.nome}</option>)}
            </SelectField>
            <Button onClick={add}>Adicionar</Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 p-3">
          <p className="text-sm font-medium">
            {mechanisms.length
              ? `Maior cadeia: ${['Chassi', ...path].join(' → ')} = ${fmtDof(dof)} DoF → nota ${grade}`
              : 'Adicione os mecanismos do arquétipo.'}
          </p>
          <Button variant="primary" disabled={!mechanisms.length || readOnly} onClick={() => { onUseGrade(grade); onClose() }}>
            Usar nota {mechanisms.length ? grade : ''}
          </Button>
        </div>
      </div>
    </div>
  )
}
