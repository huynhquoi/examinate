import { CalendarDays, ChevronDown, Clock, Layers, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import type { HistoryFilters, StatusFilter, TimeFilter, TypeFilter } from '../history-page-logic'

const TIME_OPTIONS: [TimeFilter, string][] = [
  ['all', 'Tất cả thời gian'],
  ['today', 'Hôm nay'],
  ['7d', '7 ngày qua'],
  ['30d', '30 ngày qua'],
]
const TYPE_OPTIONS: [TypeFilter, string][] = [
  ['all', 'Tất cả loại luyện tập'],
  ['full', 'Toàn đề'],
  ['listening', 'Nghe'],
  ['reading', 'Đọc'],
]
const STATUS_OPTIONS: [StatusFilter, string][] = [
  ['all', 'Tất cả trạng thái'],
  ['done', 'Hoàn thành'],
  ['doing', 'Đang làm'],
  ['incomplete', 'Chưa hoàn thành'],
]

type SelectProps<T extends string> = {
  icon: ReactNode
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}

function FilterSelect<T extends string>({ icon, label, value, options, onChange }: SelectProps<T>) {
  return (
    <label className="border-border bg-card relative flex min-h-11 min-w-0 items-center rounded-xl border-[1.5px] shadow-sm">
      <span aria-hidden className="text-muted-foreground pointer-events-none absolute left-3">
        {icon}
      </span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-full min-h-10 w-full min-w-0 appearance-none truncate bg-transparent pr-9 pl-10 text-sm font-medium outline-none"
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="text-muted-foreground pointer-events-none absolute right-3 size-4" />
    </label>
  )
}

type Props = { filters: HistoryFilters; onChange: (next: HistoryFilters) => void }

export function HistoryPageFilters({ filters, onChange }: Props) {
  const set = <K extends keyof HistoryFilters>(key: K, value: HistoryFilters[K]) => onChange({ ...filters, [key]: value })

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-[repeat(3,auto)_minmax(10rem,1fr)]">
      <FilterSelect icon={<CalendarDays className="size-4" />} label="Lọc theo thời gian" value={filters.time} options={TIME_OPTIONS} onChange={(v) => set('time', v)} />
      <FilterSelect icon={<Layers className="size-4" />} label="Lọc theo loại luyện tập" value={filters.type} options={TYPE_OPTIONS} onChange={(v) => set('type', v)} />
      <FilterSelect icon={<Clock className="size-4" />} label="Lọc theo trạng thái" value={filters.status} options={STATUS_OPTIONS} onChange={(v) => set('status', v)} />
      <div className="relative sm:col-span-3 xl:col-span-1">
        <Search aria-hidden className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          type="search"
          aria-label="Tìm theo tên đề"
          placeholder="Tìm theo tên đề..."
          value={filters.query}
          onChange={(e) => set('query', e.target.value)}
          className="border-border h-11 rounded-xl border-[1.5px] pl-10 shadow-sm"
        />
      </div>
    </div>
  )
}
