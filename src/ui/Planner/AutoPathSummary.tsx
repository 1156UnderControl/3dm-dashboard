import { fmt } from '../../planner/format'
import { pathLength } from '../../planner/path'
import { compareModules } from '../../planner/profile'
import { fieldOf, moduleOf, pathOf, plannerState, robotOf } from '../../planner/store'
import { DEFAULT_MODULE } from '../../planner/swerve'
import type { Item } from '../../threedm/types'
import Button from '../common/Button'
import FieldCanvas from './FieldCanvas'

/**
 * The bottom of a 1.6 auto card: its paths drawn on the field, their length and the best estimated time (with the
 * team's fastest module, or the default one while none is listed), and a button to open them in the planner.
 */
export default function AutoPathSummary({ auto, items, mode, readOnly, onOpen }: {
  auto: Item; items: Item[]; mode: 'work' | 'present'; readOnly: boolean; onOpen: (autoId: string) => void
}) {
  const st = plannerState(items)
  const paths = st.paths.map(pathOf).filter((p) => p.autoId === auto.id)
  const name = String(auto.data.nome ?? '') || 'autônomo'
  if (!paths.length) {
    if (readOnly || mode === 'present') return null
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/5 pt-3">
        <span className="text-xs text-label-2">Sem trajeto.</span>
        <Button size="sm" variant="tinted" aria-label={`Desenhar trajeto de ${name}`} onClick={() => onOpen(auto.id)}>Desenhar trajeto</Button>
      </div>
    )
  }
  const field = fieldOf(st.fieldmap)
  const modules = st.modules.length ? st.modules.map(moduleOf) : [DEFAULT_MODULE]
  const totals = compareModules(paths, modules, robotOf(st.robot))
    .map((r) => ({ nome: r.module.nome, t: r.times.some((t) => t === null) ? null : r.times.reduce<number>((s, t) => s + (t ?? 0), 0) }))
    .filter((r): r is { nome: string; t: number } => r.t !== null && r.t > 0)
    .sort((a, b) => a.t - b.t)
  const length = paths.reduce((s, p) => s + pathLength(p.pontos), 0)
  const image = st.fieldimg && field.calib && {
    src: String(st.fieldimg.data.imagem ?? ''), w: Number(st.fieldimg.data.img_w) || 1600, h: Number(st.fieldimg.data.img_h) || 800,
  }
  return (
    <div className="mt-3 space-y-2 border-t border-black/5 pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-medium text-slate-500">Trajeto</span>
        <span className="font-medium">{paths.map((p) => p.nome || 'Trajeto').join(' · ')}</span>
        <span className="text-xs tabular-nums text-label-2">
          {fmt(length)} m{totals[0] ? ` · ≈ ${fmt(totals[0].t)} s com ${totals[0].nome}` : ''}
        </span>
        {mode === 'work' && (
          <Button size="sm" variant="tinted" className="ml-auto" aria-label={`${readOnly ? 'Ver' : 'Editar'} trajeto de ${name}`} onClick={() => onOpen(auto.id)}>
            {readOnly ? 'Ver trajeto' : 'Editar trajeto'}
          </Button>
        )}
      </div>
      {image && (
        <div className={mode === 'present' ? 'max-w-xl' : 'max-w-sm'}>
          <FieldCanvas image={image} field={field} calib={field.calib} grid={false} calibrating={false} onCorner={() => {}}
            path={paths[0]} others={paths.slice(1)} robot={robotOf(st.robot)} selected={null} onSelect={() => {}} />
        </div>
      )}
    </div>
  )
}
