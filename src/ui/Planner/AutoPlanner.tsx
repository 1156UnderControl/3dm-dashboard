import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { db } from '../../firebase'
import { createItem, deleteItem, updateItem } from '../../data/items'
import { calibrationError } from '../../planner/field'
import { loadFieldImage } from '../../planner/image'
import { pathFileName, toPathPlannerFile } from '../../planner/pathplanner'
import { DEFAULT_MODULE, DEFAULT_ROBOT } from '../../planner/swerve'
import { clean, duplicates, fieldOf, pathOf, plannerState, PLANNER_STEP, robotOf } from '../../planner/store'
import type { Item } from '../../threedm/types'
import AddButton from '../common/AddButton'
import Button from '../common/Button'
import FieldCanvas from './FieldCanvas'
import FieldSetup from './FieldSetup'
import ModuleTable from './ModuleTable'
import PathPanel from './PathPanel'

const card = 'rounded-card bg-white p-4 shadow-card'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Step 1.6's path planner: a metric field image, autonomous paths drawn on it (exported for PathPlanner),
 * and the swerve modules compared by the time each takes on those paths.
 */
export default function AutoPlanner({ sid, items, by, readOnly, focus }: {
  sid: string; items: Item[]; by: string; readOnly: boolean
  /** Opened from an auto card: show that auto's path (created if it has none). `n` changes on every request. */
  focus?: { autoId: string; n: number } | null
}) {
  const st = plannerState(items)
  const field = fieldOf(st.fieldmap)
  const robot = robotOf(st.robot)
  const paths = st.paths.map((item) => ({ item, data: pathOf(item) }))
  const [pathId, setPathId] = useState<string | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [corner, setCorner] = useState<'a' | 'b' | null>(null)
  const [cornerA, setCornerA] = useState<{ fx: number; fy: number } | undefined>()
  const [grid, setGrid] = useState(false)
  const [error, setError] = useState('')
  // Opened from an auto card: its path, also while a new one is still saving (it shows up before the save returns).
  const [focusAuto, setFocusAuto] = useState<string | null>(null)
  const current = paths.find((p) => p.item.id === pathId)
    ?? (focusAuto ? paths.find((p) => p.data.autoId === focusAuto) : undefined) ?? paths[0]
  const pathsCard = useRef<HTMLDivElement>(null)
  const focused = useRef<number | null>(null)
  useEffect(() => {
    if (!focus || focused.current === focus.n) return
    focused.current = focus.n
    setPathId(null)
    setFocusAuto(focus.autoId)
    if (!st.paths.some((p) => p.data.autoId === focus.autoId) && !readOnly) {
      const auto = st.autos.find((a) => a.id === focus.autoId)
      void createItem(db, sid, by, { stepId: PLANNER_STEP, kind: 'path', data: {
        nome: String(auto?.data.nome ?? '') || 'Trajeto', autoId: focus.autoId, pontos: [], rot_inicial: 0, rot_final: 0,
      } }).catch(fail)
    }
    setSelected(null)
    // After this render settles (a smooth scroll gets cut short by the cards re-rendering).
    requestAnimationFrame(() => pathsCard.current?.scrollIntoView?.({ block: 'start' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])
  // Copies of a single item (two people created it at once): keep the oldest, drop the rest, once per copy.
  const cleaned = useRef(new Set<string>())
  useEffect(() => {
    if (readOnly) return
    for (const d of duplicates(items)) {
      const fresh = d.remove.filter((r) => !cleaned.current.has(r.id))
      if (!fresh.length) continue
      fresh.forEach((r) => cleaned.current.add(r.id))
      if (Object.keys(d.missing).length) void updateItem(db, sid, by, d.keep, clean(d.missing)).catch(() => {})
      for (const r of fresh) void deleteItem(db, sid, by, r, 'Cópia duplicada').catch(() => {})
    }
  }, [items, readOnly, sid, by])
  useEffect(() => {
    if (!corner) return
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setCorner(null); setCornerA(undefined) } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [corner])

  const fail = (e: unknown) => setError((e as Error).message || 'Não foi possível salvar.')
  const save = (item: Item | undefined, kind: string, patch: Record<string, unknown>) => {
    setError('')
    const data = clean(patch)
    void (item ? updateItem(db, sid, by, item, data) : createItem(db, sid, by, { stepId: PLANNER_STEP, kind, data })).catch(fail)
  }

  const upload = async (file: File) => {
    setError(''); setCorner(null); setCornerA(undefined)
    try {
      const img = await loadFieldImage(file)
      save(st.fieldimg, 'fieldimg', { ...img })
      if (st.fieldmap && field.calib) save(st.fieldmap, 'fieldmap', { calib: null })
    } catch (e) { fail(e) }
  }
  const onCorner = (fx: number, fy: number) => {
    if (corner === 'a') { setCornerA({ fx, fy }); setCorner('b'); return }
    if (!cornerA) return
    const calib = { ax: cornerA.fx, ay: cornerA.fy, bx: fx, by: fy }
    const err = calibrationError(calib)
    setCorner(null); setCornerA(undefined)
    if (err) { setError(err); return }
    save(st.fieldmap, 'fieldmap', st.fieldmap ? { calib } : { comprimento_m: field.comprimento_m, largura_m: field.largura_m, calib })
  }
  const pickPath = (id: string) => { setPathId(id); setFocusAuto(null); setSelected(null) }
  // Tabs: arrows (wrapping), Home and End move the selection and the focus.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = paths.findIndex((p) => p === current)
    const n = paths.length
    const to = e.key === 'ArrowRight' ? (k + 1) % n : e.key === 'ArrowLeft' ? (k - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0 || !n) return
    e.preventDefault()
    pickPath(paths[to].item.id)
    document.getElementById(`path-tab-${paths[to].item.id}`)?.focus()
  }
  const addPath = () => save(undefined, 'path', { nome: `Trajeto ${paths.length + 1}`, pontos: [], rot_inicial: 0, rot_final: 0 })
  const addModule = () => save(undefined, 'module', { ...DEFAULT_MODULE })

  const image = st.fieldimg && {
    src: String(st.fieldimg.data.imagem ?? ''),
    w: Number(st.fieldimg.data.img_w) || 1600,
    h: Number(st.fieldimg.data.img_h) || 800,
  }

  return (
    <section aria-labelledby="planner-title" className="mb-6 space-y-4">
      <div>
        <h2 id="planner-title" className="text-[22px] font-bold tracking-tight">Planejador de trajetos</h2>
        <p className="text-sm text-label-2">Desenhe os trajetos dos autônomos sobre a imagem da quadra, como no PathPlanner, e compare quanto tempo cada módulo Swerve leva para percorrê-los.</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-danger/10 p-2 text-sm text-danger">{error}</p>}

      <div className={`${card} space-y-4`}>
        <h3 className="text-[15px] font-semibold">Quadra</h3>
        <FieldSetup hasImage={!!image} field={field} calib={field.calib} readOnly={readOnly} calibrating={corner !== null} grid={grid}
          orig={{ w: Number(st.fieldimg?.data.orig_w) || image?.w || 0, h: Number(st.fieldimg?.data.orig_h) || image?.h || 0 }}
          onUpload={(f) => void upload(f)}
          onField={(patch) => save(st.fieldmap, 'fieldmap', st.fieldmap ? patch : { comprimento_m: field.comprimento_m, largura_m: field.largura_m, calib: field.calib, ...patch })}
          onStartCalibration={() => { setError(''); setCorner('a'); setCornerA(undefined) }}
          onCancelCalibration={() => { setCorner(null); setCornerA(undefined) }}
          onGrid={setGrid} />
        {corner && (
          <p role="status" className="rounded-lg bg-brand/10 p-2 text-sm text-brand">
            {corner === 'a' ? 'Clique no canto do lado azul, embaixo à esquerda (onde X e Y são 0).' : 'Clique no canto do lado vermelho, em cima à direita.'} Esc cancela.
          </p>
        )}
      </div>

      {image && (
        <div ref={pathsCard} className={`${card} scroll-mt-4 space-y-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-2 text-[15px] font-semibold">Trajetos</h3>
            <div role="tablist" aria-label="Trajetos" className="flex flex-wrap gap-1" onKeyDown={onTabKey}>
              {paths.map((p) => (
                <Button key={p.item.id} id={`path-tab-${p.item.id}`} role="tab" size="sm" variant={p.item.id === current?.item.id ? 'tinted' : 'plain'}
                  aria-selected={p.item.id === current?.item.id} aria-controls="path-panel" tabIndex={p.item.id === current?.item.id ? 0 : -1}
                  onClick={() => pickPath(p.item.id)}>
                  {p.data.nome || 'Trajeto'}
                </Button>
              ))}
            </div>
            {!readOnly && <span className="ml-auto"><AddButton label="Trajeto" onClick={addPath} /></span>}
          </div>
          {!field.calib && !corner && <p className="text-sm text-label-2">Calibre a imagem da quadra para desenhar trajetos.</p>}
          <div className="grid gap-4 lg:grid-cols-[1fr_17rem]" id="path-panel"
            {...(current ? { role: 'tabpanel', 'aria-labelledby': `path-tab-${current.item.id}` } : {})}>
            <FieldCanvas image={image} field={field} calib={field.calib} grid={grid} calibrating={corner !== null} pendingCorner={cornerA}
              onCorner={onCorner} path={current?.data} others={paths.filter((p) => p !== current).map((p) => p.data)} robot={robot}
              selected={selected} onSelect={setSelected}
              onPoints={readOnly || !current ? undefined : (pontos) => save(current.item, 'path', { pontos })} />
            {current ? (
              <PathPanel key={current.item.id} path={current.data} field={field} autos={st.autos} selected={selected} readOnly={readOnly}
                onSelect={setSelected} onPatch={(patch) => save(current.item, 'path', patch)}
                onDownload={() => download(pathFileName(current.data.nome), toPathPlannerFile(current.data))}
                onDelete={() => {
                  if (!window.confirm(`Excluir o trajeto "${current.data.nome || 'Trajeto'}"?`)) return
                  void deleteItem(db, sid, by, current.item).catch(fail)
                  setPathId(null); setFocusAuto(null); setSelected(null)
                }} />
            ) : <p className="text-sm text-label-2">{readOnly ? 'Nenhum trajeto.' : 'Adicione um trajeto e clique na quadra para marcar os pontos.'}</p>}
          </div>
        </div>
      )}

      <div className={card}>
        <ModuleTable robot={robot} robotIsDefault={!st.robot} onRobotReset={() => st.robot && save(st.robot, 'robot', { ...DEFAULT_ROBOT })} modules={st.modules} paths={paths} autos={st.autos} readOnly={readOnly}
          onRobot={(patch) => save(st.robot, 'robot', patch)} onAdd={addModule}
          onPatch={(item, patch) => save(item, 'module', patch)}
          onDelete={(item) => {
            if (window.confirm(`Excluir o módulo "${String(item.data.nome ?? '') || 'Módulo'}"?`)) void deleteItem(db, sid, by, item).catch(fail)
          }} />
      </div>
    </section>
  )
}
