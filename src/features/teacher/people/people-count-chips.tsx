import { GraduationCap, KeyRound, School, UserX, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ErrorNote } from '../components/error-note'
import type { TablePatch, TableState } from '../table/table-params'
import { NO_CLASS, type PeopleFilter, type PeopleFilters } from './people-schema'
import { usePeopleCounts, type PeopleCounts } from './use-people'

const ALL: PeopleFilters = { role: null, status: null, class: null }

const CHIPS: { label: string; icon: LucideIcon; count: keyof PeopleCounts; filters: PeopleFilters }[] = [
  { label: 'Học viên', icon: GraduationCap, count: 'students', filters: { ...ALL, role: 'student' } },
  { label: 'Chưa xếp lớp', icon: School, count: 'students_no_class', filters: { ...ALL, class: NO_CLASS } },
  { label: 'Chưa có tài khoản', icon: KeyRound, count: 'students_no_account', filters: { ...ALL, status: 'no-account' } },
  { label: 'Thiếu hồ sơ', icon: UserX, count: 'orphan_accounts', filters: { ...ALL, status: 'orphan' } },
]

type Props = {
  state: TableState<PeopleFilter>
  onChange: (patch: TablePatch<PeopleFilter>) => void
}

export function PeopleCountChips({ state, onChange }: Props) {
  const counts = usePeopleCounts()
  // Pressed only when nothing else narrows the list: the number then equals the rows below.
  const isActive = ({ role, status, class: classId }: PeopleFilters) =>
    state.q === '' && state.filters.role === role && state.filters.status === status && state.filters.class === classId

  return (
    <>
      <div role="group" aria-label="Lọc nhanh" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {CHIPS.map(({ label, icon: Icon, count, filters }) => {
          const active = isActive(filters)
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ q: '', filters: active ? ALL : filters })}
              className={cn(
                'focus-visible:ring-ring/50 flex items-center gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left outline-none transition-colors focus-visible:ring-2',
                active
                  ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
                  : 'border-border bg-card hover:bg-accent',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'text-primary-soft-foreground flex size-10 shrink-0 items-center justify-center rounded-lg',
                  active ? 'bg-card' : 'bg-primary-soft',
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-2xl font-bold tabular-nums">
                  {counts.data ? counts.data[count].toLocaleString('vi-VN') : '—'}
                </span>
                <span className={cn('block text-sm', !active && 'text-muted-foreground')}>{label}</span>
              </span>
            </button>
          )
        })}
      </div>
      <ErrorNote error={counts.error} fallback="Không tải được số đếm." />
    </>
  )
}
