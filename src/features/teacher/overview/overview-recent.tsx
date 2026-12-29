import { Link } from 'react-router-dom'
import type { RecentItem } from './use-admin-overview'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

const KIND_LABELS = { full: 'Cả đề', part: 'Theo Part', dictation: 'Nghe điền từ' } as const

const attemptPath = (item: RecentItem) =>
  `/admin/students/${item.studentId}/${item.kind === 'dictation' ? 'dictation' : 'practice'}/${item.id}`

export function OverviewRecent({ recent }: { recent: RecentItem[] }) {
  return (
    <section aria-labelledby="overview-recent" className="space-y-2">
      <h2 id="overview-recent" className="text-lg font-bold">
        Bài nộp gần đây
      </h2>
      {recent.length === 0 ? (
        <p className="text-muted-foreground text-sm">Chưa có học viên nào nộp bài.</p>
      ) : (
        <ul className="border-border divide-border divide-y-[1.5px] overflow-hidden rounded-xl border-[1.5px]">
          {recent.map((item) => (
            <li key={item.id}>
              <Link to={attemptPath(item)} className="hover:bg-accent flex items-center gap-4 px-4 py-3 text-sm">
                <span className="min-w-0 grow">
                  <span className="block truncate font-medium">{item.studentName}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {KIND_LABELS[item.kind]} · {item.examTitle}
                  </span>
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
      )}
    </section>
  )
}
