import { useState } from 'react'
import { calibrationFromScale, FIELD_PRESETS, type Calibration, type FieldSize } from '../../planner/field'
import Button from '../common/Button'
import { checkboxClass } from '../common/fieldClass'
import { SelectField } from '../common/fields'
import { NumberDraft } from './drafts'

const uploadBox = 'flex h-40 w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-black/20 text-sm text-label-2 hover:bg-fill focus-within:outline-2 focus-within:outline-brand'

/**
 * Field image and its metric calibration: the field size (presets for recent games), then either two clicks on
 * the field corners or PathPlanner's numbers (pixels per meter of the original image and the margin around the field).
 */
export default function FieldSetup({ hasImage, field, calib, orig, readOnly, calibrating, grid, onUpload, onField, onStartCalibration, onCancelCalibration, onGrid }: {
  hasImage: boolean
  field: FieldSize
  calib: Calibration | null
  /** Original image size, in pixels. */
  orig: { w: number; h: number }
  readOnly: boolean
  calibrating: boolean
  grid: boolean
  onUpload: (file: File) => void
  onField: (patch: Partial<FieldSize> & { calib?: Calibration | null }) => void
  onStartCalibration: () => void
  onCancelCalibration: () => void
  onGrid: (on: boolean) => void
}) {
  const [numeric, setNumeric] = useState(false)
  const [ppm, setPpm] = useState<number | null>(null)
  const [margin, setMargin] = useState<number | null>(null)
  const upload = (label: string, className: string, text: string) => (
    <label className={className}>
      <input type="file" accept="image/*" aria-label={label} className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = '' }} />
      {text}
    </label>
  )
  if (!hasImage) {
    return readOnly
      ? <p className="text-sm text-label-2">Nenhuma imagem da quadra.</p>
      : upload('Enviar imagem da quadra (vista de cima)', uploadBox, 'Enviar imagem da quadra (vista de cima)')
  }
  const preset = FIELD_PRESETS.find((p) => p.comprimento_m === field.comprimento_m && p.largura_m === field.largura_m)?.key ?? 'custom'
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <SelectField label="Quadra" size="sm" disabled={readOnly} value={preset}
            onChange={(e) => { const p = FIELD_PRESETS.find((x) => x.key === e.target.value); if (p) onField({ comprimento_m: p.comprimento_m, largura_m: p.largura_m }) }}>
            {FIELD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            <option value="custom">Personalizada</option>
          </SelectField>
        </div>
        <div className="w-32"><NumberDraft label="Comprimento (m)" value={field.comprimento_m} disabled={readOnly} onCommit={(v) => v && v > 0 && onField({ comprimento_m: v })} /></div>
        <div className="w-32"><NumberDraft label="Largura (m)" value={field.largura_m} disabled={readOnly} onCommit={(v) => v && v > 0 && onField({ largura_m: v })} /></div>
        <span className={`pb-1.5 text-xs font-medium ${calib ? 'text-[#248a3d]' : 'text-danger'}`}>{calib ? '✓ Calibrada' : 'Não calibrada'}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && (calibrating
          ? <Button size="sm" onClick={onCancelCalibration}>Cancelar calibração</Button>
          : <>
              <Button size="sm" onClick={() => { setNumeric(false); onStartCalibration() }}>Calibrar clicando nos cantos</Button>
              <Button size="sm" aria-expanded={numeric} onClick={() => setNumeric((v) => !v)}>Calibrar por números</Button>
            </>)}
        {calib && (
          <label className="inline-flex items-center gap-2 text-xs text-label-2">
            <input type="checkbox" className={checkboxClass} checked={grid} onChange={(e) => onGrid(e.target.checked)} />
            Mostrar grade de 1 m
          </label>
        )}
        {!readOnly && upload('Trocar imagem', 'ml-auto inline-flex min-h-7 cursor-pointer items-center rounded-md px-2 text-xs font-medium text-label hover:bg-black/5 focus-within:outline-2 focus-within:outline-brand', 'Trocar imagem')}
      </div>
      {numeric && !readOnly && (
        <form className="flex flex-wrap items-end gap-3 rounded-lg bg-fill p-3" onSubmit={(e) => {
          e.preventDefault()
          if (!ppm || ppm <= 0 || margin === null || margin < 0) return
          onField({ calib: calibrationFromScale(ppm, margin, field, orig.w, orig.h) })
          setNumeric(false)
        }}>
          <div className="w-36"><NumberDraft label="Pixels por metro" value={ppm} onCommit={setPpm} hint="Na imagem original" /></div>
          <div className="w-32"><NumberDraft label="Margem (m)" value={margin} onCommit={setMargin} hint="Em volta da quadra" /></div>
          <Button type="submit" size="sm" variant="primary">Aplicar calibração</Button>
          <p className="basis-full text-xs text-label-2">A imagem 2026 do PathPlanner usa 200 px/m e margem de 0,5 m. Original: {orig.w} × {orig.h} px.</p>
        </form>
      )}
    </div>
  )
}
