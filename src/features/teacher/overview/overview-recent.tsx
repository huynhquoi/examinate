import { Link } from 'react-router-dom'
import { avatarInitial } from '@/lib/avatar-initial'
import type { RecentItem } from './use-learning-activity'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

const attemptPath = (item: RecentItem) =>
  `/admin/students/${item.studentId}/${item.kind === 'dictation' ? 'dictation' : 'practice'}/${item.id}`

function kindLabel({ kind, parts }: RecentItem) {
  if (kind === 'dictation') return 'Nghe điền từ'
  return kind === 'full' ? 'Thi thử · Cả đề' : `Thi thử · Part ${(parts ?? []).join(', ')}`
}

export function OverviewRecent({ recent, listId }: { recent: RecentItem[]; listId: string }) {
  if (recent.length === 0) return <p className="text-muted-foreground text-sm">Chưa có học viên nào nộp bài.</p>
  return (
    <ul id={listId} className="divide-border -mx-2 divide-y-[1.5px]">
      {recent.map((item) => (
        <li key={item.id}>
          <Link
            to={attemptPath(item)}
            className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg px-2 py-3 text-sm outline-none focus-visible:ring-2"
          >
            <span
              aria-hidden
              className="bg-primary-soft text-primary-soft-foreground flex size-9 shrink-0 items-center justify-center rounded-full font-semibold"
            >
              {avatarInitial(item.studentName)}
            </span>
            <span className="min-w-0 grow">
              <span className="block truncate font-medium">{item.studentName}</span>
              <span className="text-muted-foreground block truncate text-xs">{kindLabel(item)}</span>
              <span className="text-muted-foreground block truncate text-xs">{item.examTitle}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-medium tabular-nums">
                {item.score === null ? `${item.correct}/${item.total} đúng` : `${item.score} điểm`}
              </span>
              <time dateTime={item.submittedAt} className="text-muted-foreground block text-xs">
                {dateTime.format(new Date(item.submittedAt))}
              </time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
