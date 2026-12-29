import type { TableSchema } from '../table/table-params'

export const NO_CLASS = 'none'

export type PeopleFilter = 'role' | 'class'

export const ROLE_FILTERS = [
  { value: null, label: 'Tất cả' },
  { value: 'student', label: 'Học viên' },
  { value: 'teacher', label: 'Giáo viên' },
  { value: 'admin', label: 'Quản trị' },
  { value: 'no-account', label: 'Chưa có tài khoản' },
  { value: 'orphan', label: 'Thiếu hồ sơ' },
] as const

export const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const PEOPLE_SCHEMA: TableSchema<PeopleFilter> = {
  filters: {
    role: (value) => ROLE_FILTERS.some((f) => f.value === value),
    class: (value) => value === NO_CLASS || UUID_PATTERN.test(value),
  },
  sorts: ['name', '-name', 'created', '-created'],
  defaultSort: 'name',
}

// Only students belong to a class: the other groups with a class filter would always be empty.
export const hasClassFilter = (role: string | null) => role === null || role === 'student' || role === 'no-account'
