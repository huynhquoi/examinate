import type { BreadcrumbRoute } from '@/components/app-shell/resolve-breadcrumbs'
import { ADMIN_CLASS_BREADCRUMBS } from '../class-breadcrumbs'

export const ADMIN_BREADCRUMBS: BreadcrumbRoute[] = [
  { pattern: '/admin', crumbs: [{ kind: 'static', label: 'Tổng quan' }] },
  { pattern: '/admin/exams', crumbs: [{ kind: 'static', label: 'Đề thi' }] },
  {
    pattern: '/admin/exams/new',
    crumbs: [
      { kind: 'static', label: 'Đề thi', to: '/admin/exams' },
      { kind: 'static', label: 'Nhập đề mới' },
    ],
  },
  {
    pattern: '/admin/exams/:examId/edit',
    crumbs: [
      { kind: 'static', label: 'Đề thi', to: '/admin/exams' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Sửa đề' },
    ],
  },
  { pattern: '/admin/practice', crumbs: [{ kind: 'static', label: 'Học tập' }] },
  { pattern: '/admin/scores', crumbs: [{ kind: 'static', label: 'Quy đổi điểm' }] },
  {
    pattern: '/admin/tools/pdf-cutter',
    crumbs: [
      { kind: 'static', label: 'Công cụ' },
      { kind: 'static', label: 'Cắt trang PDF' },
    ],
  },
  { pattern: '/admin/vocab-books', crumbs: [{ kind: 'static', label: 'Sổ từ vựng' }] },
  {
    pattern: '/admin/vocab-books/:bookId',
    crumbs: [{ kind: 'static', label: 'Sổ từ vựng', to: '/admin/vocab-books' }, { kind: 'dynamic' }],
  },
  { pattern: '/admin/assignments', crumbs: [{ kind: 'static', label: 'Bài giao' }] },
  { pattern: '/admin/tuition', crumbs: [{ kind: 'static', label: 'Học phí' }] },
  { pattern: '/admin/users', crumbs: [{ kind: 'static', label: 'Người dùng' }] },
  ...ADMIN_CLASS_BREADCRUMBS,
]
