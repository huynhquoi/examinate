import { DialogFrame } from '@/components/dialog-frame'
import { Badge } from '@/components/ui/badge'
import { ErrorNote } from '../components/error-note'
import { assignmentScope, formatDateTime, STATUS_BADGE } from './assignment-status'
import { useAssignmentProgress, type AssignmentRow } from './use-assignments'

export function AssignmentProgressDialog({ row, onClose }: { row: AssignmentRow; onClose: () => void }) {
  const progress = useAssignmentProgress(row.id)
  const students = progress.data

  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title={row.target_name}>
      <div className="space-y-3">
        <p className="text-muted-foreground text-sm">
          {row.class_name} · {assignmentScope(row)} · hạn {formatDateTime(row.due_at)}
        </p>
        <ErrorNote error={progress.error} fallback="Không tải được tiến độ bài giao." />
        {progress.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {students?.length === 0 && <p className="text-muted-foreground text-sm">Lớp chưa có học viên nào.</p>}
        {students && students.length > 0 && (
          <ul className="divide-border divide-y">
            {students.map((s) => (
              <li key={s.student_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{s.full_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {s.completed_at !== null && `Xong lúc ${formatDateTime(s.completed_at)}`}
                    {s.completed_at === null && s.words_learned !== null && `Đã học ${s.words_learned}/${row.new_words} từ mới`}
                  </p>
                </div>
                <Badge variant={STATUS_BADGE[s.status].variant}>{STATUS_BADGE[s.status].label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DialogFrame>
  )
}
