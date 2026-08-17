/**
 * Nút xoá hẳn một đề. Cùng nếp xác nhận hai bước như `PublishToggle` (rút đề):
 * bấm lần một chỉ hiện hộp cảnh báo, bấm lần hai (nút đỏ) mới thật sự xoá.
 *
 * Server tự chặn nếu đề còn lượt thi/luyện tập (409, xem `delete-exam`) — nút này
 * không tự đoán trước, chỉ hiện lại đúng lý do server trả về.
 */
import { useState } from 'react'
import { useDeleteExam } from './use-delete-exam'

type Props = {
  examId: string
  examTitle: string
}

export function DeleteExamButton({ examId, examTitle }: Props) {
  const deleteExam = useDeleteExam()
  const [confirming, setConfirming] = useState(false)
  const error = deleteExam.error instanceof Error ? deleteExam.error.message : null

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="border-border text-destructive hover:bg-destructive/10 rounded-lg border px-3 py-1.5 text-sm"
      >
        Xoá đề
      </button>
    )
  }

  return (
    <div className="border-destructive/40 bg-destructive/10 w-full space-y-2 rounded-lg border p-3">
      <p className="text-destructive text-sm font-medium">
        Xoá hẳn đề &quot;{examTitle}&quot;? Media (audio, ảnh) và toàn bộ câu hỏi sẽ mất theo,
        KHÔNG hoàn tác được.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={deleteExam.isPending}
          onClick={() =>
            deleteExam.mutate({ examId }, { onSuccess: () => setConfirming(false) })
          }
          className="bg-destructive text-destructive-foreground rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
        >
          {deleteExam.isPending ? 'Đang xoá…' : 'Xoá hẳn'}
        </button>
        <button
          type="button"
          disabled={deleteExam.isPending}
          onClick={() => setConfirming(false)}
          className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm"
        >
          Thôi
        </button>
      </div>
      {error !== null && <p className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
