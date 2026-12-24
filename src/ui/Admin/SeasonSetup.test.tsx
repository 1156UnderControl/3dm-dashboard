import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { Ctx } from '../../auth/context'
import { AiError } from '../../ai/provider'
import { emptyExtraction } from '../../ai/seasonSchema'
import { PDFDocument } from 'pdf-lib'
import { outlinedPdf } from '../../ai/testPdf'

const h = vi.hoisted(() => ({
  season: { id: 's26', name: 'REBUILT', year: 2026, status: 'active', createdAt: 1 } as Record<string, unknown>,
  extract: vi.fn(), createItems: vi.fn(async (_d: unknown, _s: string, _b: string, items: unknown[]) => items.length),
  updateDoc: vi.fn(async () => {}), getDocs: vi.fn(async () => ({ docs: [] as unknown[] })),
  put: vi.fn(async () => {}), get: vi.fn(async () => null), updateItem: vi.fn(async () => {}),
}))
vi.mock('../../firebase', () => ({ db: {} }))
vi.mock('../../data/hooks', () => ({ useSeason: () => ({ data: h.season, loading: false, error: null }) }))
vi.mock('../../data/config', async (orig) => ({ ...(await orig<typeof import('../../data/config')>()), useAppConfig: () => ({ aiProvider: 'anthropic', model: 'm' }) }))
vi.mock('../../ai/keys', async (orig) => ({ ...(await orig<typeof import('../../ai/keys')>()), useTeamKeys: () => ({ anthropic: 'k' }) }))
vi.mock('../../ai/extract', () => ({ extractSeason: (...a: unknown[]) => h.extract(...a) }))
vi.mock('../../ai/pdfCache', () => ({ pdfCache: { put: h.put, get: h.get } }))
vi.mock('../../data/items', () => ({ createItems: h.createItems, updateItem: h.updateItem }))
vi.mock('firebase/firestore', async (orig) => ({
  ...(await orig<typeof import('firebase/firestore')>()),
  getDocs: h.getDocs, updateDoc: h.updateDoc,
  collection: () => ({}), doc: () => ({}),
}))

import SeasonSetup from './SeasonSetup'

const renderPage = () => render(
  <Ctx.Provider value={{ user: { email: 'a@b.c' } as never, member: { email: 'a@b.c', role: 'admin' }, loading: false }}>
    <MemoryRouter initialEntries={['/s/s26/setup']}>
      <Routes><Route path="/s/:sid/setup" element={<SeasonSetup />} /></Routes>
    </MemoryRouter>
  </Ctx.Provider>)

const pickBytes = (bytes: Uint8Array) => {
  const file = new File([bytes as BlobPart], 'manual.pdf', { type: 'application/pdf' })
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.slice().buffer })
  fireEvent.change(screen.getByLabelText('Manual do jogo (PDF)'), { target: { files: [file] } })
}
const sentPages = async () => (await PDFDocument.load(h.extract.mock.calls[0][1] as Uint8Array)).getPageCount()

const pick = () => {
  const file = new File([new Uint8Array([37, 80, 68, 70])], 'manual.pdf', { type: 'application/pdf' })
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new Uint8Array([37, 80, 68, 70]).buffer })
  fireEvent.change(screen.getByLabelText('Manual do jogo (PDF)'), { target: { files: [file] } })
}

beforeEach(() => { vi.clearAllMocks(); h.season.status = 'active'; h.getDocs.mockImplementation(async () => ({ docs: [] })) })

describe('SeasonSetup', () => {
  test('extracts, previews counts per step and writes items + season model', async () => {
    h.extract.mockImplementation(async (_p: unknown, _b: unknown, onProgress: (d: number, t: number) => void) => {
      onProgress(0, 7)
      return { ...emptyExtraction(), gameName: 'REBUILT', rules: [{ key: 'G403', texto: 't', porque: 'p', penalidade: 'x', categoria: 'Gameplay' }] }
    })
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    expect(await screen.findByTestId('count-1.2')).toHaveTextContent('1')
    expect(h.put).toHaveBeenCalledWith('s26', expect.any(Uint8Array))
    fireEvent.click(screen.getByText('Adicionar ao 3DM'))
    expect(await screen.findByText('1 itens adicionados ao 3DM.')).toBeInTheDocument()
    expect(h.createItems).toHaveBeenCalledWith({}, 's26', 'a@b.c', [expect.objectContaining({ aiKey: 'rule:G403', origin: 'ai' })])
    expect(h.updateDoc).toHaveBeenCalledWith({}, { model: expect.objectContaining({ gameName: 'REBUILT' }) })
  })

  test('reading the manual shows a determinate progress bar', async () => {
    let finish: (v: unknown) => void = () => {}
    h.extract.mockImplementation(async (_p: unknown, _b: unknown, onProgress: (d: number, t: number) => void) => {
      onProgress(3, 5)
      return new Promise((r) => { finish = r })
    })
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    const bar = await screen.findByRole('progressbar', { name: /Lendo parte 2 de 2/ })
    expect(bar).toHaveAttribute('aria-valuenow', '60')
    expect(screen.getByText('Ler manual com IA')).toHaveAttribute('aria-busy', 'true')
    finish({ ...emptyExtraction(), gameName: 'G' })
    await screen.findByText(/itens novos/)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  test('retry after a partial save failure re-dedupes and writes only missing items', async () => {
    const r = (key: string) => ({ key, texto: 't', porque: 'p', penalidade: 'x', categoria: 'Gameplay' })
    h.extract.mockResolvedValue({ ...emptyExtraction(), gameName: 'REBUILT', rules: [r('G403'), r('G407'), r('R103')] })
    const existing: { id: string; data: () => Record<string, unknown> }[] = []
    h.getDocs.mockImplementation(async () => ({ docs: [...existing] }))
    h.createItems.mockImplementationOnce(async () => {
      existing.push({ id: 'a', data: () => ({ aiKey: 'rule:G403' }) }) // first batch committed, then failure
      throw new Error('network')
    })
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    fireEvent.click(await screen.findByText('Adicionar ao 3DM'))
    expect(await screen.findByText(/Falha ao salvar/)).toBeInTheDocument()
    expect(h.updateDoc).toHaveBeenCalledTimes(1) // model written first
    existing.push({ id: 'b', data: () => ({ aiKey: 'rule:G407' }) }) // another admin wrote meanwhile
    fireEvent.click(screen.getByText('Adicionar ao 3DM'))
    expect(await screen.findByText('1 itens adicionados ao 3DM.')).toBeInTheDocument()
    expect(h.createItems).toHaveBeenCalledTimes(2)
    expect((h.createItems.mock.calls[1][3] as { aiKey: string }[]).map((i) => i.aiKey)).toEqual(['rule:R103'])
  })

  test('AiError shows message and writes nothing', async () => {
    h.extract.mockRejectedValue(new AiError('rate-limit'))
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    expect(await screen.findByText('Limite de requisições atingido. Tente novamente em instantes.')).toBeInTheDocument()
    expect(screen.queryByText('Adicionar ao 3DM')).toBeNull()
    expect(h.createItems).not.toHaveBeenCalled()
    expect(h.updateDoc).not.toHaveBeenCalled()
  })

  test('AiError with its own message (truncation) shows that message', async () => {
    h.extract.mockRejectedValue(new AiError('invalid-output', 'Resposta truncada (max_tokens atingido). Tente com um trecho menor.'))
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    expect(await screen.findByText(/Resposta truncada/)).toBeInTheDocument()
  })

  test('last progress step names the rule selection', async () => {
    h.extract.mockImplementation(async (_p: unknown, _b: unknown, onProgress: (d: number, t: number) => void) => {
      onProgress(4, 5)
      return new Promise(() => {})
    })
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    expect(await screen.findByRole('progressbar', { name: 'Selecionando as regras mais importantes…' })).toBeInTheDocument()
  })

  test('describes that only 1.1 and 1.2 are filled', () => {
    renderPage()
    expect(screen.getByText(/preenche o Resumo \(1\.1\) e a Decomposição do jogo \(1\.2\)/)).toBeInTheDocument()
  })

  test('answers to existing questions are applied on add', async () => {
    const seededQ = { id: 'q1', stepId: '1.2', kind: 'question', origin: 'human', state: 'active', order: 1,
      data: { pergunta: 'Qual o limite de altura?', resposta: '', citacao: '' } }
    h.getDocs.mockImplementation(async () => ({ docs: [{ id: 'q1', data: () => { const { id: _id, ...rest } = seededQ; void _id; return rest } }] }))
    h.extract.mockResolvedValue({ ...emptyExtraction(), gameName: 'G', questions: [{ key: 'altura', pergunta: 'Qual o limite de altura?', resposta: '30in', citacao: 'R104' }] })
    renderPage()
    pick()
    fireEvent.click(await screen.findByText('Ler manual com IA'))
    expect(await screen.findByText('1 resposta para perguntas existentes')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Adicionar ao 3DM'))
    await screen.findByText(/1 resposta preenchida/)
    expect(h.updateItem).toHaveBeenCalledWith({}, 's26', 'a@b.c', expect.objectContaining({ id: 'q1' }), { resposta: '30in', citacao: 'R104' })
  })

  test('archived season is read-only', () => {
    h.season.status = 'archived'
    renderPage()
    expect(screen.getByText(/temporada arquivada/i)).toBeInTheDocument()
    expect(screen.queryByLabelText('Manual do jogo (PDF)')).toBeNull()
  })

  test('lists manual sections, skips the ones that do not feed the 3DM, and sends only the checked pages', async () => {
    h.extract.mockResolvedValue({ ...emptyExtraction(), gameName: 'G' })
    renderPage()
    pickBytes(await outlinedPdf(20, [['1 Introduction', 2], ['5 Game Rules', 5], ['8 Robot Construction Rules', 10], ['12 Awards', 16]]))
    const awards = await screen.findByRole('checkbox', { name: /12 Awards/ })
    expect(awards).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Páginas iniciais/ })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: /5 Game Rules/ })).toBeChecked()
    expect(screen.getByTestId('page-summary')).toHaveTextContent('Enviando 14 de 20 páginas.')
    fireEvent.click(screen.getByRole('checkbox', { name: /1 Introduction/ }))
    expect(screen.getByTestId('page-summary')).toHaveTextContent('Enviando 11 de 20 páginas.')
    fireEvent.click(screen.getByText('Ler manual com IA'))
    await screen.findByText(/itens novos/)
    expect(await sentPages()).toBe(11)
  })

  test('without bookmarks, sends the typed page ranges', async () => {
    h.extract.mockResolvedValue({ ...emptyExtraction(), gameName: 'G' })
    const doc = await PDFDocument.create(); for (let i = 0; i < 10; i++) doc.addPage()
    renderPage()
    pickBytes(await doc.save())
    const input = await screen.findByDisplayValue('1-10')
    fireEvent.change(input, { target: { value: '2-4, 9' } })
    expect(screen.getByTestId('page-summary')).toHaveTextContent('Enviando 4 de 10 páginas.')
    fireEvent.change(input, { target: { value: 'abc' } })
    expect(screen.getByText('Ler manual com IA')).toBeDisabled()
    fireEvent.change(input, { target: { value: '2-4, 9' } })
    fireEvent.click(screen.getByText('Ler manual com IA'))
    await screen.findByText(/itens novos/)
    expect(await sentPages()).toBe(4)
  })
})
