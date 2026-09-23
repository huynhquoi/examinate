/**
 * Nút xoá hẳn một đề. Cùng nếp xác nhận hai bước như `PublishToggle` (rút đề):
 * bấm lần một chỉ hiện hộp cảnh báo, bấm lần hai (nút đỏ) mới thật sự xoá.
 *
 * Server tự chặn nếu đề còn lượt luyện tập (409 `has_practice_attempts`, xem
 * `delete-exam`) — nút này không tự đoán trước, chỉ hiện lại đúng lý do server trả về.
 */
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useDeleteExam } from './use-delete-exam'

type Props = {
  examId: string
  examTitle: string
  /**
   * State xác nhận do CHA điều khiển — dùng khi trigger nằm ở nơi khác component này
   * không vẽ ra (menu 3 chấm trong danh sách đề, xem `exam-row.tsx`). Không truyền thì
   * tự quản lý state như cũ.
   */
  confirming?: boolean
  onConfirmingChange?: (value: boolean) => void
  /** true: không tự vẽ nút trigger — cha đặt trigger ở nơi khác (menu item). */
  hideTrigger?: boolean
}

export function DeleteExamButton({
  examId,
  examTitle,
  confirming: confirmingProp,
  onConfirmingChange,
  hideTrigger = false,
}: Props) {
  const deleteExam = useDeleteExam()
  const [confirmingState, setConfirmingState] = useState(false)
  const confirming = confirmingProp ?? confirmingState
  const setConfirming = onConfirmingChange ?? setConfirmingState
  const error = deleteExam.error instanceof Error ? deleteExam.error.message : null

  if (!confirming) {
    if (hideTrigger) return null
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="text-destructive hover:bg-destructive/10"
        onClick={() => setConfirming(true)}
      >
        <Trash2 />
        Xoá đề
      </Button>
    )
  }

  return (
    <Card className="w-full border-destructive/40 bg-destructive/5">
      <CardContent className="space-y-2">
        <p className="text-sm font-medium text-destructive">
          Xoá hẳn đề &quot;{examTitle}&quot;? Media (audio, ảnh) và toàn bộ câu hỏi sẽ mất theo,
          KHÔNG hoàn tác được.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deleteExam.isPending}
            onClick={() =>
              deleteExam.mutate({ examId }, { onSuccess: () => setConfirming(false) })
            }
          >
            <Trash2 />
            {deleteExam.isPending ? 'Đang xoá…' : 'Xoá hẳn'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={deleteExam.isPending}
            onClick={() => setConfirming(false)}
          >
            Thôi
          </Button>
        </div>
        {error !== null && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}
