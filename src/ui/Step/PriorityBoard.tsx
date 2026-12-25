import { useRef, useState, type DragEvent } from 'react'
import { db } from '../../firebase'
import { acceptItem, createItem, deleteItem, rejectItem, updateItem } from '../../data/items'
import { useItems } from '../../data/hooks'
import type { ItemTableProps } from './ItemTable'
import AiBadge from './AiBadge'
import AddButton from '../common/AddButton'
import Button from '../common/Button'
import OverflowMenu from '../common/OverflowMenu'
import { TextArea } from '../common/fields'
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
/** Drag payload type, so drops of files or text from elsewhere are ignored. */
const MIME = 'application/x-3dm-priority'
/** The card's category, '' for the parking lot (also for values that are not a category). */
const bucketOf = (item: { data: Record<string, unknown> }) => {
  const b = String(item.data.bucket ?? '')
  return KEYS.includes(b) ? b : ''
}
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

function Card({ item, sid, by, readOnly, mode, onHistory, onMove }: {
  item: CardItem; sid: string; by: string; readOnly: boolean; mode: Mode; onHistory?: (item: CardItem) => void
  onMove: (item: CardItem, bucket: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const pending = item.origin === 'ai' && item.state === 'active'
  const save = (patch: Record<string, unknown>) => void updateItem(db, sid, by, item, patch)
  const name = String(item.data.item ?? '').trim()

  if (mode === 'present') {
    const meta = String(item.data.meta ?? '').trim()
    const why = String(item.data.motivo ?? '').trim()
    return (
      <div data-testid="priority-card" className="rounded-card bg-white p-4 shadow-card">
        <div className="font-semibold">{name || 'Sem nome'}</div>
        {meta && <div className="mt-1 text-[0.9em]"><span className="text-label-2">Meta: </span>{meta}</div>}
        {why && <div className="mt-1 text-[0.9em] text-label-2">{why}</div>}
      </div>
    )
  }

  const here = bucketOf(item)
  const moves = readOnly ? [] : [
    ...(here ? [{ label: 'Mover para o parking lot', onSelect: () => onMove(item, '') }] : []),
    ...KEYS.filter((k) => k !== here).map((k) => ({ label: `Mover para ${k}`, onSelect: () => onMove(item, k) })),
  ]

  return (
    <div ref={ref} data-testid="priority-card" data-item={item.id}
      className={`space-y-1.5 rounded-card bg-white p-3 text-sm shadow-card transition-opacity ${dragging ? 'opacity-40' : ''}`}>
      <div className="flex items-center gap-1">
        {!readOnly && (
          // Mouse/trackpad drag handle; keyboard and touch use "Mover para…" in the ⋯ menu.
          <span draggable title={`Arrastar ${name || 'prioridade'}`} aria-hidden="true"
            className="-ml-1 flex h-7 w-5 shrink-0 cursor-grab items-center justify-center rounded text-label-2 hover:bg-fill active:cursor-grabbing"
            onDragStart={(e) => {
              e.dataTransfer.setData(MIME, item.id)
              e.dataTransfer.effectAllowed = 'move'
              if (ref.current) e.dataTransfer.setDragImage(ref.current, 16, 16)
              // Changing the DOM during dragstart makes Chrome cancel the drag: dim the card on the next frame.
              requestAnimationFrame(() => setDragging(true))
            }}
            onDragEnd={() => setDragging(false)}>
            <svg viewBox="0 0 10 16" className="h-4 w-2.5" fill="currentColor">
              {[3, 8, 13].flatMap((y) => [<circle key={`a${y}`} cx="2.5" cy={y} r="1.3" />, <circle key={`b${y}`} cx="7.5" cy={y} r="1.3" />])}
            </svg>
          </span>
        )}
        <CardField item={item} field="item" label="Item" bold disabled={readOnly} onSave={save} />
        {item.origin !== 'human' && <AiBadge citation={item.citation} />}
        <OverflowMenu items={[
          ...moves,
          ...(onHistory ? [{ label: 'Histórico', onSelect: () => onHistory(item) }] : []),
          ...(!readOnly && item.origin === 'human' ? [{ label: 'Excluir', onSelect: () => void deleteItem(db, sid, by, item), destructive: true }] : []),
        ]} />
      </div>
      <CardField item={item} field="meta" label="Meta" disabled={readOnly} onSave={save} />
      <CardField item={item} field="motivo" label="Motivo" multiline disabled={readOnly} onSave={save} />
      {!readOnly && pending && (
        <div className="flex items-center justify-end gap-1">
          <span className="mr-auto text-xs text-label-2">Sugestão da IA</span>
          <Button size="icon" variant="plain" aria-label="Aceitar" title="Aceitar" className="text-green-700 hover:bg-green-50" onClick={() => void acceptItem(db, sid, by, item)}>✓</Button>
          <Button size="icon" variant="destructive" aria-label="Rejeitar" title="Rejeitar" onClick={() => void rejectItem(db, sid, by, item)}>✗</Button>
        </div>
      )}
    </div>
  )
}

const Heading = ({ title, n }: { title: string; n: number }) => (
  <h4 className="text-[15px] font-semibold text-label">{title}{' '}<span className="font-normal text-label-2">· {n}</span></h4>
)

/**
 * Step 2: a parking lot of unclassified priorities on top, then Precisamos, Queremos and Seria bom side by side,
 * and Ignorar below them. Each block adds into itself; cards move by dragging their handle (or from the ⋯ menu).
 */
export default function PriorityBoard({ sid, stepDef, kindDef, items, readOnly, by, onHistory, mode = 'work' }: ItemTableProps & { mode?: Mode }) {
  const { data: skills } = useItems(sid, '1.4')
  const [importing, setImporting] = useState(false)
  const importRef = useRef(false)
  const cards = items.filter((i) => i.kind === kindDef.kind && i.state !== 'rejected').sort((a, b) => a.order - b.order)
  const inBucket = (key: string) => cards.filter((c) => String(c.data.bucket ?? '') === key)
  const parked = cards.filter((c) => !bucketOf(c))
  const [over, setOver] = useState<string | null>(null)
  const move = (item: CardItem, bucket: string) => { if (bucketOf(item) !== bucket) void updateItem(db, sid, by, item, { bucket }) }
  const editing = mode === 'work' && !readOnly
  const add = (bucket: string) => void createItem(db, sid, by, { stepId: stepDef.id, kind: kindDef.kind, data: { item: '', bucket } })
  const card = (c: CardItem) => <Card key={c.id} item={c} sid={sid} by={by} readOnly={readOnly} mode={mode} onHistory={onHistory} onMove={move} />
  /** Props that make a block accept a dragged card; `key` is the category ('' = parking lot). */
  const dropZone = (key: string) => !editing ? {} : {
    ...(over === key ? { 'data-drop-target': '' } : {}),
    onDragOver: (e: DragEvent) => {
      if (!Array.from(e.dataTransfer.types).includes(MIME)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (over !== key) setOver(key)
    },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null) },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(null)
      const c = cards.find((x) => x.id === e.dataTransfer.getData(MIME))
      if (c) move(c, key)
    },
  }
  const dropRing = 'data-[drop-target]:ring-2 data-[drop-target]:ring-brand data-[drop-target]:ring-offset-2 data-[drop-target]:ring-offset-grouped'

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
      <section key={b.key} data-testid={`col-${b.key}`} {...dropZone(b.key)}
        className={`flex flex-col rounded-card border-t-4 bg-[#ebebf0] p-3 transition-shadow ${b.stripe} ${dropRing}`}>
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
      <section data-testid="col-sem" {...dropZone('')} className={`rounded-card bg-white p-4 shadow-card transition-shadow ${dropRing}`}>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <Heading title="Parking lot" n={parked.length} />
            <p className="text-xs text-label-2">Prioridades ainda sem categoria. Arraste cada uma para a categoria certa.</p>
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
