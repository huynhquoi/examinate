import { BookOpen, Check, Headphones, Minus } from 'lucide-react'
import { LISTENING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import { countQuestions, selectableParts } from '../exam-capabilities'
import type { PracticeExamCard } from '../practice-types'

const LISTENING = new Set<number>(LISTENING_PARTS)

type Props = {
  exam: Pick<PracticeExamCard, 'parts' | 'hasListening'>
  selected: Set<number>
  onChange: (next: Set<number>) => void
}

function Box({ checked, mixed }: { checked: boolean; mixed?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-5 shrink-0 items-center justify-center rounded-md border',
        checked || mixed ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
      )}
    >
      {checked && <Check className="size-3.5" />}
      {mixed && !checked && <Minus className="size-3.5" />}
    </span>
  )
}

const ROW_CLASS =
  'hover:bg-muted flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm transition-colors pointer-coarse:min-h-11'

export function PartCheckboxGrid({ exam, selected, onChange }: Props) {
  const parts = selectableParts(exam)
  const allSelected = parts.length > 0 && parts.every((p) => selected.has(p))
  const toggle = (part: number) => {
    const next = new Set(selected)
    if (next.has(part)) next.delete(part)
    else next.add(part)
    onChange(next)
  }
  const groups = [
    { label: 'Nghe', icon: Headphones, parts: parts.filter((p) => LISTENING.has(p)) },
    { label: 'Đọc', icon: BookOpen, parts: parts.filter((p) => !LISTENING.has(p)) },
  ].filter((g) => g.parts.length > 0)

  return (
    <div className="space-y-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={allSelected ? true : selected.size > 0 ? 'mixed' : false}
        onClick={() => onChange(allSelected ? new Set() : new Set(parts))}
        className={cn(ROW_CLASS, 'w-full font-medium')}
      >
        <Box checked={allSelected} mixed={selected.size > 0} />
        Chọn tất cả {parts.length} Part
        <span className="text-muted-foreground ml-auto text-xs font-normal">
          {countQuestions(parts)} câu
        </span>
      </button>

      {groups.map(({ label, icon: Icon, parts: groupParts }) => (
        <div key={label}>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
            <Icon aria-hidden className="size-4" />
            {label}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {groupParts.map((part) => (
              <button
                key={part}
                type="button"
                role="checkbox"
                aria-checked={selected.has(part)}
                onClick={() => toggle(part)}
                className={ROW_CLASS}
              >
                <Box checked={selected.has(part)} />
                <span className="font-medium">Part {part}</span>
                <span className="text-muted-foreground ml-auto text-xs">{countQuestions([part])}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
