import { Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FeedModeTabs } from '@/features/practice/components/feed-mode-tabs'
import { HistoryPageFilters } from '@/features/practice/components/history-page-filters'
import { HistoryPageHeader } from '@/features/practice/components/history-page-header'
import { HistoryPageList } from '@/features/practice/components/history-page-list'
import { buildFeed, filterFeed, type FeedMode } from '@/features/practice/history-feed'
import {
  applyFilters,
  DEFAULT_FILTERS,
  groupByDaySaigon,
  historyStats,
  type HistoryFilters,
  type StatusFilter,
  type TimeFilter,
  type TypeFilter,
} from '@/features/practice/history-page-logic'
import { useDictationTotal } from '@/features/practice/use-dictation-total'
import { usePracticeHistoryList } from '@/features/practice/use-practice-history'

const MODE_PARAM_TO_FEED: Record<string, FeedMode> = { test: 'test', study: 'study' }
const TIMES: TimeFilter[] = ['today', '7d', '30d']
const TYPES: TypeFilter[] = ['full', 'listening', 'reading']
const STATUSES: StatusFilter[] = ['done', 'doing', 'incomplete']

function pick<T extends string>(raw: string | null, allowed: T[], fallback: T): T {
  return allowed.find((v) => v === raw) ?? fallback
}

export function PracticeHistoryPage() {
  const [params, setParams] = useSearchParams()
  const state = usePracticeHistoryList(null)
  const dictationTotal = useDictationTotal()
  const [query, setQuery] = useState('')
  const mode = MODE_PARAM_TO_FEED[params.get('mode') ?? ''] ?? 'all'
  const filters: HistoryFilters = {
    time: pick(params.get('time'), TIMES, 'all'),
    type: pick(params.get('type'), TYPES, 'all'),
    status: pick(params.get('status'), STATUSES, 'all'),
    query,
  }

  const feed = useMemo(
    () => (state.status === 'ready' ? buildFeed(state.attempts, state.studySessions) : []),
    [state],
  )
  const stats = historyStats(feed)
  const groups = useMemo(
    () => groupByDaySaigon(applyFilters(filterFeed(feed, mode), filters, new Date())),
    [feed, mode, filters.time, filters.type, filters.status, filters.query],
  )

  const writeParams = (nextMode: FeedMode, f: HistoryFilters) => {
    const next: Record<string, string> = {}
    if (nextMode !== 'all') next.mode = nextMode
    if (f.time !== 'all') next.time = f.time
    if (f.type !== 'all') next.type = f.type
    if (f.status !== 'all') next.status = f.status
    setParams(next, { replace: true })
  }
  const setFilters = (f: HistoryFilters) => {
    setQuery(f.query)
    writeParams(mode, f)
  }

  return (
    <div className="w-full space-y-4">
      <HistoryPageHeader
        total={state.status === 'ready' ? stats.total : null}
        exams={state.status === 'ready' ? stats.exams : null}
        dictation={dictationTotal}
      />
      <FeedModeTabs value={mode} onChange={(m) => writeParams(m, filters)} />
      <HistoryPageFilters filters={filters} onChange={setFilters} />

      {state.status === 'loading' && (
        <div className="flex justify-center p-6">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}

      {state.status === 'error' && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
      )}

      {state.status === 'ready' && (
        <HistoryPageList
          groups={groups}
          hasAnyItems={feed.length > 0}
          onResetFilters={() => {
            setQuery(DEFAULT_FILTERS.query)
            setParams({}, { replace: true })
          }}
        />
      )}
    </div>
  )
}
