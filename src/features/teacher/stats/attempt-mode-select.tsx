import { FilterSelect } from './stats-filters'
import type { AttemptMode } from './stats-schema'

type Props = { value: AttemptMode | null; onChange: (mode: AttemptMode | null) => void }

export function AttemptModeSelect({ value, onChange }: Props) {
  return (
    <FilterSelect
      label="Tính lượt làm nào"
      value={value ?? ''}
      onChange={(v) => onChange(v === '' ? null : (v as AttemptMode))}
    >
      <option value="">Tất cả lượt</option>
      <option value="first">Lần đầu</option>
      <option value="latest">Gần nhất</option>
    </FilterSelect>
  )
}
