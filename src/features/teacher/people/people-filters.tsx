import { FilterChip } from '@/components/filter-chip'
import type { TablePatch, TableState } from '../table/table-params'
import { hasClassFilter, NO_CLASS, ROLE_FILTERS, type PeopleFilter } from './people-schema'
import { useClassOptions } from './use-people'

type Props = {
  filters: TableState<PeopleFilter>['filters']
  onChange: (patch: TablePatch<PeopleFilter>) => void
}

export function RoleFilter({ filters, onChange }: Props) {
  return (
    <div role="tablist" aria-label="Lọc theo nhóm" className="flex flex-wrap gap-2">
      {ROLE_FILTERS.map((f) => (
        <FilterChip
          key={f.label}
          active={filters.role === f.value}
          onClick={() =>
            onChange({ filters: { role: f.value, class: hasClassFilter(f.value) ? filters.class : null } })
          }
        >
          {f.label}
        </FilterChip>
      ))}
    </div>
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
      onChange={(e) =>
        onChange({
          filters: { class: e.target.value || null, role: hasClassFilter(filters.role) ? filters.role : null },
        })
      }
      className="border-input bg-background h-9 w-full max-w-64 rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-11 pointer-coarse:text-base"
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
