import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { ErrorNote } from '../components/error-note'
import { foldText } from '../table/fold-text'

export const MAX_CLASSES = 50

type Props = {
  options: { id: string; label: string }[] | undefined
  error: unknown
  value: string[]
  // Total students of the picked classes; undefined while it is loading.
  studentCount: number | undefined
  disabled: boolean
  onChange: (ids: string[]) => void
}

export function AssignmentClassPicker({ options, error, value, studentCount, disabled, onChange }: Props) {
  const [query, setQuery] = useState('')
  const words = foldText(query).split(/\s+/).filter(Boolean)
  // Picked ones stay listed: a search must never hide who is about to receive the assignment.
  const shown = (options ?? []).filter((c) => value.includes(c.id) || words.every((w) => foldText(c.label).includes(w)))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">Lớp</legend>
      <Input
        type="search"
        aria-label="Tìm lớp"
        placeholder="Gõ để tìm…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      />
      <div className="border-input max-h-44 overflow-y-auto rounded-md border p-1">
        {shown.map((c) => (
          <label
            key={c.id}
            className="hover:bg-accent has-checked:bg-primary-soft flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm pointer-coarse:min-h-11"
          >
            <input
              type="checkbox"
              className="accent-primary size-4 shrink-0"
              checked={value.includes(c.id)}
              onChange={() => toggle(c.id)}
            />
            <span className="min-w-0 flex-1 break-words">{c.label}</span>
          </label>
        ))}
        {options !== undefined && shown.length === 0 && (
          <p className="text-muted-foreground px-2 py-3 text-sm">
            {options.length === 0 ? 'Không có lớp nào đang dạy.' : 'Không có lớp nào khớp.'}
          </p>
        )}
        {options === undefined && !error && <p className="text-muted-foreground px-2 py-3 text-sm">Đang tải…</p>}
      </div>
      <p aria-live="polite" className="text-sm">
        {value.length === 0 && <span className="text-muted-foreground">Chọn ít nhất một lớp.</span>}
        {value.length > MAX_CLASSES && (
          <span className="text-destructive">
            Đã chọn {value.length} lớp. Mỗi lần giao tối đa {MAX_CLASSES} lớp.
          </span>
        )}
        {value.length > 0 && value.length <= MAX_CLASSES && (
          <>
            <strong className="font-semibold">{value.length} lớp</strong>
            {studentCount !== undefined && ` (${studentCount} học viên)`} sẽ nhận bài này.
          </>
        )}
      </p>
      <ErrorNote error={error} fallback="Không tải được danh sách lớp." />
    </fieldset>
  )
}
