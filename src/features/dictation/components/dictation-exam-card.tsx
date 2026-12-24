import { BarChart3, CheckCircle2, Headphones, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { DictationExamProgress } from '../dictation-exam-progress-api'

type Props = {
  examId: string
  title: string
  // null = progress unknown (loading or unavailable): the card still opens the exam.
  progress: DictationExamProgress | null | undefined
  loading: boolean
  onOpen: (path: string) => void
}

type Status = 'idle' | 'doing' | 'done'

const PILL =
  'inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap'
const BUTTON =
  'inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg border-[1.5px] px-4 py-2 text-sm font-semibold transition-colors @md:w-auto @md:min-w-36'

const STATUS_LABEL: Record<Status, string> = {
  idle: 'Chưa làm',
  doing: 'Đang làm',
  done: 'Đã hoàn thành',
}

function statusOf(p: DictationExamProgress | null | undefined): Status {
  if (!p || p.total === 0 || p.done === 0) return 'idle'
  return p.done >= p.total ? 'done' : 'doing'
}

export function DictationExamCard({ examId, title, progress, loading, onOpen }: Props) {
  const status = statusOf(progress)
  const known = progress != null
  const total = progress?.total ?? 0
  const percent = total > 0 ? Math.round(((progress?.done ?? 0) / total) * 100) : 0
  const done = status === 'done'
  const examPath = `/dictation/${examId}`
  const startPath = progress?.nextGroupId ? `${examPath}/${progress.nextGroupId}` : examPath

  const label = !known
    ? loading
      ? 'Đang tải tiến độ…'
      : 'Mở đề để luyện nghe'
    : status === 'idle'
      ? 'Chưa bắt đầu'
      : done
        ? `Hoàn thành ${progress.done} / ${total} đoạn`
        : `Đã làm ${progress.done} / ${total} đoạn`

  return (
    <article
      className={cn(
        '@container bg-card flex flex-col gap-3 rounded-2xl border-[1.5px] p-4 shadow-sm sm:p-5',
        done
          ? 'border-success-soft-border bg-success-soft/40'
          : status === 'doing'
            ? 'border-primary-soft-border'
            : 'border-border',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <Link to={examPath} className="min-w-0 text-base leading-snug font-bold wrap-break-word hover:underline">
          {title}
        </Link>
        {known && (
          <span
            className={cn(
              PILL,
              status === 'idle' && 'border-border bg-secondary text-muted-foreground',
              status === 'doing' &&
                'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300',
              done && 'border-success-soft-border bg-success-soft text-success-soft-foreground',
            )}
          >
            {done && <CheckCircle2 aria-hidden className="size-3.5" />}
            {STATUS_LABEL[status]}
          </span>
        )}
      </div>

      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <Headphones aria-hidden className="size-3.5" />
        {known && total > 0 ? `${total} đoạn nghe · Part 1–4` : 'Part 1–4'}
      </p>

      <div className="flex flex-col gap-3 @md:flex-row @md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            aria-hidden
            className={cn(
              'grid size-12 shrink-0 place-items-center rounded-xl',
              done ? 'bg-success-soft text-success-soft-foreground' : 'bg-primary-soft text-primary-soft-foreground',
            )}
          >
            <Headphones className="size-6" />
          </span>
          <div className="bg-secondary/70 min-w-0 flex-1 rounded-xl px-3 py-2">
            <div className="flex items-baseline justify-between gap-2 text-sm font-semibold">
              <span className="min-w-0">{label}</span>
              {known && <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{percent}%</span>}
            </div>
            <div
              role="progressbar"
              aria-label="Tiến độ nghe điền từ"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="bg-border mt-1.5 h-2 overflow-hidden rounded-full"
            >
              <div
                className={cn(
                  'h-full rounded-full transition-[width]',
                  done ? 'bg-success-soft-foreground' : 'bg-primary-ink',
                )}
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        </div>

        {done ? (
          <button
            type="button"
            onClick={() => onOpen(examPath)}
            className={cn(BUTTON, 'border-success-soft-foreground text-success-soft-foreground hover:bg-success-soft')}
          >
            <BarChart3 aria-hidden className="size-4" />
            Xem kết quả
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpen(startPath)}
            className={cn(
              BUTTON,
              status === 'doing'
                ? 'bg-primary text-primary-foreground border-primary hover:opacity-90 active:border-primary-pressed active:bg-primary-pressed'
                : 'border-primary text-primary hover:bg-primary-soft active:bg-primary-soft-border/60',
            )}
          >
            <Play aria-hidden className="size-4" />
            {status === 'doing' ? 'Tiếp tục nghe' : known ? 'Bắt đầu nghe' : 'Nghe điền từ'}
          </button>
        )}
      </div>
    </article>
  )
}
