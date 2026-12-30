import type { ReactNode } from 'react'
import { FilterChip } from '@/components/filter-chip'
import { useClassOptions } from '../people/use-people'
import type { TablePatch, TableState } from '../table/table-params'
import { DAY_FILTERS, defaultMin, MIN_OPTIONS, PART_OPTIONS, type AttemptMode, type StatsFilter } from './stats-schema'

type Props = {
  filters: TableState<StatsFilter>['filters']
  onChange: (patch: TablePatch<StatsFilter>) => void
}

export function FilterSelect(props: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      className="border-input bg-background h-9 max-w-64 rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-11 pointer-coarse:text-base"
    >
      {props.children}
    </select>
  )
}

export function DaysFilter({ filters, onChange }: Props) {
  return (
    <div role="tablist" aria-label="Lọc theo thời gian" className="flex flex-wrap gap-2">
      {DAY_FILTERS.map((f) => (
        <FilterChip key={f.label} active={filters.days === f.value} onClick={() => onChange({ filters: { days: f.value } })}>
          {f.label}
        </FilterChip>
      ))}
    </div>
  )
}

export function ClassFilter(props: { value: string | null; allLabel?: string; onChange: (id: string | null) => void }) {
  const { options = [] } = useClassOptions()
  const value = props.value ?? ''
  return (
    <FilterSelect label="Lọc theo lớp" value={value} onChange={(v) => props.onChange(v || null)}>
      <option value="">{props.allLabel ?? 'Mọi lớp'}</option>
      {value !== '' && !options.some((c) => c.id === value) && <option value={value}>Lớp đang lọc</option>}
      {options.map((c) => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
    </FilterSelect>
  )
}

export function StatsClassFilter({ filters, onChange }: Props) {
  return (
    <ClassFilter
      value={filters.class}
      allLabel="Mọi học viên"
      onChange={(id) => onChange({ filters: { class: id } })}
    />
  )
}

export function WrongRateFilters({ filters, mode, onChange }: Props & { mode: AttemptMode | null }) {
  const unit = mode === null ? 'lượt trả lời' : 'học viên trả lời'
  return (
    <div className="flex flex-wrap gap-2">
      <FilterSelect
        label="Lọc theo Part"
        value={filters.part ?? ''}
        onChange={(v) => onChange({ filters: { part: v || null } })}
      >
        <option value="">Mọi Part</option>
        {PART_OPTIONS.map((part) => (
          <option key={part} value={part}>
            Part {part}
          </option>
        ))}
      </FilterSelect>
      <FilterSelect
        label={`Số ${unit} tối thiểu`}
        value={filters.min ?? defaultMin(mode)}
        onChange={(v) => onChange({ filters: { min: v === defaultMin(mode) ? null : v } })}
      >
        {MIN_OPTIONS.map((min) => (
          <option key={min} value={min}>
            Từ {min} {unit}
          </option>
        ))}
      </FilterSelect>
    </div>
  )
}
