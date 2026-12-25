import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getDocs, updateDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import { useCurrentMember } from '../../auth/context'
import { useSeason } from '../../data/hooks'
import { useAppConfig } from '../../data/config'
import { useTeamKeys } from '../../ai/keys'
import { AiError, aiErrorText, getProvider } from '../../ai/provider'
import { extractSeason } from '../../ai/extract'
import { pdfCache } from '../../ai/pdfCache'
import { includedByDefault, parsePageRanges, readManualOutline, selectPages, type ManualOutline } from '../../ai/manualSections'
import { answerFills, countByStep, dedupeAiItems, mergeExtraction, type AnswerFill } from '../../ai/toItems'
import type { SeasonExtraction } from '../../ai/seasonSchema'
import { createItems, updateItem } from '../../data/items'
import { itemsCol, seasonDoc } from '../../data/paths'
import { STEPS } from '../../threedm/template'
import type { Item, NewItem } from '../../threedm/types'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonClass'
import { PageSkeleton, ProgressBar } from '../common/Loading'
import { checkboxClass, fieldClass } from '../common/fieldClass'

type Phase = 'idle' | 'reading' | 'preview' | 'writing' | 'done'

function progressText(done: number, total: number): string {
  const parts = Math.max(1, (total - 1) / 2)
  if (done >= total - 1 && total > 1) return 'Selecionando as regras mais importantes…'
  return `Lendo parte ${Math.min(parts, Math.floor(done / 2) + 1)} de ${parts}…`
}

export default function SeasonSetup() {
  const { sid } = useParams()
  const { data: season, loading } = useSeason(sid)
  const { user } = useCurrentMember()
  const config = useAppConfig()
  const team = useTeamKeys()
  const [pdf, setPdf] = useState<Uint8Array | null>(null)
  const [cached, setCached] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  /** Reading progress (calls done / total); null before the first call is counted. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const [model, setModel] = useState<SeasonExtraction | null>(null)
  const [newItems, setNewItems] = useState<NewItem[]>([])
  const [fills, setFills] = useState<AnswerFill[]>([])
  const [written, setWritten] = useState(0)
  const [filled, setFilled] = useState(0)
  const [outline, setOutline] = useState<ManualOutline | null>(null)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [ranges, setRanges] = useState('')

  useEffect(() => {
    if (!sid) return
    let live = true
    pdfCache.get(sid).then((b) => { if (live && b) { setPdf(b); setCached(true) } }).catch(() => {})
    return () => { live = false }
  }, [sid])

  // Sections from the PDF's bookmarks; the ones that don't feed the 3DM start unchecked.
  useEffect(() => {
    if (!pdf) { setOutline(null); return }
    let live = true
    readManualOutline(pdf).then((o) => {
      if (!live) return
      setOutline(o)
      setChecked(new Set(o.sections.flatMap((sec, i) => (includedByDefault(sec.title) ? [i] : []))))
      setRanges(`1-${o.pageCount}`)
    }).catch(() => { if (live) setOutline(null) })
    return () => { live = false }
  }, [pdf])

  if (loading) return <PageSkeleton />
  if (!sid || !season) return <p>Temporada não encontrada.</p>
  if (season.status !== 'active') return <p>Esta temporada arquivada é somente leitura.</p>

  async function onPick(file: File | undefined) {
    if (!file || !sid) return
    const bytes = new Uint8Array(await file.arrayBuffer())
    setPdf(bytes); setCached(false); setPhase('idle'); setError(''); setModel(null); setNewItems([]); setFills([])
    try { await pdfCache.put(sid, bytes) } catch { /* cache is a convenience only */ }
  }

  /**
   * 0-based pages to send: checked sections, or the typed ranges when the PDF has no bookmarks;
   * 'all' when the PDF could not be read here (the whole manual is sent); null when nothing valid is selected.
   */
  function selectedPages(): number[] | 'all' | null {
    if (!outline) return 'all'
    if (!outline.sections.length) return parsePageRanges(ranges, outline.pageCount)
    const pages = outline.sections.flatMap((sec, i) => (checked.has(i) ? Array.from({ length: sec.end - sec.start }, (_, k) => sec.start + k) : []))
    return pages.length ? pages : null
  }

  async function read() {
    if (!pdf || !sid) return
    const pages = selectedPages()
    if (!pages) return
    setError(''); setPhase('reading'); setProgress(null)
    try {
      const provider = getProvider(config, team)
      const existing = await loadExisting(sid)
      const existingKeys = existing.map((i) => i.aiKey).filter((k): k is string => !!k)
      const manual = pages !== 'all' && outline && pages.length < outline.pageCount ? await selectPages(pdf, pages) : pdf
      const ex = await extractSeason(provider, manual, (done, total) => setProgress({ done, total }), existingKeys)
      setModel(ex)
      setNewItems(mergeExtraction(ex, existing))
      setFills(answerFills(ex, existing))
      setPhase('preview')
    } catch (e) {
      setPhase('idle')
      setError(e instanceof AiError ? aiErrorText(e) : 'Não foi possível ler o manual.')
    }
  }

  async function loadExisting(sid: string): Promise<Item[]> {
    return (await getDocs(itemsCol(db, sid))).docs.map((d) => ({ id: d.id, ...d.data() }) as Item)
  }

  async function add() {
    if (!model || !sid || !user?.email) return
    setPhase('writing'); setError('')
    try {
      // Model first (idempotent); then re-dedupe against the live items so a retry after a partial
      // failure, or another admin's writes since the preview, never duplicate items.
      // JSON round-trip drops undefined fields, which Firestore rejects.
      await updateDoc(seasonDoc(db, sid), { model: JSON.parse(JSON.stringify(model)) })
      const missing = dedupeAiItems(newItems, await loadExisting(sid))
      const n = await createItems(db, sid, user.email, missing)
      // Against the live items: a question answered since the preview is left alone.
      const live = answerFills(model, await loadExisting(sid))
      for (const f of live) await updateItem(db, sid, user.email, f.item, f.patch)
      setWritten(n); setFilled(live.length); setPhase('done')
    } catch {
      setPhase('preview')
      setError('Falha ao salvar no 3DM. Verifique a conexão e tente novamente.')
    }
  }

  const counts = countByStep(newItems)
  const busy = phase === 'reading' || phase === 'writing'
  const pages = selectedPages()
  const toggle = (i: number) => setChecked((prev) => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n })

  return (
    <section className="max-w-2xl space-y-4">
      <h2 className="text-xl font-semibold">Configurar temporada pelo manual · {season.name}</h2>
      <p className="text-sm text-slate-600">
        A IA lê o manual e preenche o Resumo (1.1) e a Decomposição do jogo (1.2): pontuação, RPs, as regras específicas
        deste jogo e as respostas das burning questions. Itens já existentes, editados ou rejeitados nunca são sobrescritos.
        O PDF fica salvo apenas neste navegador.
      </p>
      <label className="block text-sm font-medium">Manual do jogo (PDF)
        <input type="file" accept="application/pdf" disabled={busy} className="mt-1 block"
          onChange={(e) => void onPick(e.target.files?.[0])} />
      </label>
      {cached && <p className="text-sm text-slate-600">Usando o manual salvo neste navegador.</p>}
      {pdf && outline && (
        <fieldset className="space-y-1 rounded-md border bg-white p-3" disabled={busy}>
          <legend className="px-1 text-sm font-medium">Partes do manual enviadas à IA</legend>
          {outline.sections.length > 0 ? (
            <>
              <p className="text-xs text-slate-500">Partes que não alimentam o 3DM (prêmios, eventos, inspeção…) já vêm desmarcadas.</p>
              <ul className="max-h-72 space-y-0.5 overflow-y-auto text-sm">
                {outline.sections.map((sec, i) => (
                  <li key={i}>
                    <label className="flex min-h-8 items-center gap-2">
                      <input type="checkbox" className={checkboxClass} checked={checked.has(i)} onChange={() => toggle(i)} />
                      <span className="flex-1">{sec.title}</span>
                      <span className="text-xs text-slate-500">págs. {sec.start + 1}–{sec.end}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <label className="block text-sm">O PDF não tem sumário navegável. Páginas a enviar (ex.: 1-45, 60-110):
              <input className={fieldClass({ size: 'md', extra: 'block w-full font-mono' })} value={ranges} onChange={(e) => setRanges(e.target.value)} />
            </label>
          )}
          <p className="text-sm" data-testid="page-summary">
            {Array.isArray(pages) ? `Enviando ${pages.length} de ${outline.pageCount} páginas.` : 'Selecione ao menos uma parte (ou um intervalo válido).'}
          </p>
        </fieldset>
      )}
      <Button variant="primary" busy={phase === 'reading'} disabled={!pdf || !pages || busy} onClick={() => void read()}>
        Ler manual com IA
      </Button>
      {/* Several minutes on a full manual: a determinate bar over the AI calls, after a short preparation. */}
      {phase === 'reading' && (progress
        ? <ProgressBar label={progressText(progress.done, progress.total)} value={progress.done} max={progress.total} />
        : <ProgressBar label="Preparando o manual…" />)}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {(phase === 'preview' || phase === 'writing') && model && (
        <div className="space-y-3 rounded-md border bg-white p-3">
          <p className="font-medium">{model.gameName || 'Jogo'}: {newItems.length} itens novos</p>
          {fills.length > 0 && <p className="text-sm">{`${fills.length} ${fills.length === 1 ? 'resposta' : 'respostas'} para perguntas existentes`}</p>}
          <ul className="text-sm">
            {STEPS.filter((s) => counts[s.id]).map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span>{s.id} · {s.title}</span><span data-testid={`count-${s.id}`}>{counts[s.id]}</span>
              </li>
            ))}
          </ul>
          <Button variant="primary" busy={phase === 'writing'} disabled={busy} onClick={() => void add()}>
            Adicionar ao 3DM
          </Button>
          {phase === 'writing' && <ProgressBar label="Salvando os itens no 3DM…" />}
        </div>
      )}
      {phase === 'done' && (
        <p role="status" className="text-sm"><span>{`${written} itens adicionados ao 3DM.`}{filled > 0 && ` ${filled} ${filled === 1 ? 'resposta preenchida' : 'respostas preenchidas'}.`}</span> <Link className={buttonClass('secondary', 'sm', 'ml-2')} to={`/s/${sid}`}>Ver pipeline</Link></p>
      )}
    </section>
  )
}
