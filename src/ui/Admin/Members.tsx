import { useState, type FormEvent } from 'react'
import { db } from '../../firebase'
import { useCurrentMember } from '../../auth/context'
import { addMember, removeMember } from '../../data/members'
import { useMembers } from '../../data/hooks'
import type { Role } from '../../threedm/types'
import Button from '../common/Button'
import { SkeletonList } from '../common/Loading'

export default function Members() {
  const { data: members, loading } = useMembers()
  const { user } = useCurrentMember()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    await addMember(db, email, role)
    setEmail('')
  }

  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">Membros</h2>
      <form onSubmit={submit} className="mb-4 flex flex-wrap gap-2">
        <input
          type="email" aria-label="E-mail" placeholder="email@exemplo.com" value={email}
          onChange={(e) => setEmail(e.target.value)} className="min-h-9 min-w-0 flex-1 rounded-md border px-2"
        />
        <select aria-label="Papel" value={role} onChange={(e) => setRole(e.target.value as Role)} className="min-h-9 rounded-md border px-2">
          <option value="member">Membro</option>
          <option value="admin">Admin</option>
        </select>
        <Button type="submit" variant="primary" disabled={!email.trim()}>Adicionar membro</Button>
      </form>
      {loading ? <SkeletonList /> : members.length === 0 ? (
        <p className="rounded-md border border-dashed bg-white p-4 text-sm text-slate-600">Nenhum membro ainda. Adicione o e-mail Google de quem vai usar o 3DM.</p>
      ) : <ul className="divide-y rounded-md border bg-white">
        {members.map((m) => (
          <li key={m.email} className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="min-w-0 truncate">{m.email} <span className="text-sm text-slate-500">({m.role === 'admin' ? 'Admin' : 'Membro'})</span></span>
            {m.email !== user?.email?.toLowerCase() && (
              <Button size="sm" variant="destructive"
                onClick={() => { if (window.confirm(`Remover ${m.email}? A pessoa perde o acesso ao 3DM.`)) void removeMember(db, m.email) }}>Remover</Button>
            )}
          </li>
        ))}
      </ul>}
    </section>
  )
}
