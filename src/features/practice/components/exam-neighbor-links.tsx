import { Link } from 'react-router-dom'
import type { ExamNeighbors } from '../practice-exam-api'

const LINK = 'hover:bg-muted flex min-w-0 flex-1 flex-col rounded-lg border border-border p-3 text-sm pointer-coarse:min-h-11'

export function ExamNeighborLinks({ neighbors }: { neighbors: ExamNeighbors | undefined }) {
  if (!neighbors || (!neighbors.prev && !neighbors.next)) return null

  return (
    <nav aria-label="Đề trước và đề sau" className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row">
      {neighbors.prev ? (
        <Link to={`/practice/${neighbors.prev.id}`} className={LINK}>
          <span className="text-muted-foreground text-xs">← Đề trước</span>
          <span className="line-clamp-1 font-medium">{neighbors.prev.title}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {neighbors.next && (
        <Link to={`/practice/${neighbors.next.id}`} className={`${LINK} sm:items-end sm:text-right`}>
          <span className="text-muted-foreground text-xs">Đề sau →</span>
          <span className="line-clamp-1 font-medium">{neighbors.next.title}</span>
        </Link>
      )}
    </nav>
  )
}
