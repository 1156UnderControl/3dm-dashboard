import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { db } from '../../firebase'
import { useCurrentMember } from '../../auth/context'
import { archiveSeason, createSeason, reopenSeason } from '../../data/seasons'
import { useSeasons } from '../../data/hooks'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonClass'
import { SkeletonList } from '../common/Loading'
import { fieldClass } from '../common/fieldClass'

export default function Seasons() {
  const { data: seasons, loading } = useSeasons()
  const { user } = useCurrentMember()
  const [name, setName] = useState('')
  const [year, setYear] = useState('2026')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !user?.email) return
    await createSeason(db, user.email, name.trim(), Number(year))
    setName('')
  }

  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">Temporadas</h2>
      <form onSubmit={submit} className="mb-4 flex flex-wrap gap-2">
        <input aria-label="Nome" placeholder="REBUILT 2026" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass({ size: 'md', extra: 'min-w-0 flex-1' })} />
        <input aria-label="Ano" type="number" value={year} onChange={(e) => setYear(e.target.value)} className={fieldClass({ size: 'md', extra: 'w-24' })} />
        <Button type="submit" variant="primary" disabled={!name.trim()}>Criar temporada</Button>
      </form>
      {loading ? <SkeletonList rows={2} /> : seasons.length === 0 ? (
        <p className="rounded-md border border-dashed bg-white p-4 text-sm text-slate-600">Nenhuma temporada ainda. Crie a do ano com o nome do jogo.</p>
      ) : <ul className="divide-y rounded-md border bg-white">
        {seasons.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2">
            <span>{s.name} ({s.year}) <span className="text-sm text-slate-500">{s.status === 'active' ? 'ativa' : 'arquivada'}</span></span>
            {s.status === 'active'
              ? <span className="flex gap-2">
                  <Link className={buttonClass('secondary', 'sm')} to={`/s/${s.id}/setup`}>Configurar pelo manual</Link>
                  <Button size="sm" variant="plain" onClick={() => void archiveSeason(db, s.id)}>Arquivar</Button>
                </span>
              : <Button size="sm" variant="plain" onClick={() => void reopenSeason(db, s.id)}>Reabrir</Button>}
          </li>
        ))}
      </ul>}
    </section>
  )
}
