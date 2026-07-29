/**
 * Xác nhận nộp bài.
 *
 * Nộp bài là hành động KHÔNG hoàn tác được — sau đó `status = submitted` và
 * `start-attempt` không trả đề nữa (§8). Xứng đáng một lần hỏi lại, và xứng đáng
 * nói rõ còn bao nhiêu câu chưa làm: bấm nhầm "Nộp bài" khi còn 40 câu trống là
 * mất điểm không cứu được.
 */
type Props = {
  unansweredCount: number
  onConfirm: () => void
  onCancel: () => void
  submitting: boolean
  error: string | null
}

export function SubmitConfirm({
  unansweredCount,
  onConfirm,
  onCancel,
  submitting,
  error,
}: Props) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="bg-card border-border w-full max-w-md space-y-4 rounded-xl border p-6">
        <h2 id="submit-confirm-title" className="text-lg font-semibold">
          Nộp bài?
        </h2>

        {unansweredCount > 0 ? (
          <p className="text-sm">
            Bạn còn <strong className="text-destructive">{unansweredCount} câu</strong> chưa
            trả lời. Nộp bài rồi thì không làm tiếp được.
          </p>
        ) : (
          <p className="text-sm">
            Bạn đã trả lời hết. Nộp bài rồi thì không làm tiếp được.
          </p>
        )}

        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="border-border hover:bg-accent rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Quay lại làm bài
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Đang nộp…' : 'Nộp bài'}
          </button>
        </div>
      </div>
    </div>
  )
}
