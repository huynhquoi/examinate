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
  // Empty crumbs deliberately hides the breadcrumb bar on the attempt page.
  { pattern: '/practice/:examId/do', crumbs: [] },
  {
    pattern: '/practice/:examId/result',
    crumbs: [
      { kind: 'static', label: 'Luyện tập thi', to: '/practice' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Kết quả' },
    ],
  },
  {
    pattern: '/practice/:examId/study',
    crumbs: [
      { kind: 'static', label: 'Luyện tập thi', to: '/practice' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Luyện tập' },
    ],
  },
  {
    pattern: '/practice/:examId/wrong',
    crumbs: [
      { kind: 'static', label: 'Luyện tập thi', to: '/practice' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Câu sai' },
    ],
  },
  { pattern: '/dictation', crumbs: [{ kind: 'static', label: 'Luyện nghe điền từ' }] },
  // Must stay before /dictation/:examId or the sequential match treats "parts"/"history" as an examId.
  { pattern: '/dictation/parts', crumbs: [{ kind: 'static', label: 'Luyện nghe điền từ' }] },
  { pattern: '/dictation/history', crumbs: [{ kind: 'static', label: 'Luyện nghe điền từ' }] },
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
  { pattern: '/dictation/:examId/:groupId', crumbs: [] },
  {
    pattern: '/dictation/:examId/:groupId/result',
    crumbs: [
      { kind: 'static', label: 'Luyện nghe điền từ', to: '/dictation' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Kết quả' },
    ],
  },
  { pattern: '/history', crumbs: [{ kind: 'static', label: 'Lịch sử' }] },
  { pattern: '/vocab', crumbs: [{ kind: 'static', label: 'Sổ từ vựng' }] },
  { pattern: '/vocab/flashcard', crumbs: [{ kind: 'static', label: 'Sổ từ vựng' }] },
  { pattern: '/vocab/stats', crumbs: [{ kind: 'static', label: 'Sổ từ vựng' }] },
  {
    pattern: '/vocab/review',
    crumbs: [{ kind: 'static', label: 'Sổ từ vựng', to: '/vocab' }, { kind: 'static', label: 'Ôn tập' }],
  },
  {
    pattern: '/vocab/books',
    crumbs: [{ kind: 'static', label: 'Sổ từ vựng', to: '/vocab' }, { kind: 'static', label: 'Sổ có sẵn' }],
  },
  {
    pattern: '/vocab/books/:bookId',
    crumbs: [
      { kind: 'static', label: 'Sổ từ vựng', to: '/vocab' },
      { kind: 'static', label: 'Sổ có sẵn', to: '/vocab/books' },
      { kind: 'dynamic' },
    ],
  },
  {
    pattern: '/vocab/books/:bookId/learn',
    crumbs: [
      { kind: 'static', label: 'Sổ từ vựng', to: '/vocab' },
      { kind: 'static', label: 'Sổ có sẵn', to: '/vocab/books' },
      { kind: 'dynamic' },
      { kind: 'static', label: 'Học từ mới' },
    ],
  },
  {
    pattern: '/history/:attemptId',
    crumbs: [{ kind: 'static', label: 'Lịch sử', to: '/history' }, { kind: 'dynamic' }],
  },
]
