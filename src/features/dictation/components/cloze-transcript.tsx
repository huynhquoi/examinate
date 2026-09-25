/**
 * Render `markedText` (đã đục lỗ `[từ]`) thành đoạn văn + ô nhập. Phase 04 — bỏ
 * hẳn nút "Kiểm tra" và "Đục lại" của phase 02: bộ ô giờ CỐ ĐỊNH theo group (server
 * quyết định, `resolveMarkedText`), không còn random mỗi lần mở nên không có gì để
 * "đục lại". Component thuần PARSE `markedText`, không tự chấm — chấm là việc của
 * server (`dictation-submit`), kết quả trả về qua `correctByIndex`.
 *
 * HAI CHẾ ĐỘ, phân biệt bằng SỰ CÓ MẶT của `correctByIndex`:
 *   - KHÔNG có → đang làm bài: input thường, `onAnswerChange` cập nhật lên cha.
 *   - CÓ → xem kết quả (vừa nộp / lịch sử / phase 05 GV): input `readOnly`, tô màu
 *     đúng/sai, hiện đáp án đúng dưới ô sai (đáp án nằm sẵn trong `markedText` của
 *     response NỘP BÀI, không cần truyền riêng). `markedText` lúc làm bài thì ô đã
 *     che (`[]`, xem `maskMarkedText`) — không có đáp án nào để lộ.
 *
 * Ô nhập rộng CỐ ĐỊNH (`w-28`), KHÔNG theo độ dài đáp án — rộng theo độ dài là
 * phát lộ số ký tự, biến bài luyện thành trò đếm chữ (phase-03.md, Key Insights).
 * Vẫn dùng `<input>` thô thay vì primitive `Input` — layout inline theo dòng chảy
 * của transcript, `Input` (h-9, chiều rộng mặc định w-full) phá dòng.
 */
import { useMemo } from 'react'
import { parseMarkedText } from '@/lib/dictation/marked-text'
import { cn } from '@/lib/utils'

type Props = {
  markedText: string
  answers: Record<number, string>
  onAnswerChange?: (index: number, value: string) => void
  correctByIndex?: Record<number, boolean>
}

export function ClozeTranscript({ markedText, answers, onAnswerChange, correctByIndex }: Props) {
  const tokens = useMemo(() => parseMarkedText(markedText), [markedText])
  const blankCount = useMemo(() => tokens.filter((t) => t.kind === 'blank').length, [tokens])
  const isResult = correctByIndex !== undefined

  if (blankCount === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Đoạn này quá ngắn, không đục được từ nào để luyện.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {!isResult && <p className="text-muted-foreground text-xs">Đã đục {blankCount} từ.</p>}

      <p className="leading-8 whitespace-pre-wrap">
        {tokens.map((token, i) => {
          if (token.kind === 'text') return <span key={i}>{token.text}</span>

          const value = answers[token.index] ?? ''
          const isCorrect = isResult && correctByIndex[token.index] === true

          return (
            <span key={i} className="inline-flex flex-col items-start align-baseline">
              <input
                type="text"
                value={value}
                readOnly={isResult}
                onChange={(e) => onAnswerChange?.(token.index, e.target.value)}
                className={cn(
                  'w-28 rounded border px-1 py-0.5 text-sm',
                  !isResult && 'border-border',
                  isResult && isCorrect && 'border-success-soft-border bg-success-soft text-success-soft-foreground',
                  isResult && !isCorrect && 'border-destructive/40 bg-destructive/10 text-destructive',
                )}
              />
              {isResult && !isCorrect && <span className="text-destructive text-sm">{token.word}</span>}
            </span>
          )
        })}
      </p>
    </div>
  )
}
