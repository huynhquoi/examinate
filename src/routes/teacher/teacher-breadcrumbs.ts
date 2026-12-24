import type { BreadcrumbRoute } from '@/components/app-shell/resolve-breadcrumbs'

export const TEACHER_BREADCRUMBS: BreadcrumbRoute[] = [
  { pattern: '/teacher/exams', crumbs: [{ kind: 'static', label: 'Đề thi' }] },
  {
    pattern: '/teacher/exams/new',
    crumbs: [
      { kind: 'static', label: 'Đề thi', to: '/teacher/exams' },
      { kind: 'static', label: 'Nhập đề mới' },
    ],
  },
  {
    pattern: '/teacher/exams/:examId/edit',
    crumbs: [
      { kind: 'static', label: 'Đề thi', to: '/teacher/exams' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Sửa đề' },
    ],
  },
  { pattern: '/teacher/classes', crumbs: [{ kind: 'static', label: 'Lớp học' }] },
  {
    pattern: '/teacher/classes/:classId',
    crumbs: [
      { kind: 'static', label: 'Lớp học', to: '/teacher/classes' },
      { kind: 'dynamic' },
    ],
  },
  { pattern: '/teacher/students', crumbs: [{ kind: 'static', label: 'Học viên' }] },
  {
    pattern: '/teacher/students/:studentId',
    crumbs: [
      { kind: 'static', label: 'Lớp học', to: '/teacher/classes' },
      { kind: 'dynamic' },
    ],
  },
  {
    pattern: '/teacher/students/:studentId/practice/:attemptId',
    crumbs: [
      { kind: 'static', label: 'Lớp học', to: '/teacher/classes' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Lượt luyện tập' },
    ],
  },
  {
    pattern: '/teacher/students/:studentId/dictation/:attemptId',
    crumbs: [
      { kind: 'static', label: 'Lớp học', to: '/teacher/classes' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Lượt nghe điền từ' },
    ],
  },
  { pattern: '/teacher/practice', crumbs: [{ kind: 'static', label: 'Luyện tập' }] },
  { pattern: '/teacher/scores', crumbs: [{ kind: 'static', label: 'Bảng quy đổi điểm' }] },
  {
    pattern: '/teacher/tools/pdf-cutter',
    crumbs: [
      { kind: 'static', label: 'Công cụ' },
      { kind: 'static', label: 'Cắt trang PDF' },
    ],
  },
]
