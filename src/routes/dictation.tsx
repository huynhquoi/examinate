/**
 * `/dictation` — luyện nghe điền từ: chọn đề (chỉ đề có phần nghe) → chọn đoạn
 * Listening (Part 1-4) → nghe (`<audio controls>`, tua/dừng/nghe lại thoải mái,
 * kèm ảnh nếu có — chủ yếu Part 1) → điền từ bị đục khỏi transcript → bấm kiểm.
 *
 * Route CHỈ còn JSX — máy trạng thái nằm ở `use-dictation-flow.ts`, cùng tiền lệ
 * `practice.tsx`/`use-practice-flow.ts`.
 *
 * `/dictation/:examId` (URL) chỉ đánh dấu đang xem đề nào — cùng ngữ nghĩa
 * `/practice/:examId`, KHÔNG phải resume. Màn `doing` không có URL riêng: F5
 * giữa lúc điền vẫn mất bài điền (chấp nhận được — xem `use-dictation-flow.ts`).
 */
import { useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ClozeTranscript } from '@/features/dictation/components/cloze-transcript'
import { DictationExamPicker } from '@/features/dictation/components/dictation-exam-picker'
import { DictationGroupPicker } from '@/features/dictation/components/dictation-group-picker'
import { DictationPlayer } from '@/features/dictation/components/dictation-player'
import { useDictationFlow } from '@/features/dictation/use-dictation-flow'
import { PageHeader } from '@/components/page-header'

export function Dictation() {
  const { examId: urlExamId } = useParams()
  const navigate = useNavigate()
  const flow = useDictationFlow(urlExamId)
  const { screen } = flow

  // Nhãn động breadcrumb (`/dictation/:examId` → tên đề) — chỉ `groups`/`doing` mới
  // gắn với một đề cụ thể; `hub`/`loading`/`error` thì không.
  useBreadcrumbLabel(
    screen.kind === 'groups' || screen.kind === 'doing' ? screen.examTitle : undefined,
  )

  if (screen.kind === 'loading') {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
        <p className="text-muted-foreground text-sm">Đang tải…</p>
      </div>
    )
  }

  if (screen.kind === 'error') {
    return (
      <div className="w-full">
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">{screen.message}</p>
            <div className="flex flex-wrap justify-center gap-4">
              {screen.retryable && (
                <Button type="button" onClick={flow.retry} disabled={flow.pending}>
                  Thử lại
                </Button>
              )}
              {screen.origin === 'exam' && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    navigate('/dictation')
                    flow.backToHub()
                  }}
                >
                  Quay lại danh sách đề
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (screen.kind === 'hub') {
    return (
      <div className="w-full space-y-4">
        <DictationExamPicker
          exams={screen.exams}
          pending={flow.pending}
          onOpenExam={(examId) => {
            navigate(`/dictation/${examId}`)
            flow.selectExam(screen.exams, examId)
          }}
        />
      </div>
    )
  }

  if (screen.kind === 'groups') {
    return (
      <div className="w-full space-y-4">
        <PageHeader
          title={screen.examTitle}
          back={{
            label: 'Đề khác',
            onClick: () => {
              navigate('/dictation')
              flow.backToHub()
            },
          }}
        />
        <DictationGroupPicker groups={screen.groups} onSelectGroup={(group) => flow.selectGroup(screen, group)} />
      </div>
    )
  }

  // screen.kind === 'doing'
  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={screen.examTitle}
        back={{ label: 'Chọn đoạn khác', onClick: () => flow.backToGroups(screen) }}
      />
      <DictationPlayer
        key={screen.group.id}
        group={screen.group}
        onAudioError={() => flow.refreshAudioUrls(screen.examId)}
      />
      <ClozeTranscript key={screen.group.id} group={screen.group} />
    </div>
  )
}
