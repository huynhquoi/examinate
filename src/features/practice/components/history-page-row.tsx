import { ArrowRight, BarChart3, Check, Clock, FileText, Play, BookOpen } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProgressRing } from '@/components/progress-ring'
import { cn } from '@/lib/utils'
import { feedHref, type FeedItem } from '../history-feed'
import {
  feedAccuracy,
  feedStatus,
  formatDuration,
  resultHref,
  ringNumbers,
  scopeText,
  type FeedStatus,
} from '../history-page-logic'

const AREAS =
  "grid-cols-[4rem_minmax(0,1fr)] [grid-template-areas:'ring_title'_'meta_meta'_'status_figure'_'btn_btn'] " +
  "md:grid-cols-[4rem_minmax(0,1fr)_10.5rem_auto] md:[grid-template-areas:'ring_title_status_btn'_'ring_meta_figure_btn'] " +
  "xl:grid-cols-[4rem_minmax(0,1.3fr)_minmax(0,1.2fr)_11rem_7rem_9.5rem] xl:[grid-template-areas:'ring_title_meta_status_figure_btn']"

const BTN =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-3 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors [grid-area:btn]'
const OUTLINE = 'border-primary text-primary hover:bg-primary-soft'
const FILLED = 'border-primary bg-primary text-primary-foreground hover:opacity-90'

// Only a high accuracy is highlighted green, so a finished-but-poor row never shows a green 0%.
const HIGH_ACCURACY = 80

const STATUS_VIEW: Record<FeedStatus, { text: string; className: string; icon: typeof Check }> = {
  done: { text: 'Hoàn thành', className: 'bg-success-soft text-success-soft-foreground', icon: Check },
  doing: { text: 'Đang làm', className: 'bg-primary-soft text-primary-soft-foreground', icon: Play },
  incomplete: { text: 'Chưa hoàn thành', className: 'bg-muted text-muted-foreground', icon: BookOpen },
}

function Action({ item, status }: { item: FeedItem; status: FeedStatus }) {
  if (status === 'doing') {
    return (
      <Link to={feedHref(item)} className={cn(BTN, FILLED)}>
        <Play aria-hidden className="size-4" />
        Tiếp tục
      </Link>
    )
  }
  const full = item.latest.kind === 'full'
  return (
    <Link to={resultHref(item)} className={cn(BTN, OUTLINE)}>
      <BarChart3 aria-hidden className="size-4" />
      {full ? 'Xem kết quả' : 'Xem chi tiết'}
      <ArrowRight aria-hidden className="size-4" />
    </Link>
  )
}

export function HistoryPageRow({ item }: { item: FeedItem }) {
  const status = feedStatus(item)
  const view = STATUS_VIEW[status]
  const StatusIcon = view.icon
  const { current, total } = ringNumbers(item)
  const accuracy = feedAccuracy(item)
  const isFull = item.latest.kind === 'full'
  const complete = status === 'done'
  const isTest = item.mode === 'test'

  return (
    <li className={cn('grid items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4', AREAS)}>
      <div className="[grid-area:ring]">
        <ProgressRing
          fraction={total > 0 ? current / total : 0}
          label={`${current}/${total}`}
          size={64}
          arcClassName={complete ? 'stroke-success-soft-foreground' : 'stroke-primary'}
          trackClassName={complete ? 'stroke-success-soft-border/50' : 'stroke-primary-soft-border'}
        >
          <span className="text-[11px] leading-none">
            {current}/{total}
          </span>
        </ProgressRing>
      </div>

      <div className="min-w-0 space-y-1 [grid-area:title]">
        <p className="line-clamp-2 text-[15px] leading-snug font-bold wrap-break-word">{item.examTitle}</p>
        <span className="bg-primary-soft text-primary-soft-foreground inline-block rounded-md px-2 py-0.5 text-xs font-semibold">
          {isTest ? 'Thi thử' : 'Luyện tập'}
        </span>
      </div>

      <div className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm [grid-area:meta]">
        <span className="inline-flex items-center gap-1.5">
          <FileText aria-hidden className="size-4 shrink-0" />
          {scopeText(item)}
        </span>
        {item.durationSeconds !== null && item.durationSeconds > 0 && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock aria-hidden className="size-4 shrink-0" />
            {formatDuration(item.durationSeconds)}
          </span>
        )}
      </div>

      <span
        className={cn(
          'inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap [grid-area:status]',
          view.className,
        )}
      >
        <StatusIcon aria-hidden className="size-4" strokeWidth={status === 'done' ? 3 : 2} />
        {view.text}
      </span>

      <div className="text-right [grid-area:figure] md:text-left xl:text-left">
        <p className="text-muted-foreground text-xs">{isFull ? 'Điểm' : 'Độ chính xác'}</p>
        <p
          className={cn(
            'text-lg leading-tight font-extrabold tabular-nums',
            !isFull && accuracy !== null && accuracy >= HIGH_ACCURACY ? 'text-success-soft-foreground' : 'text-foreground',
          )}
        >
          {item.latest.kind === 'full' ? (item.latest.score ?? '—') : accuracy === null ? '—' : `${accuracy}%`}
        </p>
      </div>

      <Action item={item} status={status} />
    </li>
  )
}
