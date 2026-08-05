/**
 * Bảng theo dõi lớp đang thi. Tự làm mới mỗi 30s (`useAttempts`).
 *
 * `status` trong DB KHÔNG tự đổi thành `expired` khi quá hạn — không có ai chạy
 * `UPDATE` cho việc đó, và cron chỉ chấm bài quá hạn ĐÃ bắt đầu. Nên "hết hạn" phải
 * được suy ra khi hiển thị: `pending` + quá `expires_at` = em này không kịp mở link.
 */
import { cn } from '@/lib/utils'
import { displayStatus, type StatusTone } from '../attempt-display-status'
import type { AttemptRow } from '../use-attempts'

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'

const TONE: Record<StatusTone, string> = {
  idle: 'bg-muted text-muted-foreground',
  live: 'bg-primary/10 text-primary',
  done: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  dead: 'bg-destructive/10 text-destructive',
}

type Props = {
  attempts: AttemptRow[]
  onDelete: (a: AttemptRow) => void
  deleting: boolean
}

export function AttemptStatusTable({ attempts, onDelete, deleting }: Props) {
  const now = Date.now()

  return (
    <div className="border-border overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="p-2 text-left font-medium">Học sinh</th>
            <th className="p-2 text-left font-medium">Link</th>
            <th className="p-2 text-left font-medium">Trạng thái</th>
            <th className="p-2 text-left font-medium">Bắt đầu</th>
            <th className="p-2 text-left font-medium">Nộp</th>
            <th className="p-2 text-left font-medium">Điểm</th>
            {/* Nhập lại tên = vào lại bài. F5 KHÔNG làm số này tăng (trang thi nhớ
                token), nên > 0 nghĩa là có người thật sự gõ tên ở một máy khác. */}
            <th className="p-2 text-left font-medium" title="Số lần nhập lại họ tên để vào bài này">
              Vào lại
            </th>
            <th className="p-2" />
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => {
            const st = displayStatus(a, now)
            const started = a.listening_started_at ?? a.reading_started_at
            return (
              <tr key={a.id} className="border-border border-t">
                <td className="p-2">
                  {a.student?.full_name ?? '—'}
                  {a.student?.student_code && (
                    <span className="text-muted-foreground ml-1.5 text-xs">
                      {a.student.student_code}
                    </span>
                  )}
                </td>
                <td className="text-muted-foreground p-2 text-xs">
                  {a.link?.label ?? (a.link !== null ? 'Link không tên' : '—')}
                </td>
                <td className="p-2">
                  <span className={cn('rounded px-2 py-0.5 text-xs font-medium', TONE[st.tone])}>
                    {st.label}
                  </span>
                </td>
                <td className="text-muted-foreground p-2 text-xs">{time(started)}</td>
                <td className="text-muted-foreground p-2 text-xs">{time(a.submitted_at)}</td>
                <td className="p-2 text-xs">
                  {a.total_score !== null ? (
                    <strong>{a.total_score}</strong>
                  ) : a.scaled_reading !== null ? (
                    // Đề Reading-only cố ý để `total_score` NULL (§ grade_attempt) —
                    // vẫn phải hiện điểm Reading, bằng không GV tưởng chưa chấm.
                    <>
                      R <strong>{a.scaled_reading}</strong>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="p-2 text-xs">
                  {a.rejoin_count > 0 ? (
                    <strong
                      className="text-amber-700 dark:text-amber-500"
                      title="Có người nhập lại họ tên để vào bài này — có thể là em ấy đổi máy, có thể là người khác"
                    >
                      {a.rejoin_count}×
                    </strong>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="p-2 text-right">
                  {/* Bài đã nộp không xoá được — chặn cả ở `useDeleteAttempt`. */}
                  {a.status !== 'submitted' && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => onDelete(a)}
                      className="text-destructive hover:bg-destructive/10 rounded px-2 py-1 text-xs font-medium disabled:opacity-50"
                    >
                      Xoá lượt
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
