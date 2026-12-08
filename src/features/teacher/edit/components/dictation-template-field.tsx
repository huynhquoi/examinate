import { useMemo } from 'react'
import { countMarks, stripMarks, validateTemplate } from '@/lib/dictation/marked-text'
import { resolveMarkedText } from '@/lib/dictation/resolve-dictation-cloze'
import { Textarea } from '@/components/ui/textarea'

type Props = {
  groupId: string
  template: string | null
  transcript: string | null
  disabled: boolean
  onChange: (next: string | null) => void
}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim()

export function DictationTemplateField({ groupId, template, transcript, disabled, onChange }: Props) {
  const suggestion = useMemo(
    () =>
      transcript !== null && transcript.trim() !== ''
        ? resolveMarkedText({ transcript, template: null, groupId }).markedText
        : null,
    [transcript, groupId],
  )
  const showingSuggestion = template === null && suggestion !== null
  const value = template ?? suggestion ?? ''
  const trimmed = value.trim()
  // Mirrors the server's validateDictationTemplate so errors show before the teacher saves.
  const syntaxIssues = trimmed === '' || showingSuggestion ? [] : validateTemplate(value)
  const markCount = trimmed === '' ? 0 : countMarks(value)
  const issues =
    syntaxIssues.length === 0 && trimmed !== '' && !showingSuggestion && markCount === 0
      ? ['Chưa đánh dấu từ nào — bọc từ cần đục trong ngoặc vuông, hoặc xoá trắng để hệ thống tự đục.']
      : syntaxIssues
  const drift =
    !showingSuggestion &&
    trimmed !== '' &&
    issues.length === 0 &&
    transcript !== null &&
    collapse(stripMarks(value)) !== collapse(transcript)

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground text-sm font-medium">Mẫu đục lỗ (luyện nghe điền từ)</span>
        {!disabled && template !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-muted-foreground hover:text-foreground text-sm"
          >
            Về gợi ý tự động
          </button>
        )}
      </div>
      <Textarea
        value={value}
        onChange={(e) => {
          const next = e.target.value
          onChange(next === '' || next === suggestion ? null : next)
        }}
        disabled={disabled}
        rows={6}
        placeholder='Đánh dấu từ cần đục bằng ngoặc vuông, vd. "The [meeting] was moved to [Friday]." Để trống — hệ thống tự đục.'
        aria-label="Mẫu đục lỗ"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {showingSuggestion && (
          <span className="text-muted-foreground">
            Gợi ý tự động ({markCount} ô) — học sinh đang thấy đúng bản này. Sửa dấu [ ] để dùng bản của bạn.
          </span>
        )}
        {!showingSuggestion && trimmed !== '' && issues.length === 0 && (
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
