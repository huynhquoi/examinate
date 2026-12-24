import { CheckCircle2, Headphones } from 'lucide-react'
import { cn } from '@/lib/utils'
import { dictationItemLabel, formatAudioDuration } from '../dictation-group-label'
import type { DictationSegment } from '../dictation-types'
import { DictationPartBadge } from './dictation-part-badge'

type Props = {
  segment: DictationSegment
  onOpen: (segment: DictationSegment) => void
}

export function DictationSegmentCard({ segment, onOpen }: Props) {
  const done = segment.attempts > 0

  return (
    <button
      type="button"
      onClick={() => onOpen(segment)}
      className={cn(
        'border-border bg-card hover:border-primary-soft-border flex min-h-14 w-full flex-col gap-2 rounded-2xl border-[1.5px] p-4 text-left shadow-sm transition-colors',
        done && 'border-success-soft-border bg-success-soft/40',
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <DictationPartBadge part={segment.part} />
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm tabular-nums">
          <Headphones aria-hidden className="size-4" />
          {formatAudioDuration(segment.audioDurationSeconds)}
        </span>
      </span>
      <span className="font-medium">{dictationItemLabel(segment.part, segment.seq)}</span>
      <span className="text-muted-foreground truncate text-sm">
        {segment.examTitle} · Part {segment.part}
      </span>
      <span className="flex items-center gap-1.5 text-sm">
        {done && segment.best !== null ? (
          <>
            <CheckCircle2 aria-hidden className="text-success-soft-foreground size-4 shrink-0" />
            <span className="tabular-nums">
              Đã làm {segment.attempts} lần · tốt nhất {segment.best.correct}/{segment.best.total}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">Chưa làm</span>
        )}
      </span>
    </button>
  )
}
