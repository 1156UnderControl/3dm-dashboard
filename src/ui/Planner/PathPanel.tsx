import type { FieldSize } from '../../planner/field'
import { addPoint as appendPoint, deletePoint, handleOf, movePoint, pathLength, setHandleLength, setTangent, type PathData, type Waypoint } from '../../planner/path'
import type { Item } from '../../threedm/types'
import Button from '../common/Button'
import { SelectField } from '../common/fields'
import { fmt } from '../../planner/format'
import { NumberDraft, TextDraft } from './drafts'

/** The selected path's settings and the selected point, typed in meters (also the keyboard way to edit). */
export default function PathPanel({ path, field, autos, selected, readOnly, onSelect, onPatch, onDownload, onDelete }: {
  path: PathData
  field: FieldSize
  autos: Item[]
  selected: number | null
  readOnly: boolean
  onSelect: (i: number | null) => void
  onPatch: (patch: Record<string, unknown>) => void
  onDownload: () => void
  onDelete: () => void
}) {
  const pts = path.pontos
  const p = selected !== null ? pts[selected] : undefined
  const h = selected !== null && p ? handleOf(pts, selected) : undefined
  const round = (n: number, d = 1000) => Math.round(n * d) / d
  const setPoints = (next: Waypoint[]) => onPatch({ pontos: next })
  const addPoint = () => {
    // One meter ahead of the last point, kept half a meter inside the field.
    const last = pts[pts.length - 1]
    const x = last ? Math.min(Math.max(last.x + 1, 0.5), field.comprimento_m - 0.5) : 2
    const y = last ? Math.min(Math.max(last.y, 0.5), field.largura_m - 0.5) : 2
    setPoints(appendPoint(pts, { x, y }))
    onSelect(pts.length)
  }
  return (
    <div className="space-y-3">
      <TextDraft label="Nome do trajeto" value={path.nome} disabled={readOnly} onCommit={(nome) => onPatch({ nome })} />
      <SelectField label="Autônomo" size="sm" disabled={readOnly} value={path.autoId ?? ''}
        onChange={(e) => onPatch({ autoId: e.target.value || null })}>
        <option value="">—</option>
        {autos.map((a) => <option key={a.id} value={a.id}>{String(a.data.nome ?? '') || 'Sem nome'}</option>)}
      </SelectField>
      <div className="grid grid-cols-2 gap-2">
        <NumberDraft label="Rotação inicial (°)" value={path.rot_inicial} disabled={readOnly} onCommit={(v) => onPatch({ rot_inicial: v ?? 0 })} />
        <NumberDraft label="Rotação final (°)" value={path.rot_final} disabled={readOnly} onCommit={(v) => onPatch({ rot_final: v ?? 0 })} />
        <NumberDraft label="Vel. máx. (m/s)" value={path.vel_max} disabled={readOnly} onCommit={(v) => onPatch({ vel_max: v })} />
        <NumberDraft label="Acel. máx. (m/s²)" value={path.acel_max} disabled={readOnly} onCommit={(v) => onPatch({ acel_max: v })} />
      </div>
      <p className="text-sm tabular-nums text-label-2">Comprimento: {fmt(pathLength(pts))} m · {pts.length} {pts.length === 1 ? 'ponto' : 'pontos'}</p>

      <div className="space-y-2 border-t border-black/5 pt-3">
        <div className="text-[13px] font-semibold text-label-2">Pontos</div>
        {pts.length === 0 && <p className="text-xs text-label-2">{readOnly ? 'Nenhum ponto.' : 'Clique na quadra para adicionar o primeiro ponto.'}</p>}
        <div className="flex flex-wrap gap-1" role="group" aria-label="Pontos do trajeto">
          {pts.map((_, i) => (
            <Button key={i} size="sm" variant={i === selected ? 'tinted' : 'plain'} aria-pressed={i === selected} onClick={() => onSelect(i)}>
              Ponto {i + 1}
            </Button>
          ))}
          {!readOnly && <Button size="sm" variant="plain" onClick={addPoint}>+ Ponto</Button>}
        </div>
        {p && selected !== null && (
          <div className="grid grid-cols-2 items-end gap-2">
            <NumberDraft key={`x${selected}`} label="X (m)" value={Math.round(p.x * 1000) / 1000} disabled={readOnly}
              onCommit={(v) => v !== null && setPoints(movePoint(pts, selected, { x: v, y: p.y }))} />
            <NumberDraft key={`y${selected}`} label="Y (m)" value={Math.round(p.y * 1000) / 1000} disabled={readOnly}
              onCommit={(v) => v !== null && setPoints(movePoint(pts, selected, { x: p.x, y: v }))} />
            {h && pts.length > 1 && (
              <>
                <NumberDraft key={`d${selected}`} label="Direção (°)" value={round(h.angle, 10)} disabled={readOnly}
                  hint="Para onde a curva sai do ponto"
                  onCommit={(v) => v !== null && setPoints(setTangent(pts, selected, v))} />
                <div />
                {selected > 0 && (
                  <NumberDraft key={`hp${selected}`} label="Alça anterior (m)" value={round(h.prev)} disabled={readOnly}
                    onCommit={(v) => v !== null && setPoints(setHandleLength(pts, selected, 'prev', v))} />
                )}
                {selected < pts.length - 1 && (
                  <NumberDraft key={`hn${selected}`} label="Alça seguinte (m)" value={round(h.next)} disabled={readOnly}
                    onCommit={(v) => v !== null && setPoints(setHandleLength(pts, selected, 'next', v))} />
                )}
              </>
            )}
            {!readOnly && (
              <Button size="sm" variant="destructive" className="col-span-2 justify-self-start"
                onClick={() => { setPoints(deletePoint(pts, selected)); onSelect(null) }}>Excluir ponto</Button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-black/5 pt-3">
        <Button size="sm" disabled={pts.length < 2} onClick={onDownload}>Baixar .path</Button>
        {!readOnly && <Button size="sm" variant="destructive" onClick={onDelete}>Excluir trajeto</Button>}
      </div>
      <p className="text-xs text-label-2">O arquivo .path vai em <code>src/main/deploy/pathplanner/paths</code> do código do robô.</p>
    </div>
  )
}
