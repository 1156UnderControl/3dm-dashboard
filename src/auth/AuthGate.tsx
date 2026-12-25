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

/** Login and denial: one card centered on the page, with the team emblem. */
function Welcome({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-card bg-white p-8 text-center shadow-card">
        <img src="/emblem.svg" alt="Under Control 1156" className="mx-auto mb-4 h-24 w-24 object-contain" />
        <h1 className="mb-1 text-xl font-bold tracking-tight">3DM · Under Control 1156</h1>
        {children}
      </div>
    </div>
  )
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const state = useCurrentMemberState()
  if (state.loading) return <AppSkeleton />
  if (!state.user) {
    return (
      <Welcome>
        <p className="mb-5 text-label-2">Entre com a conta Google da equipe.</p>
        <Button variant="primary" className="w-full" onClick={() => void signInWithPopup(auth, new GoogleAuthProvider()).catch(() => {})}>
          Entrar com Google
        </Button>
      </Welcome>
    )
  }
  if (!state.member) {
    return (
      <Welcome>
        <p className="mb-3">Sua conta não está liberada. Peça acesso a um admin da 1156.</p>
        <p className="mb-5 text-xs text-label-2">
          Conectado como {state.user.email} · projeto {db.app?.options?.projectId ?? '?'}
        </p>
        <Button className="w-full" onClick={() => void signOut(auth)}>Sair</Button>
      </Welcome>
    )
  }
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}
