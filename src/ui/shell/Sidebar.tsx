import { Link, useNavigate } from 'react-router'
import { signOut } from 'firebase/auth'
import { auth } from '../../firebase'
import { STAGES, STEPS } from '../../threedm/template'
import type { Season, StepState, StepStatus } from '../../threedm/types'
import { SelectField } from '../common/fields'

const STATUS: Record<StepStatus, { label: string; dot: string }> = {
  nao_iniciado: { label: 'Não iniciado', dot: 'bg-[#c7c7cc]' },
  em_andamento: { label: 'Em andamento', dot: 'bg-brand' },
  em_revisao: { label: 'Em revisão', dot: 'bg-[#ff9500]' },
  concluido: { label: 'Concluído', dot: 'bg-[#34c759]' },
}

const item = (on: boolean) =>
  `flex min-h-8 items-center gap-2 rounded-lg px-2 text-[13px] ${on ? 'bg-brand font-medium text-white' : 'text-label hover:bg-black/5'}`

/**
 * App navigation: emblem and season, Pipeline, the 14 steps by stage with their status, then Grupos, IA,
 * admin pages, the user and Sair. The status dot is paired with hidden text so it isn't color-only.
 */
export default function Sidebar({ sid, seasons, steps, current, isAdmin, email, onNavigate }: {
  sid: string; seasons: Season[]; steps: StepState[]; current: string; isAdmin: boolean; email?: string | null
  onNavigate?: () => void
}) {
  const navigate = useNavigate()
  const season = seasons.find((s) => s.id === sid)
  const status = (id: string): StepStatus => steps.find((s) => s.stepId === id)?.status ?? 'nao_iniciado'
  const link = (to: string, label: React.ReactNode, on: boolean, key?: string) => (
    <Link key={key ?? to} to={to} className={item(on)} aria-current={on ? 'page' : undefined} onClick={onNavigate}>{label}</Link>
  )
  const onPipeline = current === '/' || current === `/s/${sid}`

  return (
    <nav aria-label="Navegação" className="flex h-full flex-col gap-1 overflow-y-auto bg-sidebar px-3 py-4">
      <div className="flex items-center gap-2.5 px-1 pb-3">
        <img src="/emblem.svg" alt="" className="h-10 w-10 object-contain" />
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-semibold text-label">Under Control</div>
          <div className="truncate text-xs text-label-2">3DM{season ? ` · ${season.name}` : ''}</div>
        </div>
      </div>
      {seasons.length > 0 && (
        <SelectField aria-label="Temporada" size="sm" value={sid} className="mb-2"
          onChange={(e) => { navigate(`/s/${e.target.value}`); onNavigate?.() }}>
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </SelectField>
      )}
      {link(sid ? `/s/${sid}` : '/', 'Pipeline', onPipeline)}
      {sid && STAGES.map((stage) => (
        <div key={stage.stage} className="mt-2">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-label-2">{stage.stage} · {stage.title}</div>
          {STEPS.filter((s) => s.stage === stage.stage).map((s) => {
            const to = `/s/${sid}/step/${s.id}`
            const st = STATUS[status(s.id)]
            const on = current === to
            return link(to, (
              <>
                <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${st.dot} ${on ? 'ring-2 ring-white' : ''}`} />
                <span className="truncate">{s.id} {s.title}</span>
                <span className="sr-only"> ({st.label})</span>
              </>
            ), on)
          })}
        </div>
      ))}
      <div className="mt-auto space-y-1 border-t border-black/10 pt-3">
        {sid && link(`/s/${sid}/groups`, 'Grupos', current === `/s/${sid}/groups`)}
        {link('/settings/ai', 'IA', current === '/settings/ai')}
        {isAdmin && link('/admin/members', 'Membros', current === '/admin/members')}
        {isAdmin && link('/admin/seasons', 'Temporadas', current === '/admin/seasons')}
        <div className="flex items-center justify-between gap-2 px-2 pt-2 text-xs text-label-2">
          <span className="truncate">{email}</span>
          <button type="button" className="rounded-md px-2 py-1 font-medium text-label hover:bg-black/5" onClick={() => void signOut(auth)}>Sair</button>
        </div>
      </div>
    </nav>
  )
}
