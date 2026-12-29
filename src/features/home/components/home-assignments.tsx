import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { studyScopeLabel } from '@/features/practice/exam-activity'
import { buildPracticeDoSearch } from '@/features/practice/practice-step-params'
import type { HomeAssignment } from '../home-types'

const DUE = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

const STATUS = {
  done: { label: 'Đã xong', variant: 'success' },
  late: { label: 'Đã xong · trễ hạn', variant: 'reading' },
  overdue: { label: 'Quá hạn', variant: 'destructive' },
  pending: null,
} as const

function scopeText(a: HomeAssignment): string {
  if (a.kind === 'vocab_book') return `Học ${a.newWords} từ mới · đã học ${a.wordsLearned ?? 0}`
  return a.parts === null ? 'Thi thử cả đề' : `Thi thử ${studyScopeLabel(a.parts)} trong cùng một lượt`
}

// Never /do: opening that page starts the 120-minute clock.
function assignmentPath(a: HomeAssignment): string {
  if (a.kind === 'vocab_book') return `/vocab/books/${a.targetId}`
  return a.parts === null
    ? `/practice/${a.targetId}`
    : `/practice/${a.targetId}/setup${buildPracticeDoSearch(a.parts, null)}`
}

export function HomeAssignments({ assignments }: { assignments: HomeAssignment[] }) {
  if (assignments.length === 0) return null
  return (
    <section aria-labelledby="home-assignments" className="w-full space-y-3">
      <h2 id="home-assignments" className="text-lg font-bold">
        Bài được giao
      </h2>
      <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {assignments.map((a) => {
          const status = STATUS[a.status]
          return (
            <li
              key={a.id}
              className="border-border bg-card flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] p-4"
            >
              <div className="min-w-0 flex-1 space-y-1 text-sm">
                <p className="break-words font-semibold">{a.targetName}</p>
                <p className="text-muted-foreground text-xs">{scopeText(a)}</p>
                <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                  Hạn {DUE.format(new Date(a.dueAt))}
                  {status && <Badge variant={status.variant}>{status.label}</Badge>}
                </p>
              </div>
              {a.completedAt === null && (
                <Link
                  to={assignmentPath(a)}
                  aria-label={`${a.kind === 'exam' ? 'Làm bài' : 'Học từ'}: ${a.targetName}`}
                  className="bg-primary text-primary-foreground inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold hover:opacity-90 pointer-coarse:min-h-11"
                >
                  {a.kind === 'exam' ? 'Làm bài' : 'Học từ'}
                  <ArrowRight className="size-4" />
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
