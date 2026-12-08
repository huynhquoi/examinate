import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { EditableGroup } from '../edit-types'

export type EditStatus = 'clean' | 'dirty' | 'saved'

const SQUARE: Record<EditStatus, string> = {
  clean: 'bg-muted border-border text-muted-foreground',
  dirty: 'bg-destructive/15 border-destructive/60 text-destructive',
  saved: 'bg-success-soft border-success-soft-border text-success-soft-foreground',
}

const STATUS_TEXT: Record<EditStatus, string> = {
  clean: 'chưa sửa',
  dirty: 'đã sửa, CHƯA LƯU',
  saved: 'vừa lưu',
}

const LEGEND: EditStatus[] = ['clean', 'dirty', 'saved']

type Props = {
  groups: EditableGroup[]
  statusByGroup: Map<string, EditStatus>
  currentPart: number | null
  onJump: (questionNo: number) => void
}

export function EditNavigator({ groups, statusByGroup, currentPart, onJump }: Props) {
  const parts = [...new Set(groups.map((g) => g.part))].sort((a, b) => a - b)
  const dirtyCount = [...statusByGroup.values()].filter((s) => s === 'dirty').length
  const [open, setOpen] = useState(false)

  return (
    <Card className="py-4">
      <CardContent className="space-y-3 px-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Danh sách câu</p>
          <p className="text-muted-foreground text-xs">
            {dirtyCount > 0 ? `${dirtyCount} nhóm chưa lưu` : 'Không có thay đổi chưa lưu'} · bấm để
            tới câu đó
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'Ẩn danh sách câu' : 'Hiện danh sách câu'}
          className="text-muted-foreground hover:bg-accent -mt-1 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-md pointer-coarse:size-11 lg:hidden"
        >
          <ChevronDown aria-hidden className={cn('size-5 transition-transform', open && 'rotate-180')} />
        </button>
      </div>

      <div className={cn('space-y-3', !open && 'hidden lg:block')}>
      {parts.map((part) => (
        <div key={part} className="space-y-1.5">
          <p
            className={cn(
              'text-sm font-medium',
              part === currentPart ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            Part {part}
          </p>
          <div className="flex flex-wrap gap-1">
            {groups
              .filter((g) => g.part === part)
              .flatMap((g) =>
                g.questions.map((q) => ({ q, status: statusByGroup.get(g.id) ?? 'clean' })),
              )
              .sort((a, b) => a.q.question_no - b.q.question_no)
              .map(({ q, status }) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onJump(q.question_no)}
                  title={`Câu ${q.question_no} — ${STATUS_TEXT[status]}`}
                  aria-label={`Câu ${q.question_no}, ${STATUS_TEXT[status]}`}
                  className={cn(
                    'h-8 w-8 rounded border text-sm font-medium tabular-nums pointer-coarse:size-10',
                    'hover:ring-ring transition-shadow hover:ring-2',
                    SQUARE[status],
                  )}
                >
                  {q.question_no}
                </button>
              ))}
          </div>
        </div>
      ))}

      <div className="border-border flex flex-wrap gap-x-3 gap-y-1 border-t pt-2">
        {LEGEND.map((status) => (
          <span key={status} className="text-muted-foreground flex items-center gap-1 text-xs">
            <span className={cn('inline-block h-3 w-3 rounded border', SQUARE[status])} />
            {STATUS_TEXT[status]}
          </span>
        ))}
      </div>
      </div>
      </CardContent>
    </Card>
  )
}
