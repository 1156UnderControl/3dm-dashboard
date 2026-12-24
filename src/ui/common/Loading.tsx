import type { ReactNode } from 'react'

/**
 * Loading patterns used across the app:
 * - Content still arriving (a page, a list, a table): a skeleton shaped like that content.
 * - A short action (seconds): a spinner inside the button that started it (`Button busy`).
 * - Long work: a progress bar with a line saying what is happening. Determinate when the
 *   steps are known (reading the manual part by part), indeterminate otherwise.
 */

const PULSE = 'animate-pulse rounded bg-slate-200 motion-reduce:animate-none'

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <span aria-hidden className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:[animation-duration:1.5s] ${className}`} />
  )
}

export function ProgressBar({ label, value, max = 1 }: { label: string; value?: number; max?: number }) {
  const pct = value === undefined ? undefined : Math.round((Math.min(max, Math.max(0, value)) / max) * 100)
  return (
    <div className="space-y-1">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
        {...(pct === undefined ? {} : { 'aria-valuenow': pct })}
        className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        {pct === undefined
          ? <div className="progress-indeterminate absolute inset-y-0 w-1/3 rounded-full bg-blue-600" />
          : <div className="h-full rounded-full bg-blue-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${Math.max(2, pct)}%` }} />}
      </div>
      <p className="flex justify-between gap-2 text-sm text-slate-700" aria-hidden>
        <span>{label}</span>
        {pct !== undefined && <span className="tabular-nums text-slate-500">{pct}%</span>}
      </p>
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`${PULSE} ${className}`} />
}

/** Wraps placeholder shapes: marks the region busy and gives screen readers one "Carregando…". */
export function SkeletonRegion({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div aria-busy="true" className={className}>
      <span role="status" className="sr-only">Carregando…</span>
      {children}
    </div>
  )
}

/** A bordered list (members, seasons, history). */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <SkeletonRegion className="divide-y rounded-md border bg-white">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 px-3 py-3">
          <Skeleton className={`h-4 ${i % 2 ? 'w-1/2' : 'w-2/3'}`} />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </SkeletonRegion>
  )
}

/** Table body rows; `cols` matches the real table so the layout doesn't jump. */
export function SkeletonRows({ rows = 3, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden>
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="px-2 py-2"><Skeleton className={`h-6 ${c === 0 ? 'w-8' : 'w-full min-w-[6rem]'}`} /></td>
          ))}
        </tr>
      ))}
    </>
  )
}

/** The five pipeline columns with placeholder cards. */
export function PipelineSkeleton() {
  return (
    <SkeletonRegion className="flex gap-3 overflow-x-auto pb-2">
      {[3, 2, 2, 2, 3].map((cards, i) => (
        <div key={i} className="w-64 shrink-0 space-y-2 rounded-lg bg-slate-100 p-2">
          <Skeleton className="mx-1 mb-3 h-4 w-32 bg-slate-300" />
          {Array.from({ length: cards }, (_, j) => (
            <div key={j} className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
          ))}
        </div>
      ))}
    </SkeletonRegion>
  )
}

/** A page: title, a paragraph and a content block. */
export function PageSkeleton() {
  return (
    <SkeletonRegion className="max-w-2xl space-y-4">
      <Skeleton className="h-7 w-2/3" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <Skeleton className="h-40 w-full rounded-md" />
    </SkeletonRegion>
  )
}
