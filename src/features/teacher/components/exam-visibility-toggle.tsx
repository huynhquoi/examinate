/**
 * Nút Ẩn / Hiện một đề. Thay hai công tắc tách rời của đường thi cũ (gộp lại vì giờ
 * chỉ còn MỘT cờ `is_disabled` duy nhất trên `exams`).
 *
 * ─── XÁC NHẬN Ở CHIỀU HIỆN, KHÔNG PHẢI CHIỀU ẨN ────────────────────────────
 *
 * ẨN đề (`is_disabled = true`) không hại ai: đề biến khỏi hub/dictation cho lượt luyện
 * MỚI, còn lượt đang làm dở vẫn nộp được và lượt đã nộp vẫn xem lại được vĩnh viễn
 * (§8/§9). HIỆN đề thì ngược lại — mọi học viên ĐÃ ĐỊNH DANH (token sống vĩnh viễn,
 * dùng chung mọi đề) xem được đáp án, giải thích, và nếu đề có phần nghe Part 3/4,
 * cả transcript qua Luyện nghe điền từ — ngay lập tức, không cần GV mở gì thêm. Hộp
 * xác nhận PHẢI ở chiều HIỆN.
 */
import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useSetExamDisabled } from '../use-exams'

type Props = {
  examId: string
  disabled: boolean
  /**
   * State xác nhận do CHA điều khiển — dùng khi trigger nằm ở nơi khác component này
   * không vẽ ra (menu 3 chấm trong danh sách đề, xem `exam-row.tsx`). Không truyền thì
   * tự quản lý state như cũ (trang sửa đề vẫn dùng y nguyên).
   */
  confirming?: boolean
  onConfirmingChange?: (value: boolean) => void
  /** true: không tự vẽ nút trigger — cha đặt trigger ở nơi khác (menu item). */
  hideTrigger?: boolean
}

export function ExamVisibilityToggle({
  examId,
  disabled,
  confirming: confirmingProp,
  onConfirmingChange,
  hideTrigger = false,
}: Props) {
  const setDisabled = useSetExamDisabled()
  const [confirmingState, setConfirmingState] = useState(false)
  const confirming = confirmingProp ?? confirmingState
  const setConfirming = onConfirmingChange ?? setConfirmingState
  const error = setDisabled.error instanceof Error ? setDisabled.error.message : null

  // Đề đang ẨN → nút Hiện đề, có xác nhận.
  if (disabled) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {!confirming ? (
          hideTrigger ? null : (
            <Button type="button" size="sm" onClick={() => setConfirming(true)}>
              Hiện đề
            </Button>
          )
        ) : (
          <Card className="w-full border-destructive/40 bg-destructive/5">
            <CardContent className="space-y-2">
              <p className="flex items-start gap-1.5 text-sm font-medium text-destructive">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                Học viên đã định danh sẽ thấy đề, đáp án, giải thích và transcript.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={setDisabled.isPending}
                  onClick={() =>
                    setDisabled.mutate(
                      { examId, disabled: false },
                      { onSuccess: () => setConfirming(false) },
                    )
                  }
                >
                  {setDisabled.isPending ? 'Đang hiện…' : 'Tôi hiểu, vẫn hiện'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={setDisabled.isPending}
                  onClick={() => setConfirming(false)}
                >
                  Thôi
                </Button>
              </div>
              {error !== null && <p className="text-sm text-destructive">{error}</p>}
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  // Đề đang HIỆN → nút Ẩn đề, không cần xác nhận.
  if (hideTrigger) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={setDisabled.isPending}
        onClick={() => setDisabled.mutate({ examId, disabled: true })}
      >
        {setDisabled.isPending ? 'Đang ẩn…' : 'Ẩn đề'}
      </Button>
      {error !== null && <span className="text-sm text-destructive">{error}</span>}
    </div>
  )
}
