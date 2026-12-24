import { CalendarDays, Check, ChevronRight, History } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProgressRing } from '@/components/progress-ring'
import { describeLatest } from '../exam-activity'
import {
  buildFeed,
  feedDateTime,
  feedHref,
  feedIsComplete,
  feedModeLabel,
  feedResultText,
  feedScopeLabel,
  type FeedItem,
} from '../history-feed'
import type { usePracticeHistoryList } from '../use-practice-history'

const MAX_ITEMS = 4

function RecentRow({ item }: { item: FeedItem }) {
  const view = describeLatest(item.latest)
  const complete = feedIsComplete(item)

  return (
    <li>
      <Link to={feedHref(item)} className="hover:bg-accent flex items-center gap-3 rounded-xl p-1.5 transition-colors">
        {complete ? (
          <span className="border-success-soft-foreground text-success-soft-foreground flex size-12 shrink-0 items-center justify-center rounded-full border-[3px]">
            <Check aria-label="Hoàn thành" className="size-6" strokeWidth={3} />
          </span>
        ) : (
          <ProgressRing fraction={view.fraction} label={`${view.ringLabel} ${view.ringCaption}`} size={48} stroke={4}>
            <span className="text-[10px]">{view.ringLabel}</span>
          </ProgressRing>
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate text-sm font-semibold">{item.examTitle}</p>
          <p className="text-muted-foreground truncate text-xs">
            {feedModeLabel(item)} · {feedScopeLabel(item.latest)} · {feedResultText(item.latest)}
          </p>
          <p className="text-muted-foreground flex items-center gap-1 text-xs tabular-nums">
            <CalendarDays aria-hidden className="size-3" />
            {feedDateTime(item.at)}
          </p>
        </div>
        <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
      </Link>
    </li>
  )
}

export function HubRecentHistoryCard({ state }: { state: ReturnType<typeof usePracticeHistoryList> }) {
  const feed = state.status === 'ready' ? buildFeed(state.attempts, state.studySessions).slice(0, MAX_ITEMS) : []

  return (
    <section aria-labelledby="hub-recent" className="border-border bg-card space-y-2 rounded-2xl border-[1.5px] p-4 shadow-sm">
      <h2 id="hub-recent" className="flex items-center gap-2 text-base font-bold">
        <History aria-hidden className="text-primary size-5" />
        Lịch sử gần đây
      </h2>
      {state.status === 'loading' && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {state.status === 'error' && <p className="text-muted-foreground text-sm">{state.message}</p>}
      {state.status === 'ready' && feed.length === 0 && <p className="text-muted-foreground text-sm">Chưa có lịch sử nào.</p>}
      <ul className="divide-border divide-y">
        {feed.map((item) => (
          <RecentRow key={item.key} item={item} />
        ))}
      </ul>
      <Link to="/history" className="text-primary inline-block pt-1 text-sm font-semibold hover:underline">
        Xem tất cả lịch sử →
      </Link>
    </section>
  )
}
