/**
 * `/practice/:examId/setup?parts=..` (phase 01) — xác nhận part + chọn giờ tự nộp
 * TRƯỚC KHI vào `do`. KHÔNG tự gọi `practice-start` ở đây (Key Insight #4,
 * phase-01.md) — "Bắt đầu" chỉ push URL sang `do`, nơi `usePracticeStartSession` mới
 * thật sự gọi RPC. Vì vậy không còn khái niệm "đang chờ" hay lỗi start ở màn này
 * (`PartPicker` đã bỏ prop `starting`/`error` — thành chết từ khi RPC dời sang `do`).
 *
 * Query sai (thiếu `parts`, `parts` không hợp lệ/không thuộc đề, hoặc `timer` sai —
 * `parsePracticeStepParams`) → về thẳng trang đề, không có gì để hiện ở đây. Route
 * này KHÔNG có `useLeaveAttemptGuard` (không phải "trang làm bài" — Trục chung #3),
 * nên `<Navigate>` thẳng an toàn, không bị blocker chặn nhầm.
 */
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PartPicker } from '@/features/practice/components/part-picker'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'
import { buildPracticeDoSearch, parsePracticeStepParams } from '@/features/practice/practice-step-params'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function PracticeExamSetup() {
  const { examId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { exam } = usePracticeExamOutlet()

  const parsed = parsePracticeStepParams(searchParams, exam.parts)
  if (!parsed.ok || parsed.value.parts === null) {
    return <Navigate to={`/practice/${examId}`} replace />
  }
  const { parts } = parsed.value

  return (
    <Centered>
      <PartPicker
        examTitle={exam.title}
        parts={parts}
        onStart={(selfTimerSeconds) =>
          navigate(`/practice/${examId}/do${buildPracticeDoSearch(parts, selfTimerSeconds)}`)
        }
        onCancel={() => navigate(`/practice/${examId}`)}
      />
    </Centered>
  )
}
