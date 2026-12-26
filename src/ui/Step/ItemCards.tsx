import { useState, type ReactNode } from 'react'
import { db } from '../../firebase'
import { acceptItem, createItem, deleteItem, rejectItem, updateItem } from '../../data/items'
import { setPresence } from '../../data/presence'
import type { CardDef, ColumnDef, ItemKindDef } from '../../threedm/template'
import type { Item } from '../../threedm/types'
import Button from '../common/Button'
import AddButton from '../common/AddButton'
import OverflowMenu from '../common/OverflowMenu'
import { Skeleton, SkeletonRegion } from '../common/Loading'
import AiBadge from './AiBadge'
import ArchetypeCard from './ArchetypeCard'
import { FieldEditor } from './FieldEditor'
import { formatValue, splitTags } from './fieldFormat'
import type { ItemTableProps } from './ItemTable'
import { fieldClass } from '../common/fieldClass'

type Mode = 'work' | 'present'
interface Block { value: string; label: string; items: Item[] }

const groupValue = (card: CardDef, item: Item) => (card.groupBy ? String(item.data[card.groupBy] ?? '').trim() : '')

/**
 * Blocks in template order: the known groups (shown empty in work mode so "+" can add to them), other values
 * alphabetically, then "Sem <coluna>" for items without a value. Present mode drops empty blocks.
 */
function blocks(kindDef: ItemKindDef, items: Item[], mode: Mode): Block[] {
  const card = kindDef.card!
  if (!card.groupBy) return items.length || mode === 'work' ? [{ value: '', label: kindDef.label, items }] : []
  const known = card.groupOrder ?? []
  const others = [...new Set(items.map((i) => groupValue(card, i)).filter((v) => v && !known.includes(v)))].sort((a, b) => a.localeCompare(b))
  const out: Block[] = [...known, ...others].map((v) => ({
    value: v, label: card.groupLabels?.[v] ?? v, items: items.filter((i) => groupValue(card, i) === v),
  }))
  const loose = items.filter((i) => !groupValue(card, i))
  const groupLabel = kindDef.columns.find((c) => c.key === card.groupBy)?.label ?? card.groupBy
  if (loose.length) out.push({ value: '', label: `Sem ${groupLabel}`, items: loose })
  return mode === 'present' ? out.filter((b) => b.items.length) : out
}

export function ItemCards({ sid, stepDef, kindDef, items, readOnly, by, presence, selfUid, members = [], onHistory, loading = false, mode = 'work', cardFooter }:
  ItemTableProps & { mode?: Mode; /** A step's own block at the bottom of each card (1.6: the auto's path). */ cardFooter?: (item: Item, mode: Mode) => ReactNode }) {
  const [showRejected, setShowRejected] = useState(false)
  const card = kindDef.card!
  const mine = items.filter((i) => i.kind === kindDef.kind).sort((a, b) => a.order - b.order)
  const rejectedCount = mine.filter((i) => i.state === 'rejected').length
  const visible = mine.filter((i) => i.state !== 'rejected' || (mode === 'work' && showRejected))
  const canAdd = mode === 'work' && !readOnly
  const add = (value: string) => void createItem(db, sid, by, {
    stepId: stepDef.id, kind: kindDef.kind, data: card.groupBy && value ? { [card.groupBy]: value } : {},
  })

  if (loading) {
    return (
      <SkeletonRegion className="mb-6 space-y-2">
        <Skeleton className="h-5 w-40" />
        {[0, 1].map((i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
      </SkeletonRegion>
    )
  }

  return (
    <div className="mb-6 space-y-4">
      {blocks(kindDef, visible, mode).map((b) => (
        <section key={b.value || '__none'} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className={`font-semibold text-label ${mode === 'present' ? 'text-lg' : 'text-[15px]'}`}>
              {b.label}{' '}<span className="font-normal text-label-2">· {b.items.length}</span>
            </h3>
            {canAdd && <AddButton label={kindDef.label} onClick={() => add(b.value)} />}
          </div>
          <div className={mode === 'present' ? 'grid gap-3 lg:grid-cols-2' : 'space-y-2'}>
            {b.items.map((item) => (
              <Card key={item.id} item={item} kindDef={kindDef} mode={mode} readOnly={readOnly} sid={sid} stepId={stepDef.id} by={by}
                presence={presence} selfUid={selfUid} members={members} onHistory={onHistory} footer={cardFooter?.(item, mode)} />
            ))}
          </div>
        </section>
      ))}
      {mode === 'work' && ((card.groupBy && !card.groupOrder?.length) || rejectedCount > 0) && (
        <div className="flex flex-wrap gap-2">
          {canAdd && card.groupBy && !card.groupOrder?.length && <AddButton size="md" label={kindDef.label} onClick={() => add('')} />}
          {rejectedCount > 0 && (
            <Button variant="plain" size="sm" onClick={() => setShowRejected((v) => !v)}>
              {showRejected ? `Ocultar rejeitados (${rejectedCount})` : `Mostrar rejeitados (${rejectedCount})`}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

type CardProps = Pick<ItemTableProps, 'presence' | 'selfUid' | 'onHistory' | 'by' | 'sid'> & {
  item: Item; kindDef: ItemKindDef; mode: Mode; readOnly: boolean; stepId: string; members: NonNullable<ItemTableProps['members']>
  footer?: ReactNode
}

function Card({ item, kindDef, mode, readOnly, sid, stepId, by, presence, selfUid, members, onHistory, footer }: CardProps) {
  const card = kindDef.card!
  const [editing, setEditing] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const rejected = item.state === 'rejected'
  const canEdit = !readOnly && !rejected
  const isAi = item.origin !== 'human'
  const pending = item.origin === 'ai' && item.state === 'active'
  const editorOf = (key: string) => Object.entries(presence).find(([uid, p]) => uid !== selfUid && p.field === `${item.id}.${key}`)?.[1]
  const someoneHere = kindDef.columns.some((c) => editorOf(c.key))
  const col = (key: string) => kindDef.columns.find((c) => c.key === key)!
  const present = mode === 'present'

  /** A field shown as text; click (or Enter/Space) swaps it for its editor. */
  const field = (key: string, display: (c: ColumnDef, value: unknown) => ReactNode, className = '') => {
    const c = col(key)
    const value = item.data[key]
    const empty = formatValue(c, value, members) === ''
    const who = editorOf(key)
    const editor = (
      <FieldEditor item={item} col={c} members={members} disabled={!canEdit} autoFocus={c.type !== 'image'}
        onSave={(patch) => void updateItem(db, sid, by, item, patch)}
        onFocus={() => void setPresence(sid, { stepId, field: `${item.id}.${key}` }).catch(() => {})}
        onBlur={() => void setPresence(sid, { stepId }).catch(() => {})}
        onDone={() => setEditing(null)} />
    )
    let body: ReactNode
    if (c.type === 'image' && canEdit && !present) body = editor
    else if (editing === key && canEdit) body = editor
    else if (empty) {
      if (present || !canEdit) return null
      body = <span className="text-slate-500">Adicionar {c.label.toLowerCase()}…</span>
    } else body = display(c, value)
    const interactive = canEdit && editing !== key && !(c.type === 'image' && !present)
    return (
      <div key={key} className={className}>
        {interactive ? (
          <div role="button" tabIndex={0} aria-label={`Editar ${c.label}`} className="-mx-1 cursor-text rounded px-1 hover:bg-slate-100"
            onClick={() => setEditing(key)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditing(key) } }}>
            {body}
          </div>
        ) : body}
        {who && <div className="text-xs text-amber-700">{who.name} está editando</div>}
      </div>
    )
  }

  const text = (c: ColumnDef, v: unknown) => <span className="whitespace-pre-wrap">{formatValue(c, v, members)}</span>
  const chip = (c: ColumnDef, v: unknown) => {
    if (c.type === 'bool') return v === true ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{c.label.replace(/\?$/, '')}</span> : null
    const label = c.type === 'number' ? `${c.label}: ${formatValue(c, v)}` : formatValue(c, v, members)
    return <span title={c.label} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{label}</span>
  }
  const value = (c: ColumnDef, v: unknown) => {
    if (card.tags?.includes(c.key)) {
      return <span className="flex flex-wrap gap-1">{splitTags(v).map((t) => <span key={t} className="rounded bg-fill px-1.5 py-0.5 text-xs text-label">{t}</span>)}</span>
    }
    if (c.type === 'image') return <img src={String(v)} alt={c.label} className="max-h-64 rounded border object-contain" />
    if (c.type === 'link') {
      const url = String(v).trim()
      return /^https?:\/\//i.test(url)
        ? <a href={url} target="_blank" rel="noreferrer" className="break-all text-brand underline" onClick={(e) => e.stopPropagation()}>{url}</a>
        : text(c, v)
    }
    return text(c, v)
  }

  const skip = new Set([card.title, card.groupBy, ...(card.badges ?? [])].filter(Boolean) as string[])
  // Primary fields first, secondary (muted) ones after, each in template order.
  const shown = kindDef.columns.filter((c) => !skip.has(c.key))
  const body = [...shown.filter((c) => !card.muted?.includes(c.key)), ...shown.filter((c) => card.muted?.includes(c.key))]

  return (
    <article data-testid="item-card" data-item={item.id}
      className={`rounded-card bg-white p-4 shadow-card ${present ? 'text-lg' : 'text-sm'} ${rejected ? 'opacity-60' : ''} ${someoneHere ? 'ring-2 ring-amber-300' : ''}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className={`min-w-0 flex-1 font-semibold ${card.title === 'regra' ? 'font-mono' : ''} ${present ? 'text-xl' : 'text-base'}`}>
          {field(card.title, (c, v) => value(c, v)) ?? <span className="text-slate-500">Sem {col(card.title).label.toLowerCase()}</span>}
        </div>
        {(card.badges ?? []).map((k) => field(k, chip))}
        {isAi && <AiBadge citation={item.citation} />}
        {rejected && <span className="text-xs text-slate-500">rejeitado</span>}
        {mode === 'work' && !readOnly && (
          <span className="flex items-center gap-1">
            {pending && !rejecting && (
              <>
                <Button size="icon" variant="plain" aria-label="Aceitar" title="Aceitar" className="text-green-700 hover:bg-green-50" onClick={() => void acceptItem(db, sid, by, item)}>✓</Button>
                <Button size="icon" variant="destructive" aria-label="Rejeitar" title="Rejeitar" onClick={() => setRejecting(true)}>✗</Button>
              </>
            )}
          </span>
        )}
        {mode === 'work' && (
          <OverflowMenu items={[
            ...(onHistory ? [{ label: 'Histórico', onSelect: () => onHistory(item) }] : []),
            ...(!readOnly && !isAi ? [{ label: 'Excluir', onSelect: () => void deleteItem(db, sid, by, item), destructive: true }] : []),
          ]} />
        )}
      </div>
      {rejecting && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <input aria-label="Motivo (opcional)" placeholder="Motivo (opcional)" value={reason}
            onChange={(e) => setReason(e.target.value)} className={fieldClass({ size: 'sm', extra: 'w-48' })} />
          <Button size="sm" variant="destructive" onClick={() => { void rejectItem(db, sid, by, item, reason.trim() || undefined); setRejecting(false); setReason('') }}>Rejeitar</Button>
          <Button size="sm" variant="plain" onClick={() => setRejecting(false)}>Cancelar</Button>
        </div>
      )}
      {kindDef.kind === 'archetype' ? <ArchetypeCard editable={(key, display) => field(key, display)} present={present} /> : (
      <div className="mt-2 space-y-2">
        {body.map((c) => {
          const muted = card.muted?.includes(c.key)
          const shown = field(c.key, value, muted ? 'text-slate-600' : '')
          if (!shown) return null
          return (
            <div key={c.key} className={muted ? 'text-[0.9em]' : ''}>
              <div className="text-xs font-medium text-slate-500">{c.label}</div>
              {shown}
            </div>
          )
        })}
      </div>
      )}
      {footer}
    </article>
  )
}

export default ItemCards
