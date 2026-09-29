/**
 * Đoạn văn (Part 6/7) và transcript (Part 1–4) của một nhóm.
 *
 * ─── CHỈ HIỆN Ô NÀO CÓ NỘI DUNG ────────────────────────────────────────────
 *
 * Bản đầu luôn render đủ ba ô textarea cho MỌI nhóm. Phần lớn đề là Part 1–5 không có
 * đoạn văn nào, nên mỗi thẻ nhóm phải cõng ba khung trống — soát 54 nhóm thành cuộn
 * qua 162 ô rỗng.
 *
 * Giờ: có mấy đoạn thì hiện mấy ô, còn lại là một nút gạch đứt full-width. Khoảng
 * trắng dành cho thứ thật sự có nội dung.
 *
 * ─── SỐ Ô TÍNH Ở `visiblePassageSlots` ─────────────────────────────────────
 *
 * Không giữ số ô trong state một mình: lưu xong hoặc tải lại thì `group.passages` đổi
 * mà state không biết. Luật nằm ở `group-dirty-state.ts` — thuần, không React, nên
 * `verify:edit-dirty-state` kiểm được offline (kể cả ca `['a', '', 'c']` từng làm mất
 * đoạn 3).
 *
 * ─── TRANSCRIPT CHỈ CÓ NGHĨA Ở PART 1–4 ────────────────────────────────────
 *
 * Nó là lời của băng. Part 5–7 không có băng nên không render.
 */
import { useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { normalizeText, visiblePassageSlots } from '../group-dirty-state'
import type { EditableGroup } from '../edit-types'
import { DictationTemplateField } from './dictation-template-field'

/** Part 7 có bài double/triple passage — ba là trần của cả TOEIC lẫn schema. */
const MAX_PASSAGES = 3

type Props = {
  group: EditableGroup
  disabled: boolean
  onChange: (next: EditableGroup) => void
}

export function GroupPassagesPanel({ group, disabled, onChange }: Props) {
  const [opened, setOpened] = useState(0)
  // Luật ở `group-dirty-state.ts` — thuần, `verify:edit-dirty-state` kiểm offline.
  const slots = visiblePassageSlots(group.passages, opened, MAX_PASSAGES)

  const setPassage = (index: number, value: string) => {
    const next = Array.from({ length: Math.max(slots, index + 1) }, (_, i) =>
      i === index ? value : (group.passages[i] ?? ''),
    )
    onChange({ ...group, passages: next })
  }

  /** Đóng ô CUỐI — chỉ khi nó rỗng, để không lỡ tay xoá mất nội dung. */
  const closeLast = () => {
    onChange({ ...group, passages: group.passages.slice(0, slots - 1) })
    setOpened(slots - 1)
  }

  const isListening = group.part >= 1 && group.part <= 4

  return (
    <div className="space-y-2">
      {Array.from({ length: slots }, (_, i) => (
        <div key={i} className="space-y-1">
          <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground text-sm font-medium">Đoạn văn {i + 1}</span>
            {!disabled && i === slots - 1 && normalizeText(group.passages[i]) === null && (
              <button
                type="button"
                onClick={closeLast}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                Đóng ô này
              </button>
            )}
          </div>
          <Textarea
            value={group.passages[i] ?? ''}
            onChange={(e) => setPassage(i, e.target.value)}
            disabled={disabled}
            // Bài đọc Part 7 dài; cột trái giờ rộng nên cho hẳn chỗ, đỡ phải cuộn trong ô.
            rows={i === 0 ? 12 : 6}
            aria-label={`Đoạn văn ${i + 1}`}
          />
        </div>
      ))}

      {!disabled && slots < MAX_PASSAGES && (
        <button
          type="button"
          onClick={() => setOpened(slots + 1)}
          className="border-foreground/60 text-muted-foreground hover:border-foreground hover:text-foreground w-full rounded-lg border-2 border-dashed bg-transparent px-3 py-2 text-sm font-medium transition-colors"
        >
          + Thêm đoạn văn{slots > 0 && ` ${slots + 1}`}
        </button>
      )}

      {isListening && (
        <Textarea
          value={group.transcript ?? ''}
          onChange={(e) => onChange({ ...group, transcript: e.target.value })}
          disabled={disabled}
          rows={3}
          placeholder="Transcript — lời của băng, chỉ lộ khi giáo viên mở phần xem lại"
          aria-label="Transcript"
        />
      )}

      {isListening && (
        <DictationTemplateField
          groupId={group.id}
          template={group.dictation_template}
          transcript={group.transcript}
          disabled={disabled}
          onChange={(next) => onChange({ ...group, dictation_template: next })}
        />
      )}
    </div>
  )
}
