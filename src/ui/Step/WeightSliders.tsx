import { useState } from 'react'
import { normalizeWeights } from '../../threedm/matrix'
import type { Item } from '../../threedm/types'
import Button from '../common/Button'

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
const pesoOf = (a: Item) => Number(a.data.peso) || 0

/**
 * One slider per attribute weight (0–1, step 0.05), with each attribute's share of the final score and the sum.
 * A weight is saved when the slider is released, not on every step of the drag.
 */
export default function WeightSliders({ attributes, readOnly, onSave, defaults = [] }: {
  attributes: Item[]; readOnly: boolean; onSave: (item: Item, peso: number) => void
  /** Default weights by attribute name; "Usar o padrão" restores them. */
  defaults?: [string, number][]
}) {
  const [drafts, setDrafts] = useState<Record<string, number>>({})
  const value = (a: Item) => drafts[a.id] ?? pesoOf(a)
  const total = attributes.reduce((s, a) => s + value(a), 0)
  const commit = (a: Item) => {
    const d = drafts[a.id]
    if (d === undefined) return
    setDrafts(({ [a.id]: _done, ...rest }) => { void _done; return rest })
    if (d !== pesoOf(a)) onSave(a, d)
  }
  const normalize = () => {
    const next = normalizeWeights(attributes.map(value))
    if (!next) return
    setDrafts({})
    attributes.forEach((a, i) => { if (next[i] !== pesoOf(a)) onSave(a, next[i]) })
  }
  const defaultOf = (a: Item) => defaults.find(([n]) => n.toLowerCase() === String(a.data.atributo ?? '').trim().toLowerCase())?.[1]
  const changed = attributes.filter((a) => { const d = defaultOf(a); return d !== undefined && d !== value(a) })
  const useDefaults = () => {
    setDrafts({})
    for (const a of changed) onSave(a, defaultOf(a)!)
  }
  if (!attributes.length) return null
  const off = Math.abs(total - 1) > 0.001

  return (
    <section className="mb-6 rounded-md border bg-white p-3">
      <h3 className="mb-2 font-semibold">Pesos dos atributos</h3>
      <div className="space-y-2">
        {attributes.map((a) => {
          const v = value(a)
          const name = String(a.data.atributo ?? '')
          return (
            <div key={a.id} className="grid grid-cols-[minmax(8rem,12rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate">{name}</span>
              <input type="range" min={0} max={1} step={0.05} value={v} disabled={readOnly} aria-label={`Peso de ${name}`}
                className="w-full accent-blue-600"
                onChange={(e) => setDrafts((d) => ({ ...d, [a.id]: Number(e.target.value) }))}
                onPointerUp={() => commit(a)} onKeyUp={() => commit(a)} onBlur={() => commit(a)} />
              <span className="w-32 text-right tabular-nums">
                {fmt(v)} <span className="text-xs text-slate-500">{total > 0 ? `${Math.round((v / total) * 100)}% da nota` : ''}</span>
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        {/* The final score divides by the sum, so a sum other than 1 is fine; rescaling is optional. */}
        <span className="text-slate-600">Soma dos pesos: {fmt(total)}</span>
        {changed.length > 0 && !readOnly && <Button size="sm" onClick={useDefaults}>Usar o padrão</Button>}
        {off && !readOnly && <Button size="sm" variant="plain" onClick={normalize}>Ajustar para somar 1</Button>}
      </div>
    </section>
  )
}
