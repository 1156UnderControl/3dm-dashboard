import { useState, type KeyboardEvent } from 'react'
import type { ColumnDef } from '../../threedm/template'
import type { Item, Member } from '../../threedm/types'
import ImageField from '../common/ImageField'

const inputCls = 'w-full min-w-[8rem] rounded border border-slate-300 px-1.5 py-1 text-sm disabled:bg-slate-100'

/**
 * Edits one field of an item: text-like fields keep a draft and save on blur when changed;
 * enum/person/bool/image save on change. Esc discards the draft. `onDone` fires when editing ends.
 */
export function FieldEditor({ item, col, members, disabled, onSave, onFocus, onBlur, autoFocus, onDone, className = inputCls }: {
  item: Item; col: ColumnDef; members: Member[]; disabled: boolean
  onSave: (patch: Record<string, unknown>) => void; onFocus: () => void; onBlur: () => void
  autoFocus?: boolean; onDone?: () => void; className?: string
}) {
  const stored = item.data[col.key]
  const storedStr = stored === undefined || stored === null ? '' : String(stored)
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? storedStr
  const done = () => onDone?.()
  const commit = () => {
    onBlur()
    if (draft !== null && draft !== storedStr) {
      const value = col.type === 'number' ? (draft.trim() === '' ? null : Number(draft)) : draft
      setDraft(null)
      onSave({ [col.key]: value })
    } else setDraft(null)
    done()
  }
  const save = (value: unknown) => { onSave({ [col.key]: value }); done() }
  // Esc: forget the draft; the blur that follows must not save it.
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    setDraft(null)
    onBlur()
    done()
  }

  switch (col.type) {
    case 'bool':
      return (
        <input
          type="checkbox" aria-label={col.label} disabled={disabled} checked={stored === true} autoFocus={autoFocus}
          onFocus={onFocus} onBlur={() => { onBlur(); done() }} onChange={(e) => save(e.target.checked)}
        />
      )
    case 'enum':
      return (
        <select aria-label={col.label} disabled={disabled} value={storedStr} className={className} autoFocus={autoFocus}
          onFocus={onFocus} onBlur={() => { onBlur(); done() }} onKeyDown={escape} onChange={(e) => save(e.target.value)}>
          <option value="">—</option>
          {col.options?.map((o) => <option key={o} value={o}>{o}</option>)}
          {storedStr && !col.options?.includes(storedStr) && <option value={storedStr}>{storedStr}</option>}
        </select>
      )
    case 'person':
      return (
        <select aria-label={col.label} disabled={disabled} value={storedStr} className={className} autoFocus={autoFocus}
          onFocus={onFocus} onBlur={() => { onBlur(); done() }} onKeyDown={escape} onChange={(e) => save(e.target.value)}>
          <option value="">—</option>
          {members.map((m) => <option key={m.email} value={m.email}>{m.displayName ?? m.email}</option>)}
        </select>
      )
    case 'image':
      return <ImageField label={col.label} value={storedStr} disabled={disabled} onSave={save} onFocus={onFocus} onBlur={onBlur} />
    case 'longtext':
      return (
        <textarea aria-label={col.label} disabled={disabled} value={text} rows={2} className={className}
          placeholder={col.placeholder} autoFocus={autoFocus}
          onFocus={onFocus} onChange={(e) => setDraft(e.target.value)} onKeyDown={escape} onBlur={commit} />
      )
    default: {
      const type = col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'
      return (
        <div className="flex items-center gap-1">
          <input aria-label={col.label} type={type} disabled={disabled} value={text} className={className} placeholder={col.placeholder}
            autoFocus={autoFocus} onFocus={onFocus} onChange={(e) => setDraft(e.target.value)} onKeyDown={escape} onBlur={commit} />
          {col.type === 'link' && /^https?:\/\//i.test(storedStr.trim()) && (
            <a href={storedStr.trim()} target="_blank" rel="noreferrer" aria-label={`Abrir ${col.label}`} className="text-blue-600">↗</a>
          )}
        </div>
      )
    }
  }
}
