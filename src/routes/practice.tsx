/**
 * `/practice` — hub luyện tập: gõ tên một lần → thẻ đề → chọn 1+ part (trộn Nghe+Đọc
 * tự do) hoặc full test → làm bài → nộp là thấy đáp án ngay.
 *
 * ─── ROUTE KHÔNG AUTH THỨ BA CỦA CẢ APP, VÀ YẾU HƠN HAI CÁI KIA ─────────────
 *
 * `/j/:slug` và `/t/:token` gác bằng một UUID không đoán được. `/practice` không có
 * gì cả — ai cũng mở được; cái nó cho người lạ là một ô nhập tên. Credential ở đây
 * là HỌ TÊN TRONG ROSTER, không phải URL — cùng loại credential quyết định #2 của
 * plan link lớp đã chấp nhận. NEVER #8 không bị phá (nó cấm trang liệt kê/landing
 * page, không có gì như vậy ở đây), nhưng hàng rào mỏng hơn hai cái kia, và điều đó
 * ghi ở `app.tsx` để phiên sau không tự phát hiện rồi hoảng.
 *
 * KHÔNG có TanStack Query ở đây (CLAUDE.md §7) — `fetch` thuần, cùng khuôn
 * `take-exam.tsx`. `verify:student-bundle` canh việc này.
 *
 * `/practice/:examId` (URL, xem `app.tsx`) chỉ để ĐÁNH DẤU đang xem đề nào — KHÔNG
 * phải resume một lượt đang làm. `doing`/`review` KHÔNG có URL riêng: phiên sống
 * trong state của `usePracticeFlow`, có chủ đích. F5 giữa lúc làm bài vẫn mất bài dở
 * (chấp nhận được, khác thi thật) — chỉ khác trước là quay lại đúng exam-detail của
 * đề đang xem, không phải luôn về lưới. Resume thật cần một `sync-answers` thứ hai
 * mà bộ máy này cố tình không xây (phase-03.md, Key Insights).
 *
 * Route CHỈ còn JSX — máy trạng thái nằm ở `use-practice-flow.ts`, nhánh 'doing'
 * (rẽ full test/trộn/Nghe/Đọc) nằm ở `practice-doing-view.tsx` (cùng tiền lệ tách
 * `use-practice-flow.ts`/`use-practice-identity.ts`).
 */
import { Loader2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { IdentifyForm } from '@/features/practice/components/identify-form'
import { PartPicker } from '@/features/practice/components/part-picker'
import { PracticeDoingView } from '@/features/practice/components/practice-doing-view'
import { PracticeExamDetail } from '@/features/practice/components/practice-exam-detail'
import { PracticeHubView } from '@/features/practice/components/practice-hub-view'
import { PracticeReview } from '@/features/practice/components/practice-review'
import { usePracticeFlow } from '@/features/practice/use-practice-flow'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function Practice() {
  const { examId: urlExamId } = useParams()
  const navigate = useNavigate()
  const flow = usePracticeFlow(urlExamId)
  const { screen } = flow

  // Nhãn động breadcrumb (`/practice/:examId` → tên đề) — chỉ các màn ĐÃ BIẾT tên đề
  // mới có gì để hiện; `hub`/`loading`/`identify` không gắn với một đề cụ thể.
  useBreadcrumbLabel(
    screen.kind === 'exam-detail'
      ? screen.hub.exams.find((e) => e.id === screen.examId)?.title
      : screen.kind === 'picking' || screen.kind === 'doing' || screen.kind === 'review'
        ? screen.examTitle
        : undefined,
  )

  if (screen.kind === 'loading') {
    return (
      <Centered>
        <div className="flex flex-col items-center gap-2 text-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          <p className="text-muted-foreground text-sm">Đang tải…</p>
        </div>
      </Centered>
    )
  }

  if (screen.kind === 'identify') {
    return (
      <Centered>
        <IdentifyForm
          onSubmit={flow.submitName}
          submitting={flow.identifySubmitting}
          rejected={flow.identifyRejected}
          failed={flow.identifyFailed}
          onRetry={flow.retryHub}
        />
      </Centered>
    )
  }

  if (screen.kind === 'hub') {
    return (
      <div className="w-full space-y-4">
        <PracticeHubView
          hub={screen.hub}
          onOpenExam={(examId) => {
            navigate(`/practice/${examId}`)
            flow.openExamDetail(screen.hub, examId)
          }}
        />
      </div>
    )
  }

  if (screen.kind === 'exam-detail') {
    // Bất biến nội bộ: `examId` ở màn này luôn khớp một đề trong `hub.exams` —
    // `openExamDetail`/`loadHub` chỉ set màn này khi đã tìm thấy (xem
    // `use-practice-identity.ts`), nên không cần màn "không tìm thấy đề" ở đây.
    const exam = screen.hub.exams.find((e) => e.id === screen.examId)!
    return (
      <PracticeExamDetail
        exam={exam}
        onPracticeParts={(parts) => flow.pickParts(screen.hub, screen.examId, parts)}
        onPracticeFullTest={() => flow.pickParts(screen.hub, screen.examId, null)}
        onBack={() => {
          navigate('/practice')
          flow.closeExamDetail(screen.hub)
        }}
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
          onStart={(selfTimerSeconds) =>
            flow.startPractice(screen.hub, screen.examId, screen.examTitle, screen.parts, selfTimerSeconds)
          }
          onCancel={() => flow.cancelPicking(screen.hub, screen.examId)}
        />
      </Centered>
    )
  }

  if (screen.kind === 'doing') {
    // Bất biến nội bộ: chỉ vào được `doing` sau khi `identityToken` đã set ở
    // nhánh 'hub'/'picking' — TypeScript không thấy được điều đó qua state rời.
    const identityToken = flow.identityToken as string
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
      onPracticeAgain={() => flow.retryParts(screen.examId, screen.examTitle, screen.parts)}
      onBackToHub={() => {
        navigate('/practice')
        flow.backToHub()
      }}
    />
  )
}
