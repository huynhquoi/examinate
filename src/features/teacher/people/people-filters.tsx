import { FilterChip } from '@/components/filter-chip'
import type { TablePatch } from '../table/table-params'
import { chooseFilter, NO_CLASS, ROLE_FILTERS, type PeopleFilter, type PeopleFilters } from './people-schema'
import { PERSON_STATUSES, STATUS_LABELS } from './people-status'
import { useClassOptions } from './use-people'

type Props = {
  filters: PeopleFilters
  onChange: (patch: TablePatch<PeopleFilter>) => void
}

const SELECT_CLASS =
  'border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 sm:max-w-56 pointer-coarse:h-11 pointer-coarse:text-base'

export function RoleFilter({ filters, onChange }: Props) {
  return (
    <div role="tablist" aria-label="Lọc theo vai trò" className="flex flex-wrap gap-2">
      {ROLE_FILTERS.map((f) => (
        <FilterChip
          key={f.label}
          active={filters.role === f.value}
          onClick={() => onChange({ filters: chooseFilter(filters, 'role', f.value) })}
        >
          {f.label}
        </FilterChip>
      ))}
    </div>
  )
}

export function StatusFilter({ filters, onChange }: Props) {
  return (
    <select
      aria-label="Lọc theo trạng thái"
      value={filters.status ?? ''}
      onChange={(e) => onChange({ filters: chooseFilter(filters, 'status', e.target.value || null) })}
      className={SELECT_CLASS}
    >
      <option value="">Mọi trạng thái</option>
      {PERSON_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </select>
  )
}

export function ClassFilter({ filters, onChange }: Props) {
  const { options = [] } = useClassOptions()
  const value = filters.class ?? ''
  const known = value === '' || value === NO_CLASS || options.some((c) => c.id === value)

  return (
    <select
      aria-label="Lọc theo lớp"
      value={value}
      onChange={(e) => onChange({ filters: chooseFilter(filters, 'class', e.target.value || null) })}
      className={SELECT_CLASS}
    >
      <option value="">Mọi lớp</option>
      <option value={NO_CLASS}>Chưa xếp lớp</option>
      {!known && <option value={value}>Lớp đang lọc</option>}
      {options.map((c) => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
    </select>
  )
}
