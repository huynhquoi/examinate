/**
 * Bảng theo dõi lớp đang thi. Tự làm mới mỗi 30s (`useAttempts`).
 *
 * `status` trong DB KHÔNG tự đổi thành `expired` khi quá hạn — không có ai chạy
 * `UPDATE` cho việc đó, và cron chỉ chấm bài quá hạn ĐÃ bắt đầu. Nên "hết hạn" phải
 * được suy ra khi hiển thị: `pending` + quá `expires_at` = em này không kịp mở link.
 */
import type { VariantProps } from 'class-variance-authority'
import { Trash2 } from 'lucide-react'
import { Badge, type badgeVariants } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { displayStatus, type StatusTone } from '../attempt-display-status'
import type { AttemptRow } from '../use-attempts'

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'

/**
 * Bảng ánh xạ trạng thái lượt thi → variant `Badge`, cùng nếp với `exam-link-row.tsx`
 * (Key Insight #3, phase 05): viết một lần, không rải `if` màu theo từng ô.
 */
const STATUS_TONE_VARIANT: Record<
  StatusTone,
  NonNullable<VariantProps<typeof badgeVariants>['variant']>
> = {
  idle: 'muted',
  live: 'default',
  done: 'success',
  dead: 'destructive',
}

type Props = {
  attempts: AttemptRow[]
  onDelete: (a: AttemptRow) => void
  deleting: boolean
}

export function AttemptStatusTable({ attempts, onDelete, deleting }: Props) {
  const now = Date.now()

  return (
    <div className="overflow-hidden rounded-xl border-[1.5px] border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Học sinh</TableHead>
            <TableHead>Link</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead>Bắt đầu</TableHead>
            <TableHead>Nộp</TableHead>
            <TableHead>Điểm</TableHead>
            {/* Nhập lại tên = vào lại bài. F5 KHÔNG làm số này tăng (trang thi nhớ
                token), nên > 0 nghĩa là có người thật sự gõ tên ở một máy khác. */}
            <TableHead title="Số lần nhập lại họ tên để vào bài này">Vào lại</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {attempts.map((a) => {
            const st = displayStatus(a, now)
            const started = a.listening_started_at ?? a.reading_started_at
            return (
              <TableRow key={a.id}>
                <TableCell>
                  {a.student?.full_name ?? '—'}
                  {a.student?.student_code && (
                    <span className="ml-1.5 text-sm text-muted-foreground">
                      {a.student.student_code}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {a.link?.label ?? (a.link !== null ? 'Link không tên' : '—')}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_TONE_VARIANT[st.tone]}>{st.label}</Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{time(started)}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {time(a.submitted_at)}
                </TableCell>
                <TableCell className="text-sm">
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
                </TableCell>
                <TableCell className="text-sm">
                  {a.rejoin_count > 0 ? (
                    <strong
                      className="text-destructive"
                      title="Có người nhập lại họ tên để vào bài này — có thể là em ấy đổi máy, có thể là người khác"
                    >
                      {a.rejoin_count}×
                    </strong>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {/* Bài đã nộp không xoá được — chặn cả ở `useDeleteAttempt`. */}
                  {a.status !== 'submitted' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10"
                      disabled={deleting}
                      onClick={() => onDelete(a)}
                    >
                      <Trash2 />
                      Xoá lượt
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
