import { useRef, useState } from 'react'
import { db } from '../../firebase'
import { acceptItem, createItem, deleteItem, rejectItem, updateItem } from '../../data/items'
import { useItems } from '../../data/hooks'
import type { ItemTableProps } from './ItemTable'
import AiBadge from './AiBadge'
import AddButton from '../common/AddButton'
import Button from '../common/Button'
import OverflowMenu from '../common/OverflowMenu'
import { SelectField, TextArea } from '../common/fields'
import { fieldClass } from '../common/fieldClass'

type Mode = 'work' | 'present'

/** The categories in priority order, with what each means (shown under its title) and its stripe color. */
const BUCKETS = [
  { key: 'Precisamos', def: 'Sem isso o robô é inútil ou não joga o jogo.', stripe: 'border-brand' },
  { key: 'Queremos', def: 'Aumenta muito a nossa chance de sucesso e deve ser buscado.', stripe: 'border-brand/60' },
  { key: 'Seria bom', def: 'Traz vantagem, mas só entra se sobrar tempo e recurso.', stripe: 'border-brand/30' },
  { key: 'Ignorar', def: 'Decidimos conscientemente não fazer.', stripe: 'border-[#c7c7cc]' },
]
const KEYS = BUCKETS.map((b) => b.key)
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase()

type CardItem = ItemTableProps['items'][number]

/** Text field that keeps a local draft and saves on blur only when the value changed. */
function CardField({ item, field, label, multiline, bold, disabled, onSave }: {
  item: CardItem; field: string; label: string; multiline?: boolean; bold?: boolean; disabled: boolean
  onSave: (patch: Record<string, unknown>) => void
}) {
  const stored = item.data[field]
  const storedStr = stored === undefined || stored === null ? '' : String(stored)
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft !== storedStr) onSave({ [field]: draft })
    setDraft(null)
  }
  return multiline ? (
    <TextArea aria-label={label} placeholder={label} disabled={disabled} rows={1} value={draft ?? storedStr} size="sm"
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
  ) : (
    <input aria-label={label} placeholder={label} disabled={disabled} value={draft ?? storedStr}
      className={fieldClass({ size: 'sm', extra: bold ? 'font-semibold' : '' })}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
  )
}

function Card({ item, sid, by, readOnly, mode, onHistory }: {
  item: CardItem; sid: string; by: string; readOnly: boolean; mode: Mode; onHistory?: (item: CardItem) => void
}) {
  const [target, setTarget] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const pending = item.origin === 'ai' && item.state === 'active'
  const save = (patch: Record<string, unknown>) => void updateItem(db, sid, by, item, patch)

  if (mode === 'present') {
    const meta = String(item.data.meta ?? '').trim()
    const why = String(item.data.motivo ?? '').trim()
    return (
      <div data-testid="priority-card" className="rounded-card bg-white p-4 shadow-card">
        <div className="font-semibold">{String(item.data.item ?? '').trim() || 'Sem nome'}</div>
        {meta && <div className="mt-1 text-[0.9em]"><span className="text-label-2">Meta: </span>{meta}</div>}
        {why && <div className="mt-1 text-[0.9em] text-label-2">{why}</div>}
      </div>
    )
  }

  return (
    <div data-testid="priority-card" className="space-y-1.5 rounded-card bg-white p-3 text-sm shadow-card">
      <div className="flex items-start gap-1.5">
        <CardField item={item} field="item" label="Item" bold disabled={readOnly} onSave={save} />
        {item.origin !== 'human' && <span className="pt-1"><AiBadge citation={item.citation} /></span>}
      </div>
      <CardField item={item} field="meta" label="Meta" disabled={readOnly} onSave={save} />
      <CardField item={item} field="motivo" label="Motivo" multiline disabled={readOnly} onSave={save} />
      {!readOnly && target !== null && (
        <div className="space-y-1.5 rounded-control bg-fill p-2">
          <div className="text-xs text-label-2">Mover para <span className="font-semibold text-label">{target || 'Parking lot'}</span></div>
          <input aria-label="Motivo (opcional)" placeholder="Motivo (opcional)" value={motivo}
            onChange={(e) => setMotivo(e.target.value)} className={fieldClass({ size: 'sm' })} />
          <div className="flex gap-1">
            <Button size="sm" variant="primary" onClick={() => {
              void updateItem(db, sid, by, item, { bucket: target }, motivo.trim() || undefined)
              setTarget(null); setMotivo('')
            }}>Confirmar</Button>
            <Button size="sm" variant="plain" onClick={() => { setTarget(null); setMotivo('') }}>Cancelar</Button>
          </div>
        </div>
      )}
      <div className="flex items-center gap-1 pt-0.5">
        {!readOnly && target === null && (
          <SelectField aria-label="Mover para…" value="" size="sm" className="w-auto min-w-0 flex-1"
            onChange={(e) => setTarget(e.target.value === '__none' ? '' : e.target.value)}>
            <option value="">Mover para…</option>
            <option value="__none">Parking lot</option>
            {KEYS.map((b) => <option key={b} value={b}>{b}</option>)}
          </SelectField>
        )}
        <span className="ml-auto flex items-center gap-1">
          {!readOnly && pending && (
            <>
              <Button size="icon" variant="plain" aria-label="Aceitar" title="Aceitar" className="text-green-700 hover:bg-green-50" onClick={() => void acceptItem(db, sid, by, item)}>✓</Button>
              <Button size="icon" variant="destructive" aria-label="Rejeitar" title="Rejeitar" onClick={() => void rejectItem(db, sid, by, item)}>✗</Button>
            </>
          )}
          <OverflowMenu items={[
            ...(onHistory ? [{ label: 'Histórico', onSelect: () => onHistory(item) }] : []),
            ...(!readOnly && item.origin === 'human' ? [{ label: 'Excluir', onSelect: () => void deleteItem(db, sid, by, item), destructive: true }] : []),
          ]} />
        </span>
      </div>
    </div>
  )
}

const Heading = ({ title, n }: { title: string; n: number }) => (
  <h4 className="text-[15px] font-semibold text-label">{title}{' '}<span className="font-normal text-label-2">· {n}</span></h4>
)

/**
 * Step 2: a parking lot of unclassified priorities on top, then Precisamos, Queremos and Seria bom side by side,
 * and Ignorar below them. Each block adds into itself; cards move with a reason that goes to the history.
 */
export default function PriorityBoard({ sid, stepDef, kindDef, items, readOnly, by, onHistory, mode = 'work' }: ItemTableProps & { mode?: Mode }) {
  const { data: skills } = useItems(sid, '1.4')
  const [importing, setImporting] = useState(false)
  const importRef = useRef(false)
  const cards = items.filter((i) => i.kind === kindDef.kind && i.state !== 'rejected').sort((a, b) => a.order - b.order)
  const inBucket = (key: string) => cards.filter((c) => String(c.data.bucket ?? '') === key)
  const parked = cards.filter((c) => !KEYS.includes(String(c.data.bucket ?? '')))
  const editing = mode === 'work' && !readOnly
  const add = (bucket: string) => void createItem(db, sid, by, { stepId: stepDef.id, kind: kindDef.kind, data: { item: '', bucket } })
  const card = (c: CardItem) => <Card key={c.id} item={c} sid={sid} by={by} readOnly={readOnly} mode={mode} onHistory={onHistory} />

  const importSkills = async () => {
    if (importRef.current) return
    importRef.current = true
    setImporting(true)
    try {
    const existing = new Set(cards.map((c) => norm(c.data.item)))
    for (const s of skills) {
      if (s.kind !== 'skill' || s.state === 'rejected') continue
      const name = String(s.data.habilidade ?? '').trim()
      if (!name || existing.has(norm(name))) continue
      existing.add(norm(name))
      await createItem(db, sid, by, { stepId: stepDef.id, kind: kindDef.kind, data: { item: name, bucket: '' } })
    }
    } finally { importRef.current = false; setImporting(false) }
  }

  const bucket = (b: typeof BUCKETS[number], wide = false) => {
    const mine = inBucket(b.key)
    return (
      <section key={b.key} data-testid={`col-${b.key}`} className={`flex flex-col rounded-card border-t-4 bg-[#ebebf0] p-3 ${b.stripe}`}>
        <Heading title={b.key} n={mine.length} />
        <p className="mb-3 text-xs text-label-2">{b.def}</p>
        <div className={`flex-1 ${wide ? 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-2'}`}>
          {mine.map(card)}
        </div>
        {editing && <AddButton label={kindDef.label} className="mt-3 self-start" onClick={() => add(b.key)} />}
      </section>
    )
  }

  return (
    <section className="mb-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-label">{kindDef.label === 'Prioridade' ? 'Prioridades' : kindDef.label}</h3>
        {editing && <Button size="sm" busy={importing} onClick={() => void importSkills()}>Importar habilidades da 1.4</Button>}
      </div>
      <section data-testid="col-sem" className="rounded-card bg-white p-4 shadow-card">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <Heading title="Parking lot" n={parked.length} />
            <p className="text-xs text-label-2">Prioridades ainda sem categoria. Mova cada uma para a categoria certa.</p>
          </div>
          {editing && <AddButton label={kindDef.label} onClick={() => add('')} />}
        </div>
        {parked.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{parked.map(card)}</div>
        ) : (
          <p className="rounded-control border border-dashed border-separator px-3 py-4 text-center text-sm text-label-2">
            Nada no parking lot. Novas prioridades e as habilidades importadas da 1.4 aparecem aqui.
          </p>
        )}
      </section>
      <div className="grid gap-4 md:grid-cols-3">{BUCKETS.slice(0, 3).map((b) => bucket(b))}</div>
      {bucket(BUCKETS[3], true)}
    </section>
  )
}
