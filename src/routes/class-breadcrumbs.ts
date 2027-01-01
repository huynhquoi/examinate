import type { BreadcrumbRoute, BreadcrumbSegment } from '@/components/app-shell/resolve-breadcrumbs'

// The class and student screens live at / for teachers and under /admin for the admin.
function classBreadcrumbs(base: '' | '/admin', studentParent: BreadcrumbSegment): BreadcrumbRoute[] {
  const student: BreadcrumbSegment[] = [studentParent, { kind: 'parent' }, { kind: 'dynamic' }]
  return [
    { pattern: `${base}/classes`, crumbs: [{ kind: 'static', label: 'Lớp học' }] },
    {
      pattern: `${base}/classes/:classId`,
      crumbs: [{ kind: 'static', label: 'Lớp học', to: `${base}/classes` }, { kind: 'dynamic' }],
    },
    {
      pattern: `${base}/classes/:classId/assignments/:assignmentId`,
      crumbs: [{ kind: 'static', label: 'Lớp học', to: `${base}/classes` }, { kind: 'parent' }, { kind: 'dynamic' }],
    },
    { pattern: `${base}/students/:studentId`, crumbs: student },
    {
      pattern: `${base}/students/:studentId/practice/:attemptId`,
      crumbs: [...student, { kind: 'static', label: 'Lượt luyện tập' }],
    },
    {
      pattern: `${base}/students/:studentId/dictation/:attemptId`,
      crumbs: [...student, { kind: 'static', label: 'Lượt nghe điền từ' }],
    },
    {
      pattern: `${base}/students/:studentId/reports/:reportId`,
      crumbs: [...student, { kind: 'static', label: 'Báo cáo học tập' }],
    },
  ]
}

// The first match wins, so this fixed path comes before /classes/:classId.
export const TEACHER_BREADCRUMBS: BreadcrumbRoute[] = [
  {
    pattern: '/classes/tuition',
    crumbs: [
      { kind: 'static', label: 'Lớp học', to: '/classes' },
      { kind: 'static', label: 'Học phí' },
    ],
  },
  ...classBreadcrumbs('', { kind: 'static', label: 'Lớp học', to: '/classes' }),
]
export const ADMIN_CLASS_BREADCRUMBS = classBreadcrumbs('/admin', { kind: 'static', label: 'Học viên', to: '/admin/users?role=student' })
