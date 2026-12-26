import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { useCurrentMember } from '../../auth/context'
import { useGroups, useItems, useMembers, useSeason, useSteps } from '../../data/hooks'
import { setPresence, usePresence } from '../../data/presence'
import { getStep, STEPS, type ItemKindDef, type StepDef } from '../../threedm/template'
import type { Item } from '../../threedm/types'
import { AskManual, SuggestBar } from './AiTools'
import AutoPlanner from '../Planner/AutoPlanner'
import AutoPathSummary from '../Planner/AutoPathSummary'
import { PLANNER_LABELS } from '../../planner/store'
import CadFlow from './CadFlow'
import DecisionMatrix from './DecisionMatrix'
import HistoryPanel from './HistoryPanel'
import { ItemTable } from './ItemTable'
import { ItemCards } from './ItemCards'
import PriorityBoard from './PriorityBoard'
import StepHeader, { StepConclusion } from './StepHeader'
import StepPresentation from './StepPresentation'
import Button from '../common/Button'
import { Skeleton, SkeletonRegion } from '../common/Loading'

interface ViewProps {
  sid: string; by: string; selfUid?: string; readOnly: boolean; loading: boolean; mode: 'work' | 'present'
  items: Item[]; presence: ReturnType<typeof usePresence>; members: ReturnType<typeof useMembers>['data']
  onHistory: (item: Item) => void
  /** 1.6: open an auto's path in the planner. */
  onOpenPath?: (autoId: string) => void
}

/** Single switch point on `stepDef.view`. */
function renderKind(stepDef: StepDef, kindDef: ItemKindDef, p: ViewProps): ReactNode {
  const tableProps = {
    sid: p.sid, stepDef, items: p.items, readOnly: p.readOnly, by: p.by, presence: p.presence,
    selfUid: p.selfUid, members: p.members, onHistory: p.onHistory, loading: p.loading,
  }
  switch (stepDef.view) {
    case 'priority-board':
      return kindDef.kind === 'priority' ? <PriorityBoard key={kindDef.kind} {...tableProps} kindDef={kindDef} mode={p.mode} /> : (
        <ItemCards key={kindDef.kind} {...tableProps} kindDef={kindDef} mode={p.mode} />
      )
    case 'decision-matrix':
      return kindDef.kind === 'attribute' ? <DecisionMatrix key={kindDef.kind} {...tableProps} /> : null
    case 'cad-flow':
      return kindDef.kind === 'cad' ? <CadFlow key={kindDef.kind} {...tableProps} /> : null
    default: {
      // 1.6: each auto card shows its path, which opens in the planner below.
      const onOpenPath = p.onOpenPath
      const cardFooter = kindDef.kind === 'auto' && onOpenPath
        ? (item: Item, mode: 'work' | 'present') => <AutoPathSummary auto={item} items={p.items} mode={mode} readOnly={p.readOnly} onOpen={onOpenPath} />
        : undefined
      return kindDef.card
        ? <ItemCards key={kindDef.kind} {...tableProps} kindDef={kindDef} mode={p.mode} cardFooter={cardFooter} />
        : <ItemTable key={kindDef.kind} {...tableProps} kindDef={kindDef} />
    }
  }
}

/** Header card and one table, while the season and the step state load. */
function StepSkeleton() {
  return (
    <SkeletonRegion className="space-y-4">
      <div className="space-y-3 rounded-md border bg-white p-4">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}
        </div>
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-5 w-40" />
      <div className="space-y-2 rounded-md border bg-white p-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-7" />)}
      </div>
    </SkeletonRegion>
  )
}

export default function StepPage() {
  const { sid, stepId } = useParams()
  const { user, member } = useCurrentMember()
  const { data: season, loading: seasonLoading } = useSeason(sid)
  const { data: stepStates, loading: stepsLoading } = useSteps(sid)
  const { data: items, loading: itemsLoading } = useItems(sid, stepId)
  const { data: groups } = useGroups(sid)
  const { data: members } = useMembers()
  const presence = usePresence(sid)
  const [historyItem, setHistoryItem] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [pathFocus, setPathFocus] = useState<{ autoId: string; n: number } | null>(null)

  useEffect(() => {
    if (!sid || !stepId) return
    void setPresence(sid, { stepId }).catch(() => {})
    return () => { void setPresence(sid, {}).catch(() => {}) }
  }, [sid, stepId])

  const stepDef = stepId ? STEPS.find((s) => s.id === stepId) && getStep(stepId) : undefined
  if (!sid || !stepDef) return <p className="text-slate-500">Etapa não encontrada.</p>
  if (seasonLoading || stepsLoading) return <StepSkeleton />
  const by = user?.email ?? ''
  const readOnly = season?.status === 'archived'
  const stepState = stepStates.find((s) => s.stepId === stepDef.id)
  const labels = {
    ...(stepDef.id === '1.6' ? PLANNER_LABELS : {}),
    ...Object.fromEntries(stepDef.kinds.flatMap((k) => k.columns.map((c) => [c.key, c.label]))),
  }

  const props: ViewProps = {
    sid, by, selfUid: user?.uid, readOnly, loading: itemsLoading, mode: 'work', items, presence, members,
    onHistory: (item) => { setHistoryItem(item.id); setShowHistory(true) },
    onOpenPath: (autoId) => { setPresenting(false); setPathFocus({ autoId, n: Date.now() }) },
  }

  return (
    <div>
      {readOnly && <div role="status" className="mb-3 rounded bg-amber-100 p-2 text-amber-900">Temporada arquivada</div>}
      <StepHeader sid={sid} stepDef={stepDef} state={stepState} groups={groups} by={by} readOnly={readOnly} isAdmin={member?.role === 'admin'}
        items={items} model={season?.model} onPresent={() => setPresenting(true)} />
      {stepDef.id === '1.2' && <AskManual sid={sid} by={by} readOnly={readOnly} items={items} />}
      {stepDef.kinds.map((k, i) => {
        const view = renderKind(stepDef, k, props)
        return view && (
          <div key={k.kind}>
            <SuggestBar sid={sid} stepDef={stepDef} kindDef={k} items={items} by={by} readOnly={readOnly} hint={i === 0} />
            {view}
          </div>
        )
      })}
      {stepDef.id === '1.6' && <AutoPlanner sid={sid} items={items} by={by} readOnly={readOnly} focus={pathFocus} />}
      <StepConclusion sid={sid} stepDef={stepDef} state={stepState} by={by} readOnly={readOnly} isAdmin={member?.role === 'admin'} />
      <Button aria-expanded={showHistory && !historyItem} onClick={() => { setHistoryItem(null); setShowHistory((v) => !v) }}>
        {showHistory && !historyItem ? 'Ocultar histórico' : 'Histórico da etapa'}
      </Button>
      {presenting && (
        <StepPresentation stepDef={stepDef} state={stepState} groupName={groups.find((g) => g.id === stepState?.groupId)?.name}
          onClose={() => setPresenting(false)}>
          {stepDef.kinds.map((k) => <div key={k.kind}>{renderKind(stepDef, k, { ...props, mode: 'present' })}</div>)}
        </StepPresentation>
      )}
      {showHistory && (
        <div className="mt-3">
          <HistoryPanel key={historyItem ?? 'step'} sid={sid} stepId={historyItem ? undefined : stepDef.id} itemId={historyItem ?? undefined}
            members={members} labels={labels} onClose={() => { setShowHistory(false); setHistoryItem(null) }} />
        </div>
      )}
    </div>
  )
}
