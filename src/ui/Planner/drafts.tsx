import { useState } from 'react'
import { NumberField, TextField } from '../common/fields'

const shown = (v: number | string | null | undefined) =>
  v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? '' : String(v)

/** A number that saves on blur when changed; emptied saves null. */
export function NumberDraft({ label, value, onCommit, disabled, step = 'any', className, hint, hideLabel }: {
  label: string; value: number | null | undefined; onCommit: (v: number | null) => void
  disabled?: boolean; step?: string; className?: string; hint?: string
  /** In tables: the label is only for screen readers. */
  hideLabel?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const stored = shown(value)
  return (
    <NumberField {...(hideLabel ? { 'aria-label': label } : { label })} hint={hint} size="sm" step={step} disabled={disabled} value={draft ?? stored} className={className}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== stored) {
          const n = draft.trim() === '' ? null : Number(draft)
          if (n === null || Number.isFinite(n)) onCommit(n)
        }
        setDraft(null)
      }} />
  )
}

/** Text that saves on blur when changed. */
export function TextDraft({ label, value, onCommit, disabled, className, hideLabel }: {
  label: string; value: string; onCommit: (v: string) => void; disabled?: boolean; className?: string; hideLabel?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <TextField {...(hideLabel ? { 'aria-label': label } : { label })} size="sm" disabled={disabled} value={draft ?? value} className={className}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { if (draft !== null && draft !== value) onCommit(draft); setDraft(null) }} />
  )
}
