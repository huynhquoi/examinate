/**
 * Hỏi sau khi lưu: "đáp án vừa đổi, chấm lại N bài đã nộp không?"
 *
 * ─── VÌ SAO HỎI, KHÔNG TỰ LÀM ──────────────────────────────────────────────
 *
 * Chấm lại ĐỔI ĐIỂM CỦA HỌC SINH. Đó phải là một hành động GV nhìn thấy và chủ động
 * bấm, không phải hệ quả ngầm của việc gõ vào một ô. Server cũng không tự chấm —
 * `edit_exam_group` chỉ trả `answers_changed` để trang này biết có nên hỏi.
 *
 * ─── CẢNH BÁO `review_unlocked` LÀ THỨ CODE KHÔNG CỨU ĐƯỢC ─────────────────
 *
 * Nếu GV đã mở phần xem lại và học sinh đã chép đáp án CŨ về, sửa đáp án xong thì
 * thứ các em cầm là sai. Chấm lại sửa được bảng điểm, không sửa được vở của học sinh.
 * Nói thẳng ra, và để GV quyết.
 */
type Props = {
  submittedCount: number
  reviewUnlockedCount: number
  busy: boolean
  onRegrade: () => void
  onDismiss: () => void
}

export function RegradePrompt({
  submittedCount,
  reviewUnlockedCount,
  busy,
  onRegrade,
  onDismiss,
}: Props) {
  return (
    <div className="border-amber-500/60 bg-amber-500/10 space-y-2 rounded-xl border p-4">
      <p className="text-sm font-semibold">Đáp án vừa đổi</p>
      <p className="text-muted-foreground text-xs">
        Đề này có <strong>{submittedCount}</strong> bài đã nộp. Điểm của những bài đó đang tính
        theo đáp án CŨ cho tới khi bạn bấm chấm lại.
      </p>
      {reviewUnlockedCount > 0 && (
        <p className="text-destructive text-xs">
          ⚠ {reviewUnlockedCount} bài đã được mở phần xem lại — học sinh có thể đã chép đáp án cũ
          về. Chấm lại sửa được bảng điểm, không sửa được thứ các em đã ghi.
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={onRegrade}
          disabled={busy}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground rounded-lg px-3 py-1.5 text-sm font-semibold"
        >
          {busy ? 'Đang chấm lại…' : `Chấm lại ${submittedCount} bài`}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          disabled={busy}
          className="border-border rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent"
        >
          Để sau
        </button>
      </div>
    </div>
  )
}
