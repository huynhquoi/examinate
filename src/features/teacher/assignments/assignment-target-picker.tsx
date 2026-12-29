import { useState } from 'react'
import { Input } from '@/components/ui/input'
import type { AssignmentTarget } from './use-assignments'

type Props = {
  label: string
  targets: AssignmentTarget[]
  value: string
  disabled: boolean
  onChange: (id: string) => void
}

const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

export function AssignmentTargetPicker({ label, targets, value, disabled, onChange }: Props) {
  const [query, setQuery] = useState('')
  const words = fold(query).split(/\s+/).filter(Boolean)
  // The picked one stays listed: a search must never hide what is about to be assigned.
  const shown = targets.filter((t) => t.id === value || words.every((w) => fold(t.name).includes(w)))

  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <Input
        type="search"
        aria-label={`Tìm ${label.toLowerCase()}`}
        placeholder="Gõ để tìm…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      />
      <div className="border-input max-h-44 overflow-y-auto rounded-md border p-1">
        {shown.map((t) => (
          <label
            key={t.id}
            className="hover:bg-accent has-checked:bg-primary-soft flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm pointer-coarse:min-h-11"
          >
            <input
              type="radio"
              name="assignment-target"
              className="accent-primary size-4 shrink-0"
              checked={t.id === value}
              onChange={() => onChange(t.id)}
            />
            <span className="min-w-0 flex-1 break-words">{t.name}</span>
            {t.word_count !== null && <span className="text-muted-foreground text-xs">{t.word_count} từ</span>}
          </label>
        ))}
        {shown.length === 0 && <p className="text-muted-foreground px-2 py-3 text-sm">Không có mục nào khớp.</p>}
      </div>
    </fieldset>
  )
}
