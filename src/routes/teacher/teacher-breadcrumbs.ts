import type { BreadcrumbRoute } from '@/components/app-shell/resolve-breadcrumbs'

export const TEACHER_BREADCRUMBS: BreadcrumbRoute[] = [
  { pattern: '/teacher/classes', crumbs: [{ kind: 'static', label: 'Lớp học' }] },
  {
    pattern: '/teacher/classes/:classId',
    crumbs: [
      { kind: 'static', label: 'Lớp học', to: '/teacher/classes' },
      { kind: 'dynamic' },
    ],
  },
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
]
