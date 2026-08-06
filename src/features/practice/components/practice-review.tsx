/**
 * Xem lại sau khi nộp một lượt luyện tập.
 *
 * Dùng lại `AnswerReview` NGUYÊN VẸN — payload `practice-submit` đã được đối chiếu
 * field-by-field với `ReviewGroup`/`ReviewQuestion` (bước 1 của phase-03.md) và khớp
 * hoàn toàn, nên không có lý do fork một component review thứ hai.
 */
import { AnswerReview } from '@/features/result/components/answer-review'
import type { PracticeResult } from '../practice-types'

function ScoreLine({ result }: { result: PracticeResult }) {
  const { rawCorrect, rawTotal, total, scaledListening, scaledReading } = result.score

  return (
    <div className="border-border bg-card space-y-1 rounded-xl border p-4 text-center">
      <p className="text-2xl font-semibold tabular-nums">
        {rawCorrect ?? 0}/{rawTotal ?? 0}
        <span className="text-muted-foreground ml-1.5 text-sm font-normal">câu đúng</span>
      </p>
      {/* scope='part' KHÔNG có điểm quy đổi (NEVER #9: một part lẻ không có bảng
          quy đổi) — chỉ hiện dòng này khi có đủ số để hiện. */}
      {result.scope === 'full' && total !== null && (
        <p className="text-muted-foreground text-sm">
          Quy đổi: {scaledListening ?? '—'} (Nghe) + {scaledReading ?? '—'} (Đọc) ={' '}
          <strong className="text-foreground">{total}</strong>
        </p>
      )}
    </div>
  )
}

type Props = {
  result: PracticeResult
  onPracticeAgain: () => void
  onBackToHub: () => void
}

export function PracticeReview({ result, onPracticeAgain, onBackToHub }: Props) {
  return (
    <div className="mx-auto max-w-[90vw] space-y-4 p-3 sm:p-6">
      <div className="text-center">
        <h1 className="text-lg font-semibold">Đã nộp lượt luyện tập</h1>
      </div>

      <ScoreLine result={result} />

      <div className="flex justify-center gap-2">
        <button
          type="button"
          onClick={onPracticeAgain}
          className="border-border rounded-lg border px-4 py-2 text-sm font-medium"
        >
          {result.scope === 'full'
            ? 'Luyện lại full test'
            : (result.parts?.length ?? 0) > 1
              ? 'Luyện lại các part này'
              : 'Luyện lại part này'}
        </button>
        <button
          type="button"
          onClick={onBackToHub}
          className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-semibold"
        >
          Về danh sách
        </button>
      </div>

      <AnswerReview groups={result.groups} questions={result.questions} />
    </div>
  )
}
