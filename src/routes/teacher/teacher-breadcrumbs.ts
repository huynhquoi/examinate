/**
 * Bảng route → breadcrumb của GV, đúng thứ tự bảng "Breadcrumb" ở phase-03.md.
 * Crumb cha là link (`to`), crumb động là text (không `to`), crumb CUỐI của mỗi
 * route luôn là text hiện tại (không `to`) dù khai `to` hay không.
 */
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
  { pattern: '/teacher/students', crumbs: [{ kind: 'static', label: 'Học sinh' }] },
  {
    pattern: '/teacher/students/:studentId',
    crumbs: [
      { kind: 'static', label: 'Học sinh', to: '/teacher/students' },
      { kind: 'dynamic' },
    ],
  },
  {
    pattern: '/teacher/students/:studentId/practice/:attemptId',
    crumbs: [
      { kind: 'static', label: 'Học sinh', to: '/teacher/students' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Lượt luyện tập' },
    ],
  },
  {
    pattern: '/teacher/students/:studentId/dictation/:attemptId',
    crumbs: [
      { kind: 'static', label: 'Học sinh', to: '/teacher/students' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Lượt dictation' },
    ],
  },
  { pattern: '/teacher/practice', crumbs: [{ kind: 'static', label: 'Luyện tập' }] },
  { pattern: '/teacher/scores', crumbs: [{ kind: 'static', label: 'Bảng quy đổi điểm' }] },
  {
    pattern: '/teacher/tools/pdf-cutter',
    crumbs: [
      // "Công cụ" không có trang liệt kê riêng → KHÔNG `to` (không phải mọi crumb cha
      // đều là link, chỉ crumb có route thật mới link — tránh link chết).
      { kind: 'static', label: 'Công cụ' },
      { kind: 'static', label: 'Cắt trang PDF' },
    ],
  },
]
