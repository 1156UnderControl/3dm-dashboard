import { Link, Navigate, Outlet, Route, Routes, useParams } from 'react-router'
import { useCurrentMember } from './auth/context'
import { useSeasons, useSteps } from './data/hooks'
import Pipeline from './ui/Home/PipelineContainer'
import StepPage from './ui/Step/StepPage'
import Members from './ui/Admin/Members'
import Seasons from './ui/Admin/Seasons'
import Groups from './ui/Admin/Groups'
import AiSettings from './ui/Admin/AiSettings'
import SeasonSetup from './ui/Admin/SeasonSetup'
import { buttonClass } from './ui/common/buttonClass'
import { PipelineSkeleton } from './ui/common/Loading'
import AppShell from './ui/shell/AppShell'

function RequireAdmin() {
  const { member } = useCurrentMember()
  return member?.role === 'admin' ? <Outlet /> : <Navigate to="/" replace />
}

function Layout() {
  const { member, user } = useCurrentMember()
  const { data: seasons } = useSeasons()
  const { sid } = useParams()
  const current = sid ?? seasons.find((s) => s.status === 'active')?.id ?? ''
  const { data: steps } = useSteps(current || undefined)
  return (
    <AppShell sid={current} seasons={seasons} steps={steps} isAdmin={member?.role === 'admin'} email={user?.email}>
      <Outlet />
    </AppShell>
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
