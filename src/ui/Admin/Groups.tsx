import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { db } from '../../firebase'
import { createGroup, deleteGroup, updateGroup } from '../../data/groups'
import { useGroups, useMembers } from '../../data/hooks'
import Button from '../common/Button'
import { Skeleton, SkeletonRegion } from '../common/Loading'
import { checkboxClass, fieldClass } from '../common/fieldClass'

export default function Groups() {
  const { sid } = useParams()
  const { data: groups, loading } = useGroups(sid)
  const { data: members } = useMembers()
  const [name, setName] = useState('')
  if (!sid) return null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    await createGroup(db, sid!, name.trim(), [])
    setName('')
  }

  const toggle = (gid: string, current: string[], email: string) =>
    updateGroup(db, sid, gid, { memberEmails: current.includes(email) ? current.filter((x) => x !== email) : [...current, email] })

  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">Grupos</h2>
      <form onSubmit={submit} className="mb-4 flex gap-2">
        <input aria-label="Nome do grupo" placeholder="Nome do grupo" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass({ size: 'md', extra: 'min-w-0 flex-1' })} />
        <Button type="submit" variant="primary" disabled={!name.trim()}>Criar grupo</Button>
      </form>
      {loading && (
        <SkeletonRegion className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2 rounded-md border bg-white p-3">
              <Skeleton className="h-5 w-1/3" />
              {[0, 1, 2].map((j) => <Skeleton key={j} className="h-4 w-2/3" />)}
            </div>
          ))}
        </SkeletonRegion>
      )}
      {!loading && groups.length === 0 && (
        <p className="rounded-md border border-dashed bg-white p-4 text-sm text-slate-600">Nenhum grupo ainda. Crie grupos como Mecânica ou Estratégia para dividir as etapas.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {!loading && groups.map((g) => (
          <div key={g.id} className="rounded-md border bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-medium">{g.name}</h3>
              <Button size="sm" variant="destructive"
                onClick={() => { if (window.confirm(`Excluir o grupo ${g.name}?`)) void deleteGroup(db, sid, g.id) }}>Excluir</Button>
            </div>
            <ul>
              {members.map((m) => (
                <li key={m.email}>
                  <label className="flex min-h-8 items-center gap-2 text-sm">
                    <input type="checkbox" className={checkboxClass} checked={g.memberEmails.includes(m.email)} onChange={() => toggle(g.id, g.memberEmails, m.email)} />
                    {m.email}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
