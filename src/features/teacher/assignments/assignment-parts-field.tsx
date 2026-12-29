import { PART_NUMBERS } from '@/lib/toeic-constants'

type Props = {
  // null = the whole exam.
  value: number[] | null
  disabled: boolean
  onChange: (parts: number[] | null) => void
}

const OPTION = 'flex items-center gap-2 text-sm pointer-coarse:min-h-11'
const INPUT = 'accent-primary size-4 shrink-0'

export function AssignmentPartsField({ value, disabled, onChange }: Props) {
  const toggle = (part: number) => {
    const current = value ?? []
    onChange(current.includes(part) ? current.filter((p) => p !== part) : [...current, part].sort((a, b) => a - b))
  }
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">Phạm vi</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className={OPTION}>
          <input type="radio" name="assignment-scope" className={INPUT} checked={value === null} onChange={() => onChange(null)} />
          Cả đề
        </label>
        <label className={OPTION}>
          <input type="radio" name="assignment-scope" className={INPUT} checked={value !== null} onChange={() => onChange([])} />
          Chọn Part
        </label>
      </div>
      {value !== null && (
        <div className="grid grid-cols-4 gap-2">
          {PART_NUMBERS.map((part) => (
            <label key={part} className={OPTION}>
              <input type="checkbox" className={INPUT} checked={value.includes(part)} onChange={() => toggle(part)} />
              Part {part}
            </label>
          ))}
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        Chỉ tính lượt Thi thử nộp sau khi giao{value === null ? '.' : ', một lượt phải đủ các Part đã chọn.'}
      </p>
    </fieldset>
  )
}
