import type { ReactNode } from 'react'

type Tone = 'warning' | 'error' | 'info'

const TONE: Record<Tone, { box: string; icon: string; role: 'status' | 'alert' }> = {
  // amber-900 on amber-50 ≈ 10:1; the icon is decorative (the text says what is wrong).
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-900', icon: 'text-amber-600', role: 'status' },
  error: { box: 'border-red-200 bg-red-50 text-red-900', icon: 'text-danger', role: 'alert' },
  info: { box: 'border-brand/20 bg-brand/5 text-label', icon: 'text-brand', role: 'status' },
}

const ICON: Record<Tone, ReactNode> = {
  warning: <path d="M10 2.5 1.5 17h17L10 2.5Zm0 5v4.5m0 2.5v.01" />,
  error: <path d="M10 1.75a8.25 8.25 0 1 0 0 16.5 8.25 8.25 0 0 0 0-16.5ZM10 6v5m0 3v.01" />,
  info: <path d="M10 1.75a8.25 8.25 0 1 0 0 16.5 8.25 8.25 0 0 0 0-16.5ZM10 9v5m0-8v.01" />,
}

/**
 * A message box with an icon: warning (amber) for things to look at, error (red) for failures, info (brand).
 * Warnings and info are announced politely (status); errors interrupt (alert).
 */
export default function Notice({ tone = 'warning', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  const t = TONE[tone]
  return (
    <div role={t.role} data-tone={tone} className={`flex items-start gap-2 rounded-control border px-3 py-2 text-sm ${t.box} ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className={`mt-0.5 h-4 w-4 shrink-0 ${t.icon}`} fill="none" stroke="currentColor"
        strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {ICON[tone]}
      </svg>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
