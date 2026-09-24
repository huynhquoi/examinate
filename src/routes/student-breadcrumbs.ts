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
  { pattern: '/history', crumbs: [{ kind: 'static', label: 'Lịch sử' }] },
  {
    pattern: '/history/:attemptId',
    crumbs: [{ kind: 'static', label: 'Lịch sử', to: '/history' }, { kind: 'dynamic' }],
  },
]
