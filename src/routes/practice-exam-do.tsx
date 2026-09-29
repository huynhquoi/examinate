/**
 * `/practice/:examId/do?parts=..&timer=..` (phase 01) — trang làm bài luyện tập.
 * KHÔNG breadcrumb (phase 03 ẩn), KHÔNG nút back trong trang kể cả màn lỗi (user
 * chốt — plan.md "Quyết định đã chốt thêm": bỏ nút "Về trang đề" ở màn lỗi `do`) —
 * lối ra hợp lệ DUY NHẤT ngoài modal xác nhận là nộp bài/tự nộp hết giờ.
 *
 * Guard (`useLeaveAttemptGuard`, phase 00) + dialog render ở MỌI trạng thái route —
 * kể cả `starting`/`error` (Requirements phase-01.md: "chặn đơn giản, một luật").
 *
 * Query sai (`usePracticeStartSession` trả `status: 'invalid'`) CỐ Ý KHÔNG dùng
 * `<Navigate>` thẳng: `<Navigate>` tự gọi `navigate()` trong effect riêng của nó, lúc
 * đó `allowRef` của guard vẫn `false` — blocker sẽ hiểu nhầm đây là một lượt RỜI TRANG
 * cần xác nhận và hiện modal ngay khi vào bằng URL sai (chưa ai bấm gì cả). Effect
 * dưới đây tự gọi `allowLeave()` TRƯỚC `navigate(replace)` để tự-sửa URL không bị chặn
 * — cùng khuôn với `onSubmitted`.
 */
import { useCallback, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { PracticeDoingView } from '@/features/practice/components/practice-doing-view'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'
import type { PracticeResult } from '@/features/practice/practice-types'
import { usePracticeStartSession } from '@/features/practice/use-practice-start-session'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function PracticeExamDo() {
  const { examId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const search = searchParams.toString()
  const navigate = useNavigate()
  const { exam, identityToken } = usePracticeExamOutlet()
  const { allowLeave, dialogProps } = useLeaveAttemptGuard()
  const sessionState = usePracticeStartSession(identityToken, exam, search)

  // Query sai → tự sửa về trang đề, KHÔNG qua `<Navigate>` thẳng (xem doc-comment đầu file).
  useEffect(() => {
    if (sessionState.status !== 'invalid') return
    allowLeave()
    navigate(`/practice/${examId}`, { replace: true })
  }, [sessionState.status, allowLeave, navigate, examId])

  const onSubmitted = useCallback(
    (result: PracticeResult) => {
      allowLeave()
      navigate(`/practice/${examId}/result`, { replace: true, state: { examId, result } })
    },
    [allowLeave, navigate, examId],
  )

  let content: React.ReactNode = null

  if (sessionState.status === 'starting' || sessionState.status === 'invalid') {
    content = (
      <Centered>
        <div className="flex flex-col items-center gap-2 text-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          <p className="text-muted-foreground text-sm">Đang bắt đầu…</p>
        </div>
      </Centered>
    )
  } else if (sessionState.status === 'error') {
    content = (
      <Centered>
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">{sessionState.message}</p>
            <Button type="button" variant="outline" onClick={sessionState.retry}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      </Centered>
    )
  } else {
    content = (
      <PracticeDoingView
        key={`${examId}:${search}`}
        identityToken={identityToken}
        screen={sessionState.input}
        onSubmitted={onSubmitted}
      />
    )
  }

  return (
    <>
      {content}
      <LeaveAttemptConfirmDialog {...dialogProps} />
    </>
  )
}
