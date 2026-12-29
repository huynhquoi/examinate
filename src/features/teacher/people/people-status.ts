export type PersonStatus = 'orphan' | 'disabled' | 'no-account' | 'active'

export const STATUS_LABELS: Record<PersonStatus, string> = {
  orphan: 'Thiếu hồ sơ',
  disabled: 'Bị khoá',
  'no-account': 'Chưa có tài khoản',
  active: 'Đã có tài khoản',
}

export const STATUS_BADGES = {
  orphan: 'reading',
  disabled: 'destructive',
  'no-account': 'muted',
  active: 'success',
} as const satisfies Record<PersonStatus, string>

export const PERSON_STATUSES = Object.keys(STATUS_LABELS) as PersonStatus[]
