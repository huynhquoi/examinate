/**
 * Công tắc luyện tập của một đề.
 *
 * ─── XÁC NHẬN Ở CHIỀU BẬT, NGƯỢC `PublishToggle` ───────────────────────────
 *
 * Ở `PublishToggle` việc nguy hiểm là RÚT đề (đẩy cả lớp đang thi ra ngoài), nên hộp
 * xác nhận nằm ở chiều rút. Ở đây ngược hẳn: TẮT luyện tập không hại ai — không ai
 * đang mất gì, lượt đang làm vẫn nộp được (`grade_practice_attempt` không kiểm
 * `practice_enabled`) — còn BẬT là mở đáp án 200 câu cho cả roster ngay khi luyện
 * xong. Hộp xác nhận PHẢI ở chiều BẬT. Copy nguyên `PublishToggle` rồi đổi nhãn là
 * làm sai đúng chỗ nguy hiểm.
 *
 * ─── CÂU CHỮ CẢNH BÁO RẼ THEO `isPublished` ─────────────────────────────────
 *
 * Đề đã đóng là ca dùng chính (câu bình thường). Đề đang mở thi thì bật luyện tập là
 * phát đáp án cho lớp trong lúc còn có em chưa nộp — nền `destructive`, nhãn nút đổi
 * thành "Tôi hiểu, vẫn bật". Một câu chung cho cả hai ca là hoặc quá nhẹ, hoặc kêu sói.
 */
import { useState } from 'react'
import { useSetPracticeEnabled } from '../use-practice-toggle'

type Props = {
  examId: string
  practiceEnabled: boolean
  isPublished: boolean
}

export function PracticeToggle({ examId, practiceEnabled, isPublished }: Props) {
  const setPracticeEnabled = useSetPracticeEnabled()
  const [confirming, setConfirming] = useState(false)
  const error =
    setPracticeEnabled.error instanceof Error ? setPracticeEnabled.error.message : null

  if (practiceEnabled) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-emerald-700 dark:text-emerald-400">
          Đang mở luyện tập
        </span>
        <button
          type="button"
          disabled={setPracticeEnabled.isPending}
          onClick={() => setPracticeEnabled.mutate({ examId, practiceEnabled: false })}
          className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm"
        >
          {setPracticeEnabled.isPending ? 'Đang tắt…' : 'Tắt luyện tập'}
        </button>
        {/* Thường trực — không phải hộp xác nhận: bắt được ca "bật rồi quên tắt" mà
            badge ở /teacher/exams chỉ bắt được nếu GV chịu ghé qua đó. */}
        {isPublished && (
          <p className="bg-destructive/10 text-destructive w-full rounded-lg p-2 text-xs">
            Đề đang mở thi VÀ đang mở luyện tập — đáp án đã lộ cho cả roster trong lúc lớp còn
            có em chưa nộp.
          </p>
        )}
        {error !== null && <span className="text-destructive text-xs">{error}</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm font-medium"
        >
          Mở luyện tập
        </button>
      ) : (
        <div
          className={
            isPublished
              ? 'border-destructive/40 bg-destructive/10 w-full space-y-2 rounded-lg border p-3'
              : 'border-border bg-muted/30 w-full space-y-2 rounded-lg border p-3'
          }
        >
          <p className={isPublished ? 'text-destructive text-sm font-medium' : 'text-sm'}>
            {isPublished
              ? 'Đề này đang mở thi. Bật luyện tập là phát đáp án, và nếu đề có phần nghe ' +
                'Part 3/4, phát luôn transcript qua mục Luyện nghe điền từ, cho lớp trong ' +
                'lúc còn có em chưa nộp. Đóng đề trước, hoặc chọn đề khác.'
              : 'Bật luyện tập nghĩa là mọi em trong danh sách xem được đáp án và giải thích ' +
                'của đề này ngay sau khi luyện, VÀ (nếu đề có phần nghe Part 3/4) xem được ' +
                'luôn transcript qua mục Luyện nghe điền từ — không cần bạn mở gì thêm.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={setPracticeEnabled.isPending}
              onClick={() =>
                setPracticeEnabled.mutate(
                  { examId, practiceEnabled: true },
                  { onSuccess: () => setConfirming(false) },
                )
              }
              className={
                isPublished
                  ? 'bg-destructive text-destructive-foreground rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50'
              }
            >
              {setPracticeEnabled.isPending
                ? 'Đang mở…'
                : isPublished
                  ? 'Tôi hiểu, vẫn bật'
                  : 'Mở luyện tập'}
            </button>
            <button
              type="button"
              disabled={setPracticeEnabled.isPending}
              onClick={() => setConfirming(false)}
              className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm"
            >
              Thôi
            </button>
          </div>
          {error !== null && <p className="text-destructive text-xs">{error}</p>}
        </div>
      )}
    </div>
  )
}
