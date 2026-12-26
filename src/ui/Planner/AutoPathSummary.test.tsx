import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Item } from '../../threedm/types'
import AutoPathSummary from './AutoPathSummary'

const mk = (id: string, kind: string, data: Record<string, unknown>, order = 1): Item => ({
  id, stepId: '1.6', kind, data, origin: 'human', state: 'active', order, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})
const auto = mk('a1', 'auto', { nome: 'Dois do meio' })
const img = mk('img', 'fieldimg', { imagem: 'data:image/png;base64,AA', img_w: 1000, img_h: 500 })
const fm = mk('fm', 'fieldmap', { comprimento_m: 16, largura_m: 8, calib: { ax: 0, ay: 1, bx: 1, by: 0 } })
const linked = mk('p1', 'path', { nome: 'Saída', autoId: 'a1', pontos: [{ x: 1, y: 1 }, { x: 5, y: 1 }], rot_inicial: 0, rot_final: 0 })
const back = mk('p2', 'path', { nome: 'Volta', autoId: 'a1', pontos: [{ x: 5, y: 1 }, { x: 1, y: 1 }], rot_inicial: 0, rot_final: 0 }, 2)
const other = mk('p3', 'path', { nome: 'Outro', autoId: 'zz', pontos: [], rot_inicial: 0, rot_final: 0 }, 3)
const l3 = mk('m1', 'module', { nome: 'MK4i L3', motor: 'krakenX60', reducao: 6.12, roda_pol: 4 })

describe('AutoPathSummary', () => {
  it("shows the auto's paths over the field, their length and the best estimated time", async () => {
    const onOpen = vi.fn()
    render(<AutoPathSummary auto={auto} items={[auto, img, fm, linked, back, other, l3]} mode="work" readOnly={false} onOpen={onOpen} />)
    expect(screen.getByText('Saída · Volta')).toBeInTheDocument()
    expect(screen.getByText(/8,00 m/)).toBeInTheDocument()
    expect(screen.getByText(/s com MK4i L3/)).toBeInTheDocument()
    expect(screen.getByTestId('field-canvas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Editar trajeto de Dois do meio' }))
    expect(onOpen).toHaveBeenCalledWith('a1')
  })

  it('without modules, estimates with the default module', () => {
    render(<AutoPathSummary auto={auto} items={[auto, linked]} mode="work" readOnly={false} onOpen={vi.fn()} />)
    expect(screen.getByText(/s com MK4i L2/)).toBeInTheDocument()
    expect(screen.queryByTestId('field-canvas')).not.toBeInTheDocument()
  })

  it('an auto without a path offers to draw one', async () => {
    const onOpen = vi.fn()
    render(<AutoPathSummary auto={auto} items={[auto, other]} mode="work" readOnly={false} onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('button', { name: 'Desenhar trajeto de Dois do meio' }))
    expect(onOpen).toHaveBeenCalledWith('a1')
  })

  it('read-only: can still open an existing path, cannot create one', () => {
    const { unmount } = render(<AutoPathSummary auto={auto} items={[auto, linked]} mode="work" readOnly onOpen={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Ver trajeto de Dois do meio' })).toBeInTheDocument()
    unmount()
    const { container } = render(<AutoPathSummary auto={auto} items={[auto]} mode="work" readOnly onOpen={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('presentation shows the path without buttons', () => {
    render(<AutoPathSummary auto={auto} items={[auto, img, fm, linked]} mode="present" readOnly={false} onOpen={vi.fn()} />)
    expect(screen.getByTestId('field-canvas')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
