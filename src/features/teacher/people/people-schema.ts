import type { TableSchema, TableState } from '../table/table-params'
import { PERSON_STATUSES } from './people-status'

export const NO_CLASS = 'none'

export type PeopleFilter = 'role' | 'status' | 'class'
export type PeopleFilters = TableState<PeopleFilter>['filters']

export const ROLE_FILTERS = [
  { value: null, label: 'Tất cả' },
  { value: 'student', label: 'Học viên' },
  { value: 'teacher', label: 'Giáo viên' },
  { value: 'admin', label: 'Quản trị' },
] as const

export const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const PEOPLE_SCHEMA: TableSchema<PeopleFilter> = {
  filters: {
    role: (value) => ROLE_FILTERS.some((f) => f.value === value),
    status: (value) => PERSON_STATUSES.some((status) => status === value),
    class: (value) => value === NO_CLASS || UUID_PATTERN.test(value),
  },
  sorts: ['name', '-name', 'created', '-created'],
  defaultSort: 'name',
}

const isStaff = (role: string | null) => role === 'teacher' || role === 'admin'

// The filter just chosen wins: others that would leave the list empty by definition are dropped.
export function chooseFilter(current: PeopleFilters, name: PeopleFilter, value: string | null): PeopleFilters {
  const next = { ...current, [name]: value }
  if (value === null) return next
  if (name === 'status') {
    if (value === 'orphan') return { role: null, status: value, class: null }
    if (value === 'no-account' && isStaff(next.role)) next.role = null
    return next
  }
  if (next.status === 'orphan') next.status = null
  if (name === 'class' && isStaff(next.role)) next.role = null
  if (name === 'role' && isStaff(value)) {
    next.class = null
    if (next.status === 'no-account') next.status = null
  }
  return next
}

// Links saved before status had its own filter; null = nothing to change.
export function upgradePeopleLink(params: URLSearchParams): URLSearchParams | null {
  const role = params.get('role')
  if (role !== 'no-account' && role !== 'orphan') return null
  const next = new URLSearchParams(params)
  next.delete('role')
  next.delete('page')
  if (role === 'orphan') next.delete('class')
  next.set('status', role)
  return next
}
