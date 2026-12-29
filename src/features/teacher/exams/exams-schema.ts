import type { TableSchema, TableState } from '../table/table-params'
import type { TeacherExam } from '../use-exams'
import type { ExamReviewStatus } from './use-exam-review-status'

export type ExamsFilter = 'status' | 'tag' | 'review'

export const STATUS_FILTERS = [
  { value: null, label: 'Tất cả' },
  { value: 'shown', label: 'Đang hiện' },
  { value: 'hidden', label: 'Đã ẩn' },
] as const

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const TAG_LIST_PATTERN = new RegExp(`^${UUID}(?:,${UUID})*$`, 'i')

export const EXAMS_SCHEMA: TableSchema<ExamsFilter> = {
  filters: {
    status: (value) => STATUS_FILTERS.some((f) => f.value === value),
    tag: (value) => TAG_LIST_PATTERN.test(value),
    review: (value) => value === '1',
  },
  sorts: ['-created'],
  defaultSort: '-created',
}

export const readTagIds = (raw: string | null): string[] => (raw === null ? [] : raw.split(','))

export function filterExams(
  exams: readonly TeacherExam[],
  state: Pick<TableState<ExamsFilter>, 'q' | 'filters'>,
  tagIds: readonly string[],
  review: ReadonlyMap<string, ExamReviewStatus>,
): TeacherExam[] {
  const needle = state.q.toLowerCase()
  const { status } = state.filters
  return exams.filter(
    (exam) =>
      (needle === '' || exam.title.toLowerCase().includes(needle)) &&
      (status === null || exam.is_disabled === (status === 'hidden')) &&
      (state.filters.review === null || review.has(exam.id)) &&
      tagIds.every((id) => exam.tags.some((t) => t.id === id)),
  )
}
