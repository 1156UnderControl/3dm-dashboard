import type { ReactNode } from 'react'
import type { ColumnDef } from '../../threedm/template'

type Editable = (key: string, display: (c: ColumnDef, value: unknown) => ReactNode) => ReactNode

/** "Habilidade — observação" (or " - ") per line: the part after the dash is the note. */
function abilities(value: unknown) {
  return String(value ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(.*?)\s+[—-]\s+(.*)$/)
    return m ? { name: m[1], note: m[2] } : { name: line, note: '' }
  })
}

/**
 * Body of a 4.1 archetype card, like the spreadsheet block: 2D and 3D images side by side, the abilities
 * as a list with optional notes, then the notes. `editable` is the card's click-to-edit field renderer.
 */
export default function ArchetypeCard({ editable, present }: { editable: Editable; present: boolean }) {
  const image = (key: string, caption: string) => (
    <figure className="space-y-1">
      <figcaption className="text-xs font-medium text-slate-500">{caption}</figcaption>
      {editable(key, (c, v) => <img src={String(v)} alt={c.label} className="max-h-72 w-full rounded border object-contain" />)
        ?? (present && <div className="flex h-32 items-center justify-center rounded border border-dashed text-sm text-slate-500">Sem imagem</div>)}
    </figure>
  )
  return (
    <div className="mt-2 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {image('imagem2d', '2D')}
        {image('imagem3d', '3D')}
      </div>
      <div>
        <div className="text-xs font-medium text-slate-500">Habilidades</div>
        {editable('habilidades', (_c, v) => (
          <ul className="list-disc space-y-0.5 pl-5">
            {abilities(v).map((a, i) => (
              <li key={i}>{a.name}{a.note && <> <span className="text-slate-500">{a.note}</span></>}</li>
            ))}
          </ul>
        ))}
      </div>
      <div>
        <div className="text-xs font-medium text-slate-500">Observações</div>
        {editable('observacoes', (_c, v) => <span className="whitespace-pre-wrap">{String(v)}</span>)}
      </div>
    </div>
  )
}
