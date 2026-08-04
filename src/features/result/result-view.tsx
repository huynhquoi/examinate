/**
 * Trang kết quả của học sinh. Cùng route `/t/:token`, nhánh `phase = 'submitted'`.
 *
 * Hai mức do SERVER quyết (§8): điểm luôn thấy, đáp án chỉ khi GV mở review. Ở đây
 * không có nhánh nào "ẩn đáp án đi" — nếu review chưa mở thì payload không có đáp án.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { InvalidTokenError, MalformedPayloadError } from '@/features/exam/exam-api'
import { clearStoredAnswers } from '@/features/exam/answer-storage'
import { safeLocalStorage } from '@/features/exam/use-answer-store'
import { AnswerReview } from './components/answer-review'
import { PartBreakdown } from './components/part-breakdown'
import { ScoreSummary } from './components/score-summary'
import { fetchResult } from './result-api'
import { isUnlocked, type ExamResult } from './result-types'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-3 text-center">{children}</div>
    </div>
  )
}

export function ResultView({ token }: { token: string }) {
  const [result, setResult] = useState<ExamResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  /**
   * CỐ Ý KHÔNG có cờ `alive` huỷ ở cleanup — xem ghi chú dài ở `take-exam.tsx` và
   * `verify:client-guards`. Ghép cờ đó với ref chống-lặp này là treo màn hình vĩnh
   * viễn dưới StrictMode.
   */
  const startedRef = useRef(false)

  const describe = useCallback((err: unknown): string => {
    if (err instanceof InvalidTokenError) return err.message
    if (err instanceof MalformedPayloadError) {
      return `${err.message} Báo giáo viên — tải lại trang sẽ không giúp được.`
    }
    return 'Không tải được kết quả. Kiểm tra kết nối rồi tải lại trang.'
  }, [])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    fetchResult(token)
      .then((r) => {
        setResult(r)
        /**
         * Dọn đáp án trên máy. `doSubmit` đã dọn khi học sinh tự bấm nộp, nhưng bài
         * do cron chốt (quá hạn, bỏ dở — §7) thì không ai dọn: `doSubmit` chưa từng
         * chạy. Vào được tới đây nghĩa là server đã chốt bài, nên bản local không
         * còn giá trị gì ngoài việc nằm lại trên máy học sinh.
         */
        const store = safeLocalStorage()
        if (store) clearStoredAnswers(store, r.attemptId)
      })
      .catch((err: unknown) => setError(describe(err)))
  }, [describe, token])

  if (error !== null) {
    return (
      <Centered>
        <p className="text-lg font-semibold">Không xem được kết quả</p>
        <p className="text-muted-foreground text-sm">{error}</p>
      </Centered>
    )
  }

  if (result === null) {
    return (
      <Centered>
        <p className="text-muted-foreground text-sm">Đang tải kết quả…</p>
      </Centered>
    )
  }

  return (
    <div className="mx-auto max-w-[90vw] space-y-4 p-3 sm:p-6">
      <div className="text-center">
        <h1 className="text-lg font-semibold">Bạn đã nộp bài</h1>
        {result.submittedAt !== null && (
          <p className="text-muted-foreground mt-0.5 text-xs">
            Nộp lúc{' '}
            {new Date(result.submittedAt).toLocaleString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              day: '2-digit',
              month: '2-digit',
            })}
          </p>
        )}
      </div>

      <ScoreSummary score={result.score} />
      <PartBreakdown rows={result.breakdown} />

      {isUnlocked(result) ? (
        <AnswerReview groups={result.groups} questions={result.questions} />
      ) : (
        <p className="border-border bg-card text-muted-foreground rounded-xl border p-4 text-center text-sm">
          Đáp án và giải thích sẽ hiện ở đây khi giáo viên mở phần xem lại.
        </p>
      )}
    </div>
  )
}
