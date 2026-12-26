import { useState } from 'react'
import type { PathData } from '../../planner/path'
import { compareModules } from '../../planner/profile'
import { moduleOf } from '../../planner/store'
import { MODULE_PRESETS, MOTORS, type RobotConfig } from '../../planner/swerve'
import type { Item } from '../../threedm/types'
import AddButton from '../common/AddButton'
import Button from '../common/Button'
import { SelectField } from '../common/fields'
import { fmt } from '../../planner/format'
import { NumberDraft, TextDraft } from './drafts'

const th = 'px-2 py-1.5 text-left text-xs font-semibold text-label-2'
const td = 'px-2 py-1.5 align-middle'

/**
 * The robot, the swerve modules the team can use, and how long each one takes on each path and on each auto
 * (the sum of its paths). The fastest time per column is marked.
 */
export default function ModuleTable({ robot, robotIsDefault, onRobotReset, modules, paths, autos, readOnly, onRobot, onAdd, onPatch, onDelete }: {
  robot: RobotConfig
  /** No robot item yet: the defaults apply. */
  robotIsDefault: boolean
  onRobotReset: () => void
  modules: Item[]
  paths: { item: Item; data: PathData }[]
  autos: Item[]
  readOnly: boolean
  onRobot: (patch: Partial<RobotConfig>) => void
  onAdd: () => void
  onPatch: (item: Item, patch: Record<string, unknown>) => void
  onDelete: (item: Item) => void
}) {
  const [tuning, setTuning] = useState(false)
  const rows = compareModules(paths.map((p) => p.data), modules.map(moduleOf), robot)
  const linked = autos.filter((a) => paths.some((p) => p.data.autoId === a.id))
  const columns = [
    ...paths.map((p, k) => ({ key: p.item.id, label: p.data.nome || 'Trajeto', time: (times: (number | null)[]) => times[k] })),
    ...linked.map((a) => ({
      key: a.id, label: String(a.data.nome ?? '') || 'Autônomo',
      time: (times: (number | null)[]) => {
        const mine = paths.map((p, k) => (p.data.autoId === a.id ? times[k] : 0))
        return mine.some((t) => t === null) ? null : mine.reduce<number>((s, t) => s + (t ?? 0), 0)
      },
    })),
  ]
  const best = columns.map((c) => Math.min(...rows.map((r) => c.time(r.times) ?? Infinity)))
  const robotField = (key: keyof RobotConfig, label: string, hint?: string) => (
    <div className="w-32"><NumberDraft label={label} hint={hint} value={robot[key]} disabled={readOnly} onCommit={(v) => {
      if (v === null || v <= 0) return
      // Efficiency typed as a percentage (85) means 0.85.
      onRobot({ [key]: key === 'eficiencia' && v > 1 && v <= 100 ? v / 100 : v })
    }} /></div>
  )

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-[15px] font-semibold">Robô</h3>
          <span className="text-sm tabular-nums text-label-2">
            {fmt(robot.massa_kg, 0)} kg · {fmt(robot.largura_m)} × {fmt(robot.comprimento_m)} m{robotIsDefault ? ' (padrão)' : ''}
          </span>
          <Button size="sm" variant="plain" aria-expanded={tuning} onClick={() => setTuning((v) => !v)}>Ajustar robô</Button>
        </div>
        {tuning && (
        <div className="mt-2 flex flex-wrap items-start gap-3">
          {robotField('massa_kg', 'Massa (kg)', 'Com bateria e bumpers')}
          {robotField('largura_m', 'Largura (m)', 'Com bumpers')}
          {robotField('comprimento_m', 'Comprimento (m)', 'Com bumpers')}
          {robotField('cof', 'Atrito da roda', 'Ex.: 1,2')}
          {robotField('corrente_a', 'Limite de corrente (A)', 'Por motor')}
          {robotField('eficiencia', 'Eficiência', 'De 0 a 1 (ex.: 0,9)')}
          {!robotIsDefault && !readOnly && <Button size="sm" variant="plain" className="mt-6" onClick={onRobotReset}>Restaurar padrão</Button>}
        </div>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold">Módulos Swerve</h3>
          {!readOnly && <AddButton label="Módulo" onClick={onAdd} />}
        </div>
        {modules.length === 0 ? <p className="text-sm text-label-2">Adicione os módulos que a equipe pode usar (ex.: MK4i L2 e MK4i L3) para comparar.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead><tr className="border-b border-black/10">
                <th className={th}>Nome</th><th className={th}>Módulo</th><th className={th}>Motor</th><th className={th}>Redução</th><th className={th}>Roda (pol)</th><th className="w-8" />
              </tr></thead>
              <tbody>
                {modules.map((m) => {
                  const d = moduleOf(m)
                  const name = d.nome || 'Módulo'
                  return (
                    <tr key={m.id} className="border-b border-black/5">
                      <td className={td}><TextDraft hideLabel label={`Nome de ${name}`} value={d.nome} disabled={readOnly} onCommit={(nome) => onPatch(m, { nome })} /></td>
                      <td className={td}>
                        <SelectField aria-label={`Módulo de ${name}`} size="sm" disabled={readOnly} value={String(m.data.preset ?? 'custom')}
                          onChange={(e) => {
                            const p = MODULE_PRESETS.find((x) => x.key === e.target.value)
                            onPatch(m, p ? { preset: p.key, reducao: p.reducao, nome: p.label.replace(/ \(.*\)$/, '') } : { preset: 'custom' })
                          }}>
                          {MODULE_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                          <option value="custom">Personalizado</option>
                        </SelectField>
                      </td>
                      <td className={td}>
                        <SelectField aria-label={`Motor de ${name}`} size="sm" disabled={readOnly} value={d.motor} onChange={(e) => onPatch(m, { motor: e.target.value })}>
                          {!MOTORS.some((x) => x.key === d.motor) && <option value={d.motor}>—</option>}
                          {MOTORS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                        </SelectField>
                      </td>
                      <td className={`${td} w-24`}><NumberDraft hideLabel label={`Redução de ${name}`} value={d.reducao} disabled={readOnly} onCommit={(v) => onPatch(m, { reducao: v, preset: 'custom' })} /></td>
                      <td className={`${td} w-24`}><NumberDraft hideLabel label={`Roda de ${name}`} value={d.roda_pol} disabled={readOnly} onCommit={(v) => onPatch(m, { roda_pol: v })} /></td>
                      <td className={td}>{!readOnly && <Button size="icon" variant="destructive" aria-label={`Excluir ${name}`} onClick={() => onDelete(m)}>×</Button>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modules.length > 0 && (
        <div>
          <h3 className="mb-1 text-[15px] font-semibold">Comparação</h3>
          <p className="mb-2 text-xs text-label-2">Estimativa saindo e chegando parado, com a curva de torque do motor, o limite de corrente e o atrito; não conta o tempo de girar o robô.</p>
          <div className="overflow-x-auto">
            <table aria-label="Comparação dos módulos" className="w-full text-sm tabular-nums">
              <thead><tr className="border-b border-black/10">
                <th className={th}>Módulo</th><th className={th}>Vel. livre (m/s)</th><th className={th}>Vel. real (m/s)</th><th className={th}>Acel. máx. (m/s²)</th>
                {columns.map((c) => <th key={c.key} className={th}>{c.label} (s)</th>)}
              </tr></thead>
              <tbody>
                {rows.map((r, k) => (
                  <tr key={modules[k].id} className="border-b border-black/5">
                    <td className={`${td} font-medium`}>{r.module.nome || '—'}</td>
                    <td className={td}>{r.limits ? fmt(r.limits.freeSpeed) : '—'}</td>
                    <td className={td}>{r.limits ? fmt(r.limits.maxSpeed) : '—'}</td>
                    <td className={td}>{r.limits ? fmt(r.limits.maxAccel, 1) : '—'}</td>
                    {columns.map((c, j) => {
                      const t = c.time(r.times)
                      const fastest = t !== null && columns.length > 0 && rows.length > 1 && t === best[j]
                      return (
                        <td key={c.key} className={`${td} ${fastest ? 'font-semibold text-[#248a3d]' : ''}`}>
                          {t === null ? '—' : fmt(t)}{fastest && <span className="sr-only"> (mais rápido)</span>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
