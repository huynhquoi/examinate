/**
 * `/practice` — hub luyện tập: gõ tên một lần → thẻ đề → chọn part + giờ → làm bài
 * → nộp là thấy đáp án ngay.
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
 * KHÔNG có URL cho phiên luyện (không `/practice/:id`) — phiên sống trong state của
 * `usePracticeFlow`, có chủ đích: F5 luôn quay về hub (mất bài dở là chấp nhận được,
 * khác thi thật). Resume cần một `sync-answers` thứ hai mà bộ máy này cố tình không
 * xây (phase-03.md, Key Insights).
 *
 * Route CHỈ còn JSX — máy trạng thái nằm ở `use-practice-flow.ts` (cùng tiền lệ
 * `use-exam-editor.ts`).
 */
import { IdentifyForm } from '@/features/practice/components/identify-form'
import { PartPicker } from '@/features/practice/components/part-picker'
import { PracticeFullTest } from '@/features/practice/components/practice-full-test'
import { PracticeHubView } from '@/features/practice/components/practice-hub-view'
import { PracticeListening } from '@/features/practice/components/practice-listening'
import { PracticeReview } from '@/features/practice/components/practice-review'
import { PracticeSessionView } from '@/features/practice/components/practice-session'
import { usePracticeFlow } from '@/features/practice/use-practice-flow'
import { LISTENING_PARTS } from '@/lib/toeic-constants'

const LISTENING = new Set<number>(LISTENING_PARTS)

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function Practice() {
  const flow = usePracticeFlow()
  const { screen } = flow

  if (screen.kind === 'loading') {
    return (
      <Centered>
        <p className="text-muted-foreground text-center text-sm">Đang tải…</p>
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
      <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
        <PracticeHubView
          hub={screen.hub}
          onPracticePart={(examId, part) => flow.pickPart(screen.hub, examId, part)}
          onPracticeFullTest={(examId) => flow.pickPart(screen.hub, examId, null)}
        />
      </div>
    )
  }

  if (screen.kind === 'picking') {
    return (
      <Centered>
        <PartPicker
          examTitle={screen.examTitle}
          part={screen.part}
          starting={flow.starting}
          error={screen.error}
          onStart={(selfTimerSeconds) =>
            flow.startPractice(screen.hub, screen.examId, screen.examTitle, screen.part, selfTimerSeconds)
          }
          onCancel={() => flow.cancelPicking(screen.hub)}
        />
      </Centered>
    )
  }

  if (screen.kind === 'doing') {
    // Bất biến nội bộ: chỉ vào được `doing` sau khi `identityToken` đã set ở
    // nhánh 'hub'/'picking' — TypeScript không thấy được điều đó qua state rời.
    const identityToken = flow.identityToken as string
    // `const` riêng (không phải `screen.part` lặp lại) để TypeScript giữ nguyên
    // narrowing qua các nhánh bên dưới — đọc lại một thuộc tính không phải
    // discriminant qua nhiều lời gọi hàm không đảm bảo giữ narrowing.
    const part = screen.part

    // Rẽ ba: full test (`part === null`) · Nghe (Part 1–4) · Đọc (Part 5–7, mặc định).
    if (part === null) {
      return (
        <PracticeFullTest
          identityToken={identityToken}
          examTitle={screen.examTitle}
          session={screen.session}
          onDirtyChange={flow.setSessionDirty}
          onSubmitted={(result) => flow.onSubmitted(screen, result)}
        />
      )
    }

    if (LISTENING.has(part)) {
      return (
        <PracticeListening
          identityToken={identityToken}
          examTitle={screen.examTitle}
          part={part}
          session={screen.session}
          onDirtyChange={flow.setSessionDirty}
          onSubmitted={(result) => flow.onSubmitted(screen, result)}
        />
      )
    }

    return (
      <PracticeSessionView
        identityToken={identityToken}
        examTitle={screen.examTitle}
        part={part}
        session={screen.session}
        onDirtyChange={flow.setSessionDirty}
        onSubmitted={(result) => flow.onSubmitted(screen, result)}
      />
    )
  }

  // screen.kind === 'review'
  return (
    <PracticeReview
      result={screen.result}
      onPracticeAgain={() => flow.retryPart(screen.examId, screen.examTitle, screen.part)}
      onBackToHub={flow.backToHub}
    />
  )
}
