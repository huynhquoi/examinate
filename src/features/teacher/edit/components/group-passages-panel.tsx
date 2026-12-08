import { useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { normalizeText, visiblePassageSlots } from '../group-dirty-state'
import type { EditableGroup } from '../edit-types'
import { DictationTemplateField } from './dictation-template-field'

const MAX_PASSAGES = 3

type Props = {
  group: EditableGroup
  disabled: boolean
  onChange: (next: EditableGroup) => void
}

export function GroupPassagesPanel({ group, disabled, onChange }: Props) {
  const [opened, setOpened] = useState(0)
  const slots = visiblePassageSlots(group.passages, opened, MAX_PASSAGES)

  const setPassage = (index: number, value: string) => {
    const next = Array.from({ length: Math.max(slots, index + 1) }, (_, i) =>
      i === index ? value : (group.passages[i] ?? ''),
    )
    onChange({ ...group, passages: next })
  }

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
            rows={i === 0 ? 12 : 6}
            aria-label={`Đoạn văn ${i + 1}`}
          />
        </div>
      ))}

      {!disabled && slots < MAX_PASSAGES && (
        <button
          type="button"
          onClick={() => setOpened(slots + 1)}
          className="border-foreground/60 text-muted-foreground hover:border-foreground hover:text-foreground w-full rounded-lg border-2 border-dashed bg-transparent px-3 py-2 text-sm font-medium transition-colors pointer-coarse:min-h-11"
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
