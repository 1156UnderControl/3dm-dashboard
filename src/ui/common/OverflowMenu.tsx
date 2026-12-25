import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Button from './Button'

export interface MenuItem { label: string; onSelect: () => void; destructive?: boolean }

/** "⋯" button with a small menu for actions people rarely need. Esc or a click outside closes; arrows move. */
export default function OverflowMenu({ label = 'Mais ações', items }: { label?: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([])
  useEffect(() => {
    if (!open) return
    itemsRef.current[0]?.focus()
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return }
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (d) { e.preventDefault(); itemsRef.current[(i + d + items.length) % items.length]?.focus() }
  }
  if (!items.length) return null
  return (
    <div ref={ref} className="relative">
      <Button size="icon" variant="plain" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>⋯</Button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 min-w-40 rounded-control bg-white p-1 shadow-lg ring-1 ring-black/10">
          {items.map((it, i) => (
            <button key={it.label} ref={(el) => { itemsRef.current[i] = el }} type="button" role="menuitem"
              className={`flex w-full items-center rounded-md px-3 py-1.5 text-left text-sm hover:bg-fill focus:bg-fill focus:outline-none ${it.destructive ? 'text-danger' : 'text-label'}`}
              onKeyDown={(e) => onKey(e, i)} onClick={() => { setOpen(false); it.onSelect() }}>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
