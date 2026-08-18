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
import { ClozeTranscript } from '@/features/dictation/components/cloze-transcript'
import { DictationExamPicker } from '@/features/dictation/components/dictation-exam-picker'
import { DictationGroupPicker } from '@/features/dictation/components/dictation-group-picker'
import { DictationPlayer } from '@/features/dictation/components/dictation-player'
import { useDictationFlow } from '@/features/dictation/use-dictation-flow'

export function Dictation() {
  const { examId: urlExamId } = useParams()
  const navigate = useNavigate()
  const flow = useDictationFlow(urlExamId)
  const { screen } = flow

  if (screen.kind === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <p className="text-muted-foreground text-sm">Đang tải…</p>
      </div>
    )
  }

  if (screen.kind === 'error') {
    return (
      <div className="mx-auto max-w-md space-y-4 p-6 text-center">
        <p className="text-sm">{screen.message}</p>
        <div className="flex justify-center gap-3">
          {screen.retryable && (
            <button
              type="button"
              onClick={flow.retry}
              className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-medium"
            >
              Thử lại
            </button>
          )}
          {screen.origin === 'exam' && (
            <button
              type="button"
              onClick={() => {
                navigate('/dictation')
                flow.backToHub()
              }}
              className="border-border rounded-lg border px-4 py-2 text-sm font-medium"
            >
              Quay lại danh sách đề
            </button>
          )}
        </div>
      </div>
    )
  }

  if (screen.kind === 'hub') {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <DictationExamPicker
          exams={screen.exams}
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
      <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">{screen.examTitle}</h1>
          <button
            type="button"
            onClick={() => {
              navigate('/dictation')
              flow.backToHub()
            }}
            className="text-muted-foreground text-sm hover:underline"
          >
            ← Đề khác
          </button>
        </div>
        <DictationGroupPicker groups={screen.groups} onSelectGroup={(group) => flow.selectGroup(screen, group)} />
      </div>
    )
  }

  // screen.kind === 'doing'
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">{screen.examTitle}</h1>
        <button
          type="button"
          onClick={() => flow.backToGroups(screen)}
          className="text-muted-foreground text-sm hover:underline"
        >
          ← Chọn đoạn khác
        </button>
      </div>
      <DictationPlayer
        key={screen.group.id}
        group={screen.group}
        onAudioError={() => flow.refreshAudioUrls(screen.examId)}
      />
      <ClozeTranscript key={screen.group.id} group={screen.group} />
    </div>
  )
}
