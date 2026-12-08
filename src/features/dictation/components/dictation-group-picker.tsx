import { CheckCircle2, Headphones, Inbox } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { DictationGroup } from '../dictation-types'
import { groupProgressKey, type GroupProgress } from '../use-dictation-exam-progress'

type Props = {
  groups: DictationGroup[]
  progress: Map<string, GroupProgress> | null
  onSelectGroup: (group: DictationGroup) => void
}

const PART_TITLE: Record<number, string> = {
  1: 'Mô tả tranh',
  2: 'Hỏi – đáp',
  3: 'Đoạn hội thoại',
  4: 'Bài nói',
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function itemLabel(part: number, seq: number): string {
  if (part === 3) return `Hội thoại ${seq}`
  if (part === 4) return `Bài nói ${seq}`
  return `Câu ${seq}`
}

export function DictationGroupPicker({ groups, progress, onSelectGroup }: Props) {
  if (groups.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-2 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">Đề này chưa có transcript phần nghe.</p>
        </CardContent>
      </Card>
    )
  }

  const parts = [...new Set(groups.map((g) => g.part))].sort((a, b) => a - b)

  return (
    <div className="space-y-6">
      {parts.map((part) => {
        const items = groups.filter((g) => g.part === part)
        const done = progress
          ? items.filter((g) => progress.has(groupProgressKey(g.part, g.orderIndex))).length
          : null
        return (
          <section key={part} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Part {part} · {PART_TITLE[part] ?? ''}
              </h2>
              {done !== null && (
                <span className="text-muted-foreground text-sm tabular-nums">
                  Đã làm {done}/{items.length}
                </span>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((group, i) => {
                const p = progress?.get(groupProgressKey(group.part, group.orderIndex))
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => onSelectGroup(group)}
                    className={cn(
                      'border-border bg-card hover:border-primary flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left transition-colors',
                      p && 'border-success-soft-border',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {p && <CheckCircle2 aria-hidden className="text-success-soft-foreground size-4 shrink-0" />}
                      <span className="font-medium">{itemLabel(part, i + 1)}</span>
                      {p && (
                        <span className="text-muted-foreground text-sm tabular-nums">
                          tốt nhất {p.bestCorrect}/{p.blanksTotal}
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm tabular-nums">
                      <Headphones aria-hidden className="size-4" />
                      {formatDuration(group.audioDurationSeconds)}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
