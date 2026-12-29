import { ClassFilter, FilterSelect } from '../stats/stats-filters'
import type { TablePatch } from '../table/table-params'
import type { OverviewFilter } from './overview-schema'

type Props = { classId: string | null; days: 7 | 30; onChange: (patch: TablePatch<OverviewFilter>) => void }

export function OverviewFilters({ classId, days, onChange }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      <ClassFilter value={classId} allLabel="Tất cả lớp" onChange={(id) => onChange({ filters: { class: id } })} />
      <FilterSelect
        label="Lọc theo thời gian"
        value={String(days)}
        onChange={(value) => onChange({ filters: { days: value === '30' ? '30' : null } })}
      >
        <option value="7">7 ngày qua</option>
        <option value="30">30 ngày qua</option>
      </FilterSelect>
    </div>
  )
}
