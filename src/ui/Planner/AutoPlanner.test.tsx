import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: { fake: true }, rtdb: {} }))
vi.mock('../../data/items', () => ({
  createItem: vi.fn(() => Promise.resolve('new')), updateItem: vi.fn(() => Promise.resolve()), deleteItem: vi.fn(() => Promise.resolve()),
}))
vi.mock('../../planner/image', () => ({
  loadFieldImage: vi.fn(() => Promise.resolve({ imagem: 'data:image/webp;base64,AA', img_w: 2400, img_h: 1241, orig_w: 3508, orig_h: 1814 })),
}))

import { createItem, deleteItem, updateItem } from '../../data/items'
import type { Item } from '../../threedm/types'
import AutoPlanner from './AutoPlanner'

const mk = (id: string, kind: string, data: Record<string, unknown>, order = 1): Item => ({
  id, stepId: '1.6', kind, data, origin: 'human', state: 'active', order, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const img = mk('img', 'fieldimg', { imagem: 'data:image/png;base64,AA', img_w: 1000, img_h: 500, orig_w: 3508, orig_h: 1814 })
const calibrated = mk('fm', 'fieldmap', { comprimento_m: 16, largura_m: 8, calib: { ax: 0, ay: 1, bx: 1, by: 0 } })
const uncalibrated = mk('fm', 'fieldmap', { comprimento_m: 16, largura_m: 8, calib: null })
const path = mk('p1', 'path', { nome: 'Saída', pontos: [{ x: 2, y: 2 }, { x: 6, y: 2 }], rot_inicial: 0, rot_final: 0 })
const auto = mk('a1', 'auto', { nome: 'Dois do meio' })

const renderPlanner = (items: Item[], readOnly = false) =>
  render(<AutoPlanner sid="s1" items={items} by="me@x" readOnly={readOnly} />)
/** The field canvas, 1000×500 on screen. */
function canvas() {
  const svg = screen.getByTestId('field-canvas')
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => ({}) })
  return svg
}
const lastPatch = () => vi.mocked(updateItem).mock.calls.at(-1)![4] as Record<string, unknown>

beforeEach(() => vi.clearAllMocks())

describe('AutoPlanner · field', () => {
  it('without an image asks for one and saves it, compressed, as its own item', async () => {
    renderPlanner([])
    const input = screen.getByLabelText('Enviar imagem da quadra (vista de cima)')
    await userEvent.upload(input, new File(['x'], 'field.png', { type: 'image/png' }))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', {
      stepId: '1.6', kind: 'fieldimg', data: { imagem: 'data:image/webp;base64,AA', img_w: 2400, img_h: 1241, orig_w: 3508, orig_h: 1814 },
    })
  })

  it('with an image but no calibration, asks to calibrate instead of drawing', () => {
    renderPlanner([img, uncalibrated, path])
    expect(screen.getByText('Calibre a imagem da quadra para desenhar trajetos.')).toBeInTheDocument()
    expect(screen.queryByTestId('anchor-0')).not.toBeInTheDocument()
  })

  it('calibrates by clicking the two corners', async () => {
    renderPlanner([img])
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar clicando nos cantos' }))
    expect(screen.getByRole('status')).toHaveTextContent('Clique no canto do lado azul, embaixo à esquerda')
    const svg = canvas()
    fireEvent.click(svg, { clientX: 100, clientY: 450 })
    expect(screen.getByRole('status')).toHaveTextContent('Clique no canto do lado vermelho, em cima à direita')
    fireEvent.click(svg, { clientX: 900, clientY: 50 })
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', expect.objectContaining({
      kind: 'fieldmap', data: expect.objectContaining({ calib: { ax: 0.1, ay: 0.9, bx: 0.9, by: 0.1 } }),
    }))
  })

  it('refuses corners on the same row', async () => {
    renderPlanner([img])
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar clicando nos cantos' }))
    const svg = canvas()
    fireEvent.click(svg, { clientX: 100, clientY: 250 })
    fireEvent.click(svg, { clientX: 900, clientY: 252 })
    expect(screen.getByRole('alert')).toHaveTextContent('diferentes')
    expect(createItem).not.toHaveBeenCalled()
  })

  it("calibrates by numbers (PathPlanner's pixels per meter and margin)", async () => {
    renderPlanner([img, uncalibrated])
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar por números' }))
    await userEvent.type(screen.getByLabelText('Pixels por metro'), '200')
    await userEvent.type(screen.getByLabelText('Margem (m)'), '0.5')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar calibração' }))
    const calib = lastPatch().calib as Record<string, number>
    expect(calib.ax).toBeCloseTo(100 / 3508, 6)
    expect(calib.ay).toBeCloseTo(1714 / 1814, 6)
  })

  it('numeric calibration submits with Enter', async () => {
    renderPlanner([img, uncalibrated])
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar por números' }))
    await userEvent.type(screen.getByLabelText('Pixels por metro'), '200')
    await userEvent.type(screen.getByLabelText('Margem (m)'), '0.5{Enter}')
    expect((lastPatch().calib as Record<string, number>).ax).toBeCloseTo(100 / 3508, 6)
  })

  it('changing the field size after calibrating asks and clears the calibration', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPlanner([img, calibrated])
    await userEvent.selectOptions(screen.getByLabelText('Quadra'), '2025')
    expect(confirm).toHaveBeenCalled()
    expect(lastPatch()).toEqual({ comprimento_m: 17.548, largura_m: 8.052, calib: null })
  })

  it('Esc cancels the calibration', async () => {
    renderPlanner([img])
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar clicando nos cantos' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('a new image during a calibration stops it', async () => {
    renderPlanner([img])
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar clicando nos cantos' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar calibração' }))
    await userEvent.click(screen.getByRole('button', { name: 'Calibrar clicando nos cantos' }))
    fireEvent.click(canvas(), { clientX: 100, clientY: 450 })
    await userEvent.upload(screen.getByLabelText('Trocar imagem'), new File(['x'], 'f.png', { type: 'image/png' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('removes duplicate single items, keeping the oldest and the fields only the copy had', () => {
    const dup = mk('fm2', 'fieldmap', { comprimento_m: 16, largura_m: 8, calib: { ax: 0, ay: 1, bx: 1, by: 0 } }, 5)
    const oldest = mk('fm', 'fieldmap', { comprimento_m: 16, largura_m: 8 }, 1)
    renderPlanner([img, oldest, dup])
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', oldest, { calib: { ax: 0, ay: 1, bx: 1, by: 0 } })
    expect(deleteItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', dup, 'Cópia duplicada')
  })

  it('read-only seasons leave duplicates alone', () => {
    renderPlanner([img, mk('fm', 'fieldmap', {}, 1), mk('fm2', 'fieldmap', {}, 5)], true)
    expect(deleteItem).not.toHaveBeenCalled()
  })

  it('a new image clears the calibration', async () => {
    renderPlanner([img, calibrated])
    await userEvent.upload(screen.getByLabelText('Trocar imagem'), new File(['x'], 'f.png', { type: 'image/png' }))
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', img, expect.objectContaining({ img_w: 2400 }))
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', calibrated, { calib: null })
  })
})

describe('AutoPlanner · paths', () => {
  it('adds a path', async () => {
    renderPlanner([img, calibrated])
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar trajeto' }))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', {
      stepId: '1.6', kind: 'path', data: { nome: 'Trajeto 1', pontos: [], rot_inicial: 0, rot_final: 0 },
    })
  })

  it('a click on the field adds a point there, in meters', () => {
    renderPlanner([img, calibrated, path])
    fireEvent.click(canvas(), { clientX: 500, clientY: 125 })
    expect(updateItem).toHaveBeenCalledTimes(1)
    const pts = lastPatch().pontos as { x: number; y: number }[]
    expect(pts).toHaveLength(3)
    expect(pts[2].x).toBeCloseTo(8, 6)
    expect(pts[2].y).toBeCloseTo(6, 6)
    expect(pts[1]).toEqual({ x: 6, y: 2 })
  })

  it('dragging a point saves once, when released', () => {
    renderPlanner([img, calibrated, path])
    const svg = canvas()
    fireEvent.pointerDown(screen.getByTestId('anchor-0'), { clientX: 125, clientY: 375, pointerId: 1 })
    for (const x of [150, 200, 250]) fireEvent.pointerMove(svg, { clientX: x, clientY: 375, pointerId: 1 })
    expect(updateItem).not.toHaveBeenCalled()
    fireEvent.pointerUp(svg, { clientX: 250, clientY: 375, pointerId: 1 })
    fireEvent.click(svg, { clientX: 250, clientY: 375 })
    expect(updateItem).toHaveBeenCalledTimes(1)
    const pts = lastPatch().pontos as { x: number; y: number }[]
    expect(pts).toHaveLength(2)
    expect(pts[0].x).toBeCloseTo(4, 6)
  })

  it('clicking a point selects it and adds nothing', () => {
    renderPlanner([img, calibrated, path])
    const svg = canvas()
    fireEvent.pointerDown(screen.getByTestId('anchor-1'), { clientX: 375, clientY: 375, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: 375, clientY: 375, pointerId: 1 })
    fireEvent.click(svg, { clientX: 375, clientY: 375 })
    expect(updateItem).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Ponto 2' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a tiny movement while pressing a point does not move it', () => {
    renderPlanner([img, calibrated, path])
    const svg = canvas()
    fireEvent.pointerDown(screen.getByTestId('anchor-0'), { clientX: 125, clientY: 375, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 127, clientY: 376, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: 127, clientY: 376, pointerId: 1 })
    expect(updateItem).not.toHaveBeenCalled()
  })

  it('after a touch drag (no click follows), the next tap still adds a point', () => {
    renderPlanner([img, calibrated, path])
    const svg = canvas()
    fireEvent.pointerDown(screen.getByTestId('anchor-0'), { clientX: 125, clientY: 375, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 200, clientY: 375, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: 200, clientY: 375, pointerId: 1 })
    expect(updateItem).toHaveBeenCalledTimes(1)
    fireEvent.pointerDown(svg, { clientX: 500, clientY: 125, pointerId: 2 })
    fireEvent.click(svg, { clientX: 500, clientY: 125 })
    expect(updateItem).toHaveBeenCalledTimes(2)
    expect(lastPatch().pontos).toHaveLength(3)
  })

  it('a cancelled drag saves nothing', () => {
    renderPlanner([img, calibrated, path])
    const svg = canvas()
    fireEvent.pointerDown(screen.getByTestId('anchor-0'), { clientX: 125, clientY: 375, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 300, clientY: 375, pointerId: 1 })
    fireEvent.pointerCancel(svg, { pointerId: 1 })
    expect(updateItem).not.toHaveBeenCalled()
  })

  it('+ Ponto adds a point inside the field', async () => {
    renderPlanner([img, calibrated, { ...path, data: { ...path.data, pontos: [{ x: 2, y: 2 }, { x: 15.8, y: 2, px: 15, py: 2 }] } }])
    await userEvent.click(screen.getByRole('button', { name: '+ Ponto' }))
    const pts = lastPatch().pontos as { x: number; px?: number }[]
    expect(pts).toHaveLength(3)
    expect(pts[2].x).toBeLessThanOrEqual(16)
    expect(pts[1].px).toBeUndefined()
  })

  it('an empty path shows — instead of 0 s', () => {
    const l2 = mk('m1', 'module', { nome: 'MK4 L2', preset: 'mk4-l2', motor: 'krakenX60', reducao: 6.75, roda_pol: 4 })
    renderPlanner([img, calibrated, { ...path, data: { ...path.data, pontos: [] } }, l2])
    const rows = within(screen.getByRole('table', { name: 'Comparação dos módulos' })).getAllByRole('row')
    expect(within(rows[1]).getAllByRole('cell').at(-1)).toHaveTextContent('—')
  })

  it("the selected point's direction and handle lengths can be typed (curves without a mouse)", async () => {
    renderPlanner([img, calibrated, { ...path, data: { ...path.data, pontos: [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 10, y: 2 }] } }])
    await userEvent.click(screen.getByRole('button', { name: 'Ponto 2' }))
    const dir = screen.getByLabelText('Direção (°)')
    expect(dir).toHaveValue(0)
    await userEvent.clear(dir)
    await userEvent.type(dir, '45')
    await userEvent.tab()
    const p = (lastPatch().pontos as { x: number; y: number; nx: number; ny: number }[])[1]
    expect(Math.atan2(p.ny - p.y, p.nx - p.x) * 180 / Math.PI).toBeCloseTo(45, 6)
    const next = screen.getByLabelText('Alça seguinte (m)')
    await userEvent.clear(next)
    await userEvent.type(next, '2')
    await userEvent.tab()
    const q = (lastPatch().pontos as { x: number; y: number; nx: number; ny: number }[])[1]
    expect(Math.hypot(q.nx - q.x, q.ny - q.y)).toBeCloseTo(2, 6)
  })

  it('the first point has no previous handle and the last no next one', async () => {
    renderPlanner([img, calibrated, path])
    await userEvent.click(screen.getByRole('button', { name: 'Ponto 1' }))
    expect(screen.queryByLabelText('Alça anterior (m)')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Alça seguinte (m)')).toBeInTheDocument()
  })

  it('path tabs move with the arrow keys and control the editor panel', async () => {
    const second = mk('p2', 'path', { nome: 'Volta', pontos: [], rot_inicial: 0, rot_final: 0 }, 2)
    renderPlanner([img, calibrated, path, second])
    const tabs = screen.getAllByRole('tab')
    expect(tabs[0]).toHaveAttribute('tabindex', '0')
    expect(tabs[1]).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Saída')
    tabs[0].focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Volta' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'Volta' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Volta')
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Saída' })).toHaveFocus()
  })

  it('the selected point can be typed in meters', async () => {
    renderPlanner([img, calibrated, path])
    await userEvent.click(screen.getByRole('button', { name: 'Ponto 2' }))
    const x = screen.getByLabelText('X (m)')
    await userEvent.clear(x)
    await userEvent.type(x, '7.5')
    await userEvent.tab()
    expect((lastPatch().pontos as { x: number }[])[1].x).toBe(7.5)
  })

  it('shows the length, links to an auto and clears an empty cap with null', async () => {
    renderPlanner([img, calibrated, { ...path, data: { ...path.data, vel_max: 3 } }, auto])
    expect(screen.getByText(/Comprimento: 4,00 m/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Autônomo'), 'a1')
    expect(lastPatch()).toEqual({ autoId: 'a1' })
    await userEvent.clear(screen.getByLabelText('Vel. máx. (m/s)'))
    await userEvent.tab()
    expect(lastPatch()).toEqual({ vel_max: null })
  })

  it('downloads the path for PathPlanner', async () => {
    const createObjectURL = vi.fn(() => 'blob:x')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderPlanner([img, calibrated, path], true)
    await userEvent.click(screen.getByRole('button', { name: 'Baixar .path' }))
    expect(createObjectURL).toHaveBeenCalled()
    expect((click.mock.instances[0] as unknown as HTMLAnchorElement).download).toBe('Saída.path')
  })

  it('deletes a path after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPlanner([img, calibrated, path])
    await userEvent.click(screen.getByRole('button', { name: 'Excluir trajeto' }))
    expect(deleteItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', path)
  })
})

describe('AutoPlanner · modules', () => {
  const l2 = mk('m1', 'module', { nome: 'MK4 L2', preset: 'mk4-l2', motor: 'krakenX60', reducao: 6.75, roda_pol: 4 }, 1)
  const l3 = mk('m2', 'module', { nome: 'MK4 L3', preset: 'mk4-l3', motor: 'krakenX60', reducao: 6.12, roda_pol: 4 }, 2)
  const broken = mk('m3', 'module', { nome: 'Sem redução', preset: 'custom', motor: 'krakenX60', reducao: 0, roda_pol: 4 }, 3)
  const longPath = { ...path, data: { ...path.data, pontos: [{ x: 1, y: 1 }, { x: 13, y: 1 }], autoId: 'a1' } }

  it('compares the time of each module on each path and per auto, marking the fastest', () => {
    renderPlanner([img, calibrated, longPath, auto, l2, l3, broken])
    const table = screen.getByRole('table', { name: 'Comparação dos módulos' })
    expect(within(table).getByRole('columnheader', { name: 'Saída (s)' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Dois do meio (s)' })).toBeInTheDocument()
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[1]).getAllByText('mais rápido', { exact: false }).length).toBeGreaterThan(0)
    expect(within(rows[2]).getAllByText('—').length).toBeGreaterThan(0)
  })

  it('adds a module from a preset; picking a preset fills the reduction', async () => {
    renderPlanner([img, calibrated, l2])
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar módulo' }))
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', {
      stepId: '1.6', kind: 'module', data: { nome: 'MK4i L2', preset: 'mk4i-l2', motor: 'krakenX60', reducao: 6.75, roda_pol: 4 },
    })
    await userEvent.selectOptions(screen.getByLabelText('Módulo de MK4 L2'), 'mk4-l3')
    expect(lastPatch()).toEqual({ preset: 'mk4-l3', reducao: 6.12, nome: 'MK4 L3' })
  })

  it('deleting a module asks first', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPlanner([img, calibrated, l2])
    await userEvent.click(screen.getByRole('button', { name: 'Excluir MK4 L2' }))
    expect(confirm).toHaveBeenCalled()
    expect(deleteItem).not.toHaveBeenCalled()
  })

  it('the robot starts with defaults, summarized, and its settings stay folded away', async () => {
    renderPlanner([img, calibrated])
    expect(screen.getByText(/65 kg · 0,90 × 0,90 m/)).toBeInTheDocument()
    expect(screen.getByText(/padrão/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Massa (kg)')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar robô' }))
    expect(screen.getByLabelText('Massa (kg)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restaurar padrão' })).not.toBeInTheDocument()
  })

  it('a customized robot can go back to the defaults', async () => {
    const robot = mk('r', 'robot', { massa_kg: 72, cof: 1 })
    renderPlanner([img, calibrated, robot])
    expect(screen.getByText(/72 kg/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar robô' }))
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar padrão' }))
    expect(updateItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', robot,
      { massa_kg: 65, largura_m: 0.9, comprimento_m: 0.9, cof: 1.2, corrente_a: 60, eficiencia: 0.9 })
  })

  it('efficiency typed as a percentage is stored as a fraction', async () => {
    renderPlanner([img, calibrated])
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar robô' }))
    const eff = screen.getByLabelText('Eficiência')
    await userEvent.clear(eff)
    await userEvent.type(eff, '85')
    await userEvent.tab()
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', { stepId: '1.6', kind: 'robot', data: { eficiencia: 0.85 } })
  })

  it('robot settings are saved on a robot item created on the first edit', async () => {
    renderPlanner([img, calibrated])
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar robô' }))
    const mass = screen.getByLabelText('Massa (kg)')
    await userEvent.clear(mass)
    await userEvent.type(mass, '70')
    await userEvent.tab()
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', { stepId: '1.6', kind: 'robot', data: { massa_kg: 70 } })
  })
})

describe('AutoPlanner · opened from an auto card', () => {
  it("selects the auto's path", () => {
    const second = mk('p2', 'path', { nome: 'Volta', autoId: 'a1', pontos: [], rot_inicial: 0, rot_final: 0 }, 2)
    render(<AutoPlanner sid="s1" items={[img, calibrated, path, second, auto]} by="me@x" readOnly={false} focus={{ autoId: 'a1', n: 1 }} />)
    expect(screen.getByRole('tab', { name: 'Volta' })).toHaveAttribute('aria-selected', 'true')
    expect(createItem).not.toHaveBeenCalled()
  })

  it('creates a path linked to the auto when it has none', async () => {
    render(<AutoPlanner sid="s1" items={[img, calibrated, path, auto]} by="me@x" readOnly={false} focus={{ autoId: 'a1', n: 1 }} />)
    expect(createItem).toHaveBeenCalledWith({ fake: true }, 's1', 'me@x', {
      stepId: '1.6', kind: 'path', data: { nome: 'Dois do meio', autoId: 'a1', pontos: [], rot_inicial: 0, rot_final: 0 },
    })
  })

  it('selects the new path as soon as it shows up, before the save is confirmed', () => {
    vi.mocked(createItem).mockReturnValueOnce(new Promise(() => {}))
    const props = { sid: 's1', by: 'me@x', readOnly: false, focus: { autoId: 'a1', n: 1 } }
    const { rerender } = render(<AutoPlanner {...props} items={[img, calibrated, path, auto]} />)
    const created = mk('p9', 'path', { nome: 'Dois do meio', autoId: 'a1', pontos: [], rot_inicial: 0, rot_final: 0 }, 9)
    rerender(<AutoPlanner {...props} items={[img, calibrated, path, auto, created]} />)
    expect(screen.getByRole('tab', { name: 'Dois do meio' })).toHaveAttribute('aria-selected', 'true')
  })

  it('scrolls to the paths', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<AutoPlanner sid="s1" items={[img, calibrated, path, auto]} by="me@x" readOnly={false} focus={{ autoId: 'a1', n: 1 }} />)
    await waitFor(() => expect(scroll).toHaveBeenCalled())
  })

  it('read-only seasons never create one', () => {
    render(<AutoPlanner sid="s1" items={[img, calibrated, path, auto]} by="me@x" readOnly focus={{ autoId: 'a1', n: 1 }} />)
    expect(createItem).not.toHaveBeenCalled()
  })
})

describe('AutoPlanner · read-only', () => {
  it('archived seasons only show', () => {
    renderPlanner([img, calibrated, path], true)
    expect(screen.queryByLabelText('Trocar imagem')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Adicionar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Calibrar/ })).not.toBeInTheDocument()
    fireEvent.click(canvas(), { clientX: 500, clientY: 250 })
    expect(updateItem).not.toHaveBeenCalled()
  })
})
