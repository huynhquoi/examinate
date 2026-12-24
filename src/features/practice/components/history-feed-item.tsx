import { Link } from 'react-router-dom'
import { ProgressRing } from '@/components/progress-ring'
import { cn } from '@/lib/utils'
import { describeLatest } from '../exam-activity'
import { feedHref, feedModeLabel, feedResultText, feedScopeLabel, feedTime, type FeedItem } from '../history-feed'

const OPEN_LINK_CLASS =
  'bg-success-soft-foreground text-background shrink-0 rounded-md px-2 py-1 text-xs font-semibold hover:opacity-90 pointer-coarse:min-h-11 inline-flex items-center'

export function HistoryFeedItem({ item, fromExamId }: { item: FeedItem; fromExamId?: string }) {
  const view = describeLatest(item.latest)
  const detail = `${feedModeLabel(item)} · ${feedScopeLabel(item.latest)} · ${feedResultText(item.latest)}`

  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-xl p-2',
        item.open ? 'bg-success-soft border-success-soft-border border' : 'hover:bg-accent transition-colors',
      )}
    >
      <Link
        to={feedHref(item)}
        state={fromExamId ? { fromExamId } : undefined}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <ProgressRing fraction={view.fraction} label={`${view.ringLabel} ${view.ringCaption}`}>
          {view.ringLabel}
        </ProgressRing>
        <div className="min-w-0 text-sm">
          <p className="line-clamp-2 font-semibold">{item.examTitle}</p>
          <p className="text-muted-foreground text-xs tabular-nums">
            {detail} · {feedTime(item.at)}
          </p>
        </div>
      </Link>
      {item.open && (
        <Link to={feedHref(item)} className={OPEN_LINK_CLASS}>
          Tiếp tục
        </Link>
      )}
    </li>
  )
}
