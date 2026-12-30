import { Link } from 'react-router-dom'
import { assignmentScope, formatDateTime } from '../assignments/assignment-status'
import type { ClassOverview } from '../use-classes'

export function ClassAssignmentsWatch({ overview }: { overview: ClassOverview }) {
  return (
    <section className="border-border bg-card rounded-xl border-[1.5px] p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Bài giao cần theo dõi</h2>
      {overview.assignments.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">Không có bài giao nào cần theo dõi.</p>
      ) : (
        <ul className="divide-border mt-2 divide-y">
          {overview.assignments.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <Link to={`assignments/${a.id}`} className="block truncate font-medium hover:underline pointer-coarse:py-2">
                  {a.name}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {assignmentScope({ kind: a.kind, parts: a.parts, new_words: a.newWords })} ·{' '}
                  {new Date(a.dueAt) < new Date() ? 'Đã hết hạn' : 'Hạn'} {formatDateTime(a.dueAt)}
                </p>
              </div>
              <p className="shrink-0 tabular-nums">
                {a.finished}/{overview.students} xong
              </p>
            </li>
          ))}
        </ul>
      )}
      <Link to="?tab=assignments" className="text-primary mt-2 inline-block py-1.5 text-sm font-medium hover:underline">
        Xem bài giao
      </Link>
    </section>
  )
}
