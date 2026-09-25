/**
 * "Mẫu đục lỗ" — GV đánh dấu `[từ]` tay cho luyện nghe điền từ (Part 1–4 —
 * `group-passages-panel.tsx` chỉ mount component này khi `isListening`, không tự
 * kiểm lại điều kiện đó ở đây).
 *
 * "Chép từ transcript": nạp `transcript` NGUYÊN VĂN vào ô — GV tự bọc `[ ]` quanh
 * từ muốn đục. KHÔNG tự động đục hộ — đó là việc của server khi ô này để trống
 * (CLAUDE.md §4, `resolveMarkedText`).
 *
 * Validate cú pháp (`validateTemplate`) + đếm ô (`countMarks`) NGAY TRÊN CLIENT —
 * phản hồi tức thì. Server validate LẠI trước khi ghi (`validateDictationTemplate`
 * ở `edit-exam/validate-group-edit.ts`), cùng nguyên tắc mọi nơi khác trong trang
 * sửa đề — client không phải nguồn sự thật, chỉ là gợi ý sớm.
 *
 * Cảnh báo LỆCH: `stripMarks(template)` (gộp khoảng trắng) khác `transcript` (gộp
 * khoảng trắng) → GV sửa transcript sau khi đã đánh dấu, quên cập nhật mẫu
 * (phase-04.md KI1).
 */
import { countMarks, stripMarks, validateTemplate } from '@/lib/dictation/marked-text'
import { Textarea } from '@/components/ui/textarea'

type Props = {
  template: string | null
  transcript: string | null
  disabled: boolean
  onChange: (next: string | null) => void
}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim()

export function DictationTemplateField({ template, transcript, disabled, onChange }: Props) {
  const value = template ?? ''
  const trimmed = value.trim()
  const syntaxIssues = trimmed === '' ? [] : validateTemplate(value)
  const markCount = trimmed === '' ? 0 : countMarks(value)
  // Luật nghiệp vụ "đã nhập thì phải có ≥1 ô" — server chặn y hệt khi lưu
  // (`validateDictationTemplate`); báo sớm ở đây để GV không chỉ biết sau khi bấm Lưu.
  const issues =
    syntaxIssues.length === 0 && trimmed !== '' && markCount === 0
      ? ['Chưa đánh dấu từ nào — bọc từ cần đục trong ngoặc vuông, hoặc xoá trắng để hệ thống tự đục.']
      : syntaxIssues
  const drift =
    trimmed !== '' &&
    issues.length === 0 &&
    transcript !== null &&
    collapse(stripMarks(value)) !== collapse(transcript)

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground text-sm font-medium">Mẫu đục lỗ (luyện nghe điền từ)</span>
        {!disabled && transcript !== null && transcript.trim() !== '' && (
          <button
            type="button"
            onClick={() => onChange(transcript)}
            className="text-muted-foreground hover:text-foreground text-sm"
          >
            Chép từ transcript
          </button>
        )}
      </div>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        disabled={disabled}
        rows={3}
        placeholder='Đánh dấu từ cần đục bằng ngoặc vuông, vd. "The [meeting] was moved to [Friday]." Để trống — hệ thống tự đục.'
        aria-label="Mẫu đục lỗ"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {trimmed !== '' && issues.length === 0 && (
          <span className="text-muted-foreground">Đã đánh dấu {markCount} ô.</span>
        )}
        {issues.map((issue, i) => (
          <span key={i} className="text-destructive">
            {issue}
          </span>
        ))}
        {drift && (
          <span className="text-amber-600 dark:text-amber-400">
            Transcript đã đổi sau khi đánh dấu mẫu này — kiểm tra lại nội dung.
          </span>
        )}
      </div>
    </div>
  )
}
