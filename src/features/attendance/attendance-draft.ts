export type RosterStudent = {
  id: string
  full_name: string
  in_class: boolean
  is_present: boolean | null
  reason: string | null
  note: string | null
}
export type Roster = { marked_at: string | null; students: RosterStudent[] }

// 'skipped' is a student this session does not count for: no row is saved.
export type DraftRow = { status: 'present' | 'absent' | 'skipped'; reason: string; note: string }
export type Draft = Record<string, DraftRow>
export type AttendanceEntry = { student_id: string; is_present: boolean; reason: string | null; note: string | null }

// A session not marked yet starts with everybody present; once marked, a student without a row was left out.
export function toDraft({ marked_at, students }: Roster): Draft {
  return Object.fromEntries(
    students.map(({ id, is_present, reason, note }): [string, DraftRow] => {
      const status = is_present === null ? (marked_at === null ? 'present' : 'skipped') : is_present ? 'present' : 'absent'
      return [id, { status, reason: reason ?? '', note: note ?? '' }]
    }),
  )
}

export type RowError = { studentId: string; field: 'reason' | 'note'; text: string }

export function firstError(students: Pick<RosterStudent, 'id'>[], draft: Draft): RowError | null {
  for (const { id } of students) {
    const { status, reason, note } = draft[id]
    if (status !== 'absent') continue
    if (reason === '') return { studentId: id, field: 'reason', text: 'Chọn lý do nghỉ của em này.' }
    if (reason === 'other' && note.trim() === '') return { studentId: id, field: 'note', text: 'Chọn "Khác" thì cần ghi rõ lý do.' }
  }
  return null
}

export function toEntries(students: Pick<RosterStudent, 'id'>[], draft: Draft): AttendanceEntry[] {
  return students.flatMap(({ id }) => {
    const { status, reason, note } = draft[id]
    if (status === 'skipped') return []
    const absent = status === 'absent'
    return [{ student_id: id, is_present: !absent, reason: absent ? reason : null, note: absent ? note.trim() || null : null }]
  })
}

export function countLabel(draft: Draft): string {
  const count = (status: DraftRow['status']) => Object.values(draft).filter((row) => row.status === status).length
  const skipped = count('skipped')
  return [`Có mặt ${count('present')}`, `Nghỉ ${count('absent')}`, skipped > 0 ? `Không tính ${skipped}` : null]
    .filter(Boolean)
    .join(' · ')
}

export const fieldId = (studentId: string, field: RowError['field']) => `absence-${field}-${studentId}`
