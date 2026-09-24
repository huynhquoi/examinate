/**
 * `/practice/:examId` — trang MỘT đề (phase 02, MỚI): tự tải theo `examId` qua
 * `practice-exam?action=detail` (Key Insight #2 — bookmark thẳng vào đây phải chạy,
 * hub giờ chỉ giữ trang hiện tại nên không còn gì để dò). Từ đây rẽ vào
 * `detail → picking → doing → review` (`usePracticeFlow`, KHÔNG đổi hành vi so với
 * bản trước phase 02, chỉ đổi điểm vào/ra — Risk Assessment).
 *
 * Tách hai component: `PracticeExamPage` xử lý các trạng thái tải đề (loading/cần
 * định danh/không tìm thấy/lỗi); `PracticeExamPageReady` chỉ mount SAU KHI đề đã có
 * — để `usePracticeFlow(exam, identityToken)` gọi được KHÔNG ĐIỀU KIỆN (rule of
 * hooks), không phải nhận `exam: PracticeExamCard | null` rồi tự xử lý `null` bên
 * trong.
 */
import { Loader2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { IdentifyForm } from '@/features/practice/components/identify-form'
import { PartPicker } from '@/features/practice/components/part-picker'
import { PracticeDoingView } from '@/features/practice/components/practice-doing-view'
import { PracticeExamDetail } from '@/features/practice/components/practice-exam-detail'
import { PracticeReview } from '@/features/practice/components/practice-review'
import type { PracticeExamCard } from '@/features/practice/practice-types'
import { usePracticeExamPage } from '@/features/practice/use-practice-exam-page'
import { usePracticeFlow } from '@/features/practice/use-practice-flow'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

type ReadyProps = {
  exam: PracticeExamCard
  identityToken: string
  onBackToHub: () => void
}

function PracticeExamPageReady({ exam, identityToken, onBackToHub }: ReadyProps) {
  const flow = usePracticeFlow(exam, identityToken)
  const { screen } = flow

  if (screen.kind === 'detail') {
    return (
      <PracticeExamDetail
        exam={exam}
        identityToken={identityToken}
        starting={flow.starting}
        onPracticeParts={(parts) => flow.pickParts(parts)}
        // Full test (phase 03): KHÔNG qua PartPicker — không có ô timer nào để
        // chọn (§3), "Bắt đầu" ở đây gọi thẳng RPC như "Luyện lại" (`startDirect`).
        onPracticeFullTest={() => flow.startDirect(null)}
        onBack={onBackToHub}
      />
    )
  }

  if (screen.kind === 'picking') {
    return (
      <Centered>
        <PartPicker
          examTitle={screen.examTitle}
          parts={screen.parts}
          starting={flow.starting}
          error={screen.error}
          onStart={(selfTimerSeconds) => flow.startPractice(screen.parts, selfTimerSeconds)}
          onCancel={flow.cancelPicking}
        />
      </Centered>
    )
  }

  if (screen.kind === 'doing') {
    return (
      <PracticeDoingView
        identityToken={identityToken}
        screen={screen}
        onDirtyChange={flow.setSessionDirty}
        onSubmitted={(result) => flow.onSubmitted(screen, result)}
      />
    )
  }

  // screen.kind === 'review'
  return (
    <PracticeReview
      result={screen.result}
      onPracticeAgain={() => flow.startDirect(screen.parts)}
      onBackToHub={onBackToHub}
    />
  )
}

export function PracticeExamPage() {
  const { examId = '' } = useParams()
  const navigate = useNavigate()
  const { state, identity } = usePracticeExamPage(examId)

  useBreadcrumbLabel(state.status === 'ready' ? state.exam.title : undefined)

  const backToHub = () => navigate('/practice')

  if (state.status === 'need-identify') {
    return (
      <Centered>
        <IdentifyForm
          onSubmit={identity.submitName}
          submitting={identity.submitting}
          rejected={identity.rejected}
          failed={identity.failed}
          onRetry={identity.retry}
        />
      </Centered>
    )
  }

  if (state.status === 'loading') {
    return (
      <Centered>
        <div className="flex flex-col items-center gap-2 text-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          <p className="text-muted-foreground text-sm">Đang tải…</p>
        </div>
      </Centered>
    )
  }

  if (state.status === 'unavailable') {
    return (
      <Centered>
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">Đề không còn mở.</p>
            <Button type="button" variant="outline" onClick={backToHub}>
              Quay lại danh sách đề
            </Button>
          </CardContent>
        </Card>
      </Centered>
    )
  }

  if (state.status === 'error') {
    return (
      <Centered>
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
      </Centered>
    )
  }

  // identity.token khác null CHẮC CHẮN ở đây — `usePracticeExamPage` chỉ set
  // `status: 'ready'` sau khi đã tải bằng đúng token đó (xem hook).
  return (
    <PracticeExamPageReady exam={state.exam} identityToken={identity.token as string} onBackToHub={backToHub} />
  )
}
