import { useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { STEPS } from '../../threedm/template'
import type { Season, StepState } from '../../threedm/types'
import Sidebar from './Sidebar'

const pageTitle = (path: string) => {
  const step = path.match(/\/step\/([^/]+)$/)?.[1]
  if (step) return STEPS.find((s) => s.id === step)?.title ?? 'Etapa'
  if (path.endsWith('/groups')) return 'Grupos'
  if (path === '/settings/ai') return 'IA'
  if (path === '/admin/members') return 'Membros'
  if (path === '/admin/seasons') return 'Temporadas'
  if (path.endsWith('/setup')) return 'Configurar pelo manual'
  return 'Pipeline'
}

/**
 * Sidebar beside the content from 900px; below that, a top bar whose ☰ opens the sidebar in a sheet.
 * Content sits in one centered column so every screen shares the same edges.
 */
export default function AppShell({ sid, seasons, steps, isAdmin, email, children }: {
  sid: string; seasons: Season[]; steps: StepState[]; isAdmin: boolean; email?: string | null; title?: string; children: ReactNode
}) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const side = (onNavigate?: () => void) => (
    <Sidebar sid={sid} seasons={seasons} steps={steps} current={pathname} isAdmin={isAdmin} email={email} onNavigate={onNavigate} />
  )
  return (
    <div className="min-h-screen bg-grouped text-label min-[900px]:grid min-[900px]:grid-cols-[240px_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-black/10 min-[900px]:block">{side()}</aside>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/10 bg-white/90 px-4 py-2 backdrop-blur min-[900px]:hidden">
        <button type="button" aria-label="Abrir menu" className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-xl hover:bg-black/5"
          onClick={() => setOpen(true)}>☰</button>
        <img src="/emblem.svg" alt="" className="h-7 w-7 object-contain" />
        <span className="truncate text-[15px] font-semibold">{pageTitle(pathname)}</span>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 min-[900px]:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl"
            onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}>
            {side(() => setOpen(false))}
          </div>
        </div>
      )}
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  )
}
