import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { attemptScopeLabel, attemptScoreText } from '../exam-progress'
import type { usePracticeHistoryList } from '../use-practice-history'

const MAX_ROWS = 5

type Props = { state: ReturnType<typeof usePracticeHistoryList> }

function fmtDay(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}`
}

export function RecentHistoryPanel({ state }: Props) {
  const submitted =
    state.status === 'ready'
      ? state.attempts.filter((a) => a.submitted_at !== null).slice(0, MAX_ROWS)
      : []

  return (
    <Card className="gap-3 p-4">
      <h2 className="text-sm font-semibold">Lịch sử gần đây</h2>

      {state.status === 'loading' && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {state.status === 'error' && <p className="text-muted-foreground text-sm">{state.message}</p>}
      {state.status === 'ready' && submitted.length === 0 && (
        <p className="text-muted-foreground text-sm">Chưa có lượt nào đã nộp.</p>
      )}

      {submitted.length > 0 && (
        <ul className="space-y-1">
          {submitted.map((a) => (
            <li key={a.attempt_id}>
              <Link
                to={`/history/${a.attempt_id}`}
                className="hover:bg-accent block rounded-md px-2 py-1.5 transition-colors"
              >
                <span className="block truncate text-sm font-medium">{a.exam_title}</span>
                <span className="text-muted-foreground block text-xs tabular-nums">
                  {attemptScopeLabel(a.scope, a.parts)} · {attemptScoreText(a)} · {fmtDay(a.submitted_at as string)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link to="/history" className="text-primary text-sm font-medium hover:underline">
        Xem tất cả
      </Link>
    </Card>
  )
}
