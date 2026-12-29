import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { ErrorNote } from '../components/error-note'

type CardProps = { id: string; title: string; icon: LucideIcon; action?: ReactNode; className?: string; children: ReactNode }

export function OverviewCard({ id, title, icon: Icon, action, className, children }: CardProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn('border-border bg-card relative min-w-0 rounded-xl border-[1.5px] p-5', className)}
    >
      <div className="mb-4 flex min-h-8 items-center justify-between gap-2">
        <h2 id={id} className="flex min-w-0 items-center gap-2 text-lg font-semibold">
          <Icon aria-hidden className="text-primary size-5 shrink-0" />
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

type QueryState<T> = { data: T | undefined; error: unknown; isPlaceholderData: boolean }

type BlockProps<T> = { query: QueryState<T>; fallback: string; children: (data: T) => ReactNode }

// Each block loads and fails on its own; a new filter keeps the old numbers, dimmed, until the new ones arrive.
export function QueryBlock<T>({ query, fallback, children }: BlockProps<T>) {
  return (
    <>
      <ErrorNote error={query.error ? fallback : null} fallback={fallback} />
      {query.data === undefined && !query.error && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {query.data !== undefined && (
        <div
          aria-busy={query.isPlaceholderData}
          className={cn('transition-opacity', query.isPlaceholderData && 'opacity-60')}
        >
          {children(query.data)}
        </div>
      )}
    </>
  )
}
