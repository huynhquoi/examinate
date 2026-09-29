/**
 * Bảng route → breadcrumb của HS, đúng thứ tự bảng "Breadcrumb" ở phase-03.md.
 * Cùng quy ước `teacher-breadcrumbs.ts`: crumb cha là link, crumb động là text.
 */
import type { BreadcrumbRoute } from '@/components/app-shell/resolve-breadcrumbs'

export const STUDENT_BREADCRUMBS: BreadcrumbRoute[] = [
  { pattern: '/practice', crumbs: [{ kind: 'static', label: 'Luyện tập thi' }] },
  {
    pattern: '/practice/:examId',
    crumbs: [{ kind: 'static', label: 'Luyện tập thi', to: '/practice' }, { kind: 'dynamic' }],
  },
  {
    pattern: '/practice/:examId/setup',
    crumbs: [
      { kind: 'static', label: 'Luyện tập thi', to: '/practice' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Chọn part' },
    ],
  },
  // `crumbs: []` = trang làm bài, KHÔNG có thanh breadcrumb (tường minh — khác việc
  // "quên cấu hình" mà `resolveBreadcrumbs` trả `null`). `app-shell-header.tsx` chỉ
  // render dòng breadcrumb khi `crumbs.length > 0`.
  { pattern: '/practice/:examId/do', crumbs: [] },
  {
    pattern: '/practice/:examId/result',
    crumbs: [
      { kind: 'static', label: 'Luyện tập thi', to: '/practice' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Kết quả' },
    ],
  },
  { pattern: '/dictation', crumbs: [{ kind: 'static', label: 'Luyện nghe điền từ' }] },
  // `/dictation/history*` PHẢI đứng TRƯỚC `/dictation/:examId` — `resolveBreadcrumbs`
  // khớp bằng `.find()` tuần tự (matchPath), nên nếu `/dictation/:examId` đứng
  // trước, nó sẽ khớp NHẦM `/dictation/history` (coi "history" là examId).
  {
    pattern: '/dictation/history',
    crumbs: [
      { kind: 'static', label: 'Luyện nghe điền từ', to: '/dictation' },
      { kind: 'static', label: 'Lịch sử' },
    ],
  },
  {
    pattern: '/dictation/history/:attemptId',
    crumbs: [
      { kind: 'static', label: 'Luyện nghe điền từ', to: '/dictation' },
      { kind: 'static', label: 'Lịch sử', to: '/dictation/history' },
      { kind: 'dynamic' },
    ],
  },
  {
    pattern: '/dictation/:examId',
    crumbs: [
      { kind: 'static', label: 'Luyện nghe điền từ', to: '/dictation' },
      { kind: 'dynamic' },
    ],
  },
  // Hai hàng dưới PHẢI đứng SAU `/dictation/history*` ở trên — `resolveBreadcrumbs`
  // khớp `.find()` tuần tự, `/dictation/:examId/:groupId` (3 segment) sẽ khớp NHẦM
  // `/dictation/history/a1` (cũng 3 segment) nếu đứng trước.
  { pattern: '/dictation/:examId/:groupId', crumbs: [] }, // trang làm bài — ẩn breadcrumb
  {
    pattern: '/dictation/:examId/:groupId/result',
    crumbs: [
      { kind: 'static', label: 'Luyện nghe điền từ', to: '/dictation' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Kết quả' },
    ],
  },
  { pattern: '/history', crumbs: [{ kind: 'static', label: 'Lịch sử' }] },
  {
    pattern: '/history/:attemptId',
    crumbs: [{ kind: 'static', label: 'Lịch sử', to: '/history' }, { kind: 'dynamic' }],
  },
]
