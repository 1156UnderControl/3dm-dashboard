import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { signOut } from 'firebase/auth'
import { auth } from './firebase'
import { useCurrentMember } from './auth/context'
import { useSeasons } from './data/hooks'
import Pipeline from './ui/Home/PipelineContainer'
import StepPage from './ui/Step/StepPage'
import Members from './ui/Admin/Members'
import Seasons from './ui/Admin/Seasons'
import Groups from './ui/Admin/Groups'
import AiSettings from './ui/Admin/AiSettings'
import SeasonSetup from './ui/Admin/SeasonSetup'
import Button from './ui/common/Button'
import { buttonClass } from './ui/common/buttonClass'
import { PipelineSkeleton } from './ui/common/Loading'
import { SelectField } from './ui/common/fields'

function RequireAdmin() {
  const { member } = useCurrentMember()
  return member?.role === 'admin' ? <Outlet /> : <Navigate to="/" replace />
}

function Layout() {
  const { member, user } = useCurrentMember()
  const { data: seasons } = useSeasons()
  const { sid } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // The pipeline lives at / (active season) and /s/:sid.
  const onPipeline = pathname === '/' || /^\/s\/[^/]+\/?$/.test(pathname)
  const current = sid ?? seasons.find((s) => s.status === 'active')?.id ?? ''
  // The current section stays visible: NavLink sets aria-current="page".
  const link = 'inline-flex min-h-8 items-center rounded-md px-2.5 text-sm text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-slate-100 aria-[current=page]:font-semibold aria-[current=page]:text-slate-900'
  return (
    <>
      <nav className="flex flex-wrap items-center gap-2 border-b bg-white px-4 py-2">
        <SelectField
          aria-label="Temporada" value={current} onChange={(e) => navigate(`/s/${e.target.value}`)}
          size="md"
        >
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </SelectField>
        <Link to={current ? `/s/${current}` : '/'} aria-current={onPipeline ? 'page' : undefined} className={link}>Pipeline</Link>
        {current && <NavLink to={`/s/${current}/groups`} className={link}>Grupos</NavLink>}
        <NavLink to="/settings/ai" className={link}>IA</NavLink>
        {member?.role === 'admin' && (
          <>
            <NavLink to="/admin/members" className={link}>Membros</NavLink>
            <NavLink to="/admin/seasons" className={link}>Temporadas</NavLink>
          </>
        )}
        <span className="ml-auto flex items-center gap-2 text-sm text-slate-600">
          <span className="hidden sm:inline">{user?.email}</span>
          <Button size="sm" onClick={() => void signOut(auth)}>Sair</Button>
        </span>
      </nav>
      <main className="mx-auto max-w-5xl p-4"><Outlet /></main>
    </>
  )
}

function Home() {
  const { data: seasons, loading } = useSeasons()
  if (loading) return <PipelineSkeleton />
  const active = seasons.find((s) => s.status === 'active') // seasons are ordered newest first
  if (!active) {
    return (
      <div className="rounded-md border border-dashed bg-white p-6 text-center">
        <p className="mb-3">Nenhuma temporada ativa.</p>
        <Link className={buttonClass('primary')} to="/admin/seasons">Criar temporada</Link>
      </div>
    )
  }
  return <Pipeline sid={active.id} />
}

function SeasonPipeline() {
  const { sid } = useParams()
  return sid ? <Pipeline sid={sid} /> : null
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="s/:sid" element={<SeasonPipeline />} />
        <Route path="s/:sid/step/:stepId" element={<StepPage />} />
        <Route path="s/:sid/groups" element={<Groups />} />
        <Route path="settings/ai" element={<AiSettings />} />
        <Route element={<RequireAdmin />}>
          <Route path="admin/members" element={<Members />} />
          <Route path="admin/seasons" element={<Seasons />} />
          <Route path="s/:sid/setup" element={<SeasonSetup />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
