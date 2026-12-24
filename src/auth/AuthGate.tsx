import { useEffect, useState, type ReactNode } from 'react'
import { Ctx, type CurrentMember } from './context'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { onSnapshot } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { memberDoc } from '../data/paths'
import type { Member } from '../threedm/types'
import Button from '../ui/common/Button'
import { PipelineSkeleton, Skeleton, SkeletonRegion } from '../ui/common/Loading'

/** Listens to Firebase auth, then to members/{email}. Prefer `useCurrentMember()` inside the gate. */
function useCurrentMemberState(): CurrentMember {
  const [state, setState] = useState<CurrentMember>({ user: null, member: null, loading: true })
  useEffect(() => {
    let unsubMember: (() => void) | undefined
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubMember?.()
      unsubMember = undefined
      if (!user || !user.email) { setState({ user: null, member: null, loading: false }); return }
      setState({ user, member: null, loading: true })
      unsubMember = onSnapshot(
        memberDoc(db, user.email),
        (snap) => setState({ user, member: snap.exists() ? (snap.data() as Member) : null, loading: false }),
        () => setState({ user, member: null, loading: false }),
      )
    })
    return () => { unsubMember?.(); unsubAuth() }
  }, [])
  return state
}


/** Navigation bar and pipeline placeholders while the session is restored. */
function AppSkeleton() {
  return (
    <SkeletonRegion>
      <div className="flex items-center gap-3 border-b bg-white px-4 py-2.5">
        <Skeleton className="h-7 w-32" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-5 w-16" />)}
        <Skeleton className="ml-auto h-7 w-14" />
      </div>
      <div className="mx-auto max-w-5xl p-4">
        <Skeleton className="mb-4 h-6 w-28" />
        <PipelineSkeleton />
      </div>
    </SkeletonRegion>
  )
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const state = useCurrentMemberState()
  if (state.loading) return <AppSkeleton />
  if (!state.user) {
    return (
      <div className="mx-auto max-w-sm p-6 text-center">
        <p className="mb-4">Entre com a conta Google da equipe.</p>
        <Button variant="primary" onClick={() => void signInWithPopup(auth, new GoogleAuthProvider()).catch(() => {})}>
          Entrar com Google
        </Button>
      </div>
    )
  }
  if (!state.member) {
    return (
      <div className="mx-auto max-w-sm p-6 text-center">
        <p className="mb-4">Sua conta não está liberada. Peça acesso a um admin da 1156.</p>
        <p className="mb-4 text-xs text-slate-500">
          Conectado como {state.user.email} · projeto {db.app?.options?.projectId ?? '?'}
        </p>
        <Button onClick={() => void signOut(auth)}>Sair</Button>
      </div>
    )
  }
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}
