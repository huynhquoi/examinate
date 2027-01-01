import { resolveBreadcrumbs, type Crumb } from '../src/components/app-shell/resolve-breadcrumbs.ts'
import { ADMIN_BREADCRUMBS } from '../src/routes/admin/admin-breadcrumbs.ts'
import { TEACHER_BREADCRUMBS } from '../src/routes/class-breadcrumbs.ts'
import { STUDENT_BREADCRUMBS } from '../src/routes/student-breadcrumbs.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ALL_ROUTES = [...TEACHER_BREADCRUMBS, ...ADMIN_BREADCRUMBS, ...STUDENT_BREADCRUMBS]

function labelsOf(crumbs: Crumb[] | null): string[] {
  return crumbs?.map((c) => c.label) ?? []
}

console.log('\n══ 1. route → nhãn (nhãn động: chưa có → "…", đã có → giá trị thật) ══')

const CASES: {
  path: string
  routes: typeof ALL_ROUTES
  dynamicLabel: string | null
  expected: string[]
}[] = [
  { path: '/admin/exams', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Đề thi'] },
  {
    path: '/admin/exams/new',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Đề thi', 'Nhập đề mới'],
  },
  {
    path: '/admin/exams/e1/edit',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Đề thi', '…', 'Sửa đề'],
  },
  {
    path: '/admin/exams/e1/edit',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Đề thi', 'TOEIC Test 1', 'Sửa đề'],
  },
  { path: '/admin/assignments', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Bài giao'] },
  { path: '/admin/tuition', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Học phí'] },
  { path: '/classes/tuition', routes: TEACHER_BREADCRUMBS, dynamicLabel: null, expected: ['Lớp học', 'Học phí'] },
  { path: '/classes', routes: TEACHER_BREADCRUMBS, dynamicLabel: null, expected: ['Lớp học'] },
  { path: '/classes/c1', routes: TEACHER_BREADCRUMBS, dynamicLabel: 'TOEIC-01', expected: ['Lớp học', 'TOEIC-01'] },
  { path: '/admin/classes/c1', routes: ADMIN_BREADCRUMBS, dynamicLabel: 'TOEIC-01', expected: ['Lớp học', 'TOEIC-01'] },
  {
    path: '/classes/c1/assignments/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'ETS 2024 Test 1',
    expected: ['Lớp học', 'ETS 2024 Test 1'],
  },
  {
    path: '/admin/classes/c1/assignments/a1',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: 'ETS 2024 Test 1',
    expected: ['Lớp học', 'ETS 2024 Test 1'],
  },
  {
    path: '/admin/students/s1',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Học viên', 'Nguyễn Văn An'],
  },
  {
    path: '/admin/students/s1/practice/a1',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Học viên', 'Nguyễn Văn An', 'Lượt luyện tập'],
  },
  { path: '/admin/vocab-books', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Sổ từ vựng'] },
  { path: '/admin/users', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Người dùng'] },
  { path: '/admin', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Tổng quan'] },
  {
    path: '/students/s1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Lớp học', '…'],
  },
  {
    path: '/students/s1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Lớp học', 'Nguyễn Văn An'],
  },
  {
    path: '/students/s1/practice/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Lớp học', '…', 'Lượt luyện tập'],
  },
  {
    path: '/students/s1/practice/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Lớp học', 'Nguyễn Văn An', 'Lượt luyện tập'],
  },
  {
    path: '/students/s1/dictation/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Lớp học', '…', 'Lượt nghe điền từ'],
  },
  {
    path: '/students/s1/dictation/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Lớp học', 'Nguyễn Văn An', 'Lượt nghe điền từ'],
  },
  { path: '/admin/practice', routes: ADMIN_BREADCRUMBS, dynamicLabel: null, expected: ['Học tập'] },
  {
    path: '/admin/vocab-books/b1',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: 'Sổ mẫu',
    expected: ['Sổ từ vựng', 'Sổ mẫu'],
  },
  {
    path: '/admin/scores',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Quy đổi điểm'],
  },
  {
    path: '/admin/tools/pdf-cutter',
    routes: ADMIN_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Công cụ', 'Cắt trang PDF'],
  },
  { path: '/practice', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Luyện tập thi'] },
  {
    path: '/practice/e1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện tập thi', '…'],
  },
  {
    path: '/practice/e1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện tập thi', 'TOEIC Test 1'],
  },
  {
    path: '/practice/e1/setup',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện tập thi', '…', 'Chọn part'],
  },
  {
    path: '/practice/e1/setup',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện tập thi', 'TOEIC Test 1', 'Chọn part'],
  },
  { path: '/practice/e1/do', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: [] },
  {
    path: '/practice/e1/study',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện tập thi', 'TOEIC Test 1', 'Luyện tập'],
  },
  {
    path: '/practice/e1/wrong',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện tập thi', 'TOEIC Test 1', 'Câu sai'],
  },
  {
    path: '/practice/e1/result',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện tập thi', 'TOEIC Test 1', 'Kết quả'],
  },
  {
    path: '/dictation',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện nghe điền từ'],
  },
  {
    path: '/dictation/e1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện nghe điền từ', 'TOEIC Test 1'],
  },
  { path: '/dictation/e1/g1', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: [] },
  {
    path: '/dictation/e1/g1/result',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện nghe điền từ', 'TOEIC Test 1', 'Kết quả'],
  },
  {
    path: '/dictation/parts',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện nghe điền từ'],
  },
  {
    path: '/dictation/history',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện nghe điền từ'],
  },
  {
    path: '/dictation/history/a1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện nghe điền từ', 'Lịch sử', '…'],
  },
  {
    path: '/dictation/history/a1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện nghe điền từ', 'Lịch sử', 'TOEIC Test 1'],
  },
  { path: '/history', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Lịch sử'] },
  { path: '/vocab', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Sổ từ vựng'] },
  { path: '/vocab/flashcard', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Sổ từ vựng'] },
  { path: '/vocab/stats', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Sổ từ vựng'] },
  { path: '/vocab/review', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Sổ từ vựng', 'Ôn tập'] },
  { path: '/vocab/books', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: ['Sổ từ vựng', 'Sổ có sẵn'] },
  {
    path: '/vocab/books/b1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'Sổ mẫu',
    expected: ['Sổ từ vựng', 'Sổ có sẵn', 'Sổ mẫu'],
  },
  {
    path: '/vocab/books/b1/learn',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'Sổ mẫu',
    expected: ['Sổ từ vựng', 'Sổ có sẵn', 'Sổ mẫu', 'Học từ mới'],
  },
  {
    path: '/history/a1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Lịch sử', '…'],
  },
  {
    path: '/history/a1',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'Chi tiết lượt',
    expected: ['Lịch sử', 'Chi tiết lượt'],
  },
]

const CLASS_PARENT = { label: 'TF106', to: '/classes/c1' }
for (const [path, routes, expected] of [
  ['/students/s1', TEACHER_BREADCRUMBS, ['Lớp học', 'TF106', 'Nguyễn Văn An']],
  ['/admin/students/s1', ADMIN_BREADCRUMBS, ['Học viên', 'TF106', 'Nguyễn Văn An']],
  ['/students/s1/practice/a1', TEACHER_BREADCRUMBS, ['Lớp học', 'TF106', 'Nguyễn Văn An', 'Lượt luyện tập']],
] as const) {
  const crumbs = resolveBreadcrumbs(path, routes, 'Nguyễn Văn An', CLASS_PARENT)
  want(
    JSON.stringify(labelsOf(crumbs)) === JSON.stringify(expected) && crumbs?.[1].to === CLASS_PARENT.to,
    `${path} (parent=TF106) → ${JSON.stringify(expected)}`,
  )
}

for (const c of CASES) {
  const actual = labelsOf(resolveBreadcrumbs(c.path, c.routes, c.dynamicLabel))
  want(
    JSON.stringify(actual) === JSON.stringify(c.expected),
    `${c.path} (dynamicLabel=${JSON.stringify(c.dynamicLabel)}) → ${JSON.stringify(c.expected)}`,
    JSON.stringify(actual),
  )
}

want(
  CASES.length === 54,
  'ĐỐI CHỨNG: đủ 54 ca (27 route GV/admin + 27 route HS, gồm /practice/:examId/{study,wrong} (phase 08, có breadcrumb vì không chặn rời trang), gồm /dictation/parts + /vocab{,/flashcard,/stats,/review,/books…} — phase 03 thêm ' +
    '/practice/:examId/{setup,do,result} + /dictation/:examId/{:groupId,:groupId/result}: ' +
    'setup/result mỗi route 1-2 biến thể nhãn động, do/:groupId chỉ 1 ca vì ' +
    '`crumbs: []` không có gì để biến thể)',
  String(CASES.length),
)

console.log('\n══ 2. crumb cuối không mang `to` (trang hiện tại, không tự link) ══')

let anyRouteEmpty = false
for (const route of ALL_ROUTES) {
  if (route.crumbs.length === 0) continue

  const probePath = route.pattern.replace(/:[a-zA-Z]+/g, 'x')
  const resolved = resolveBreadcrumbs(probePath, [route], 'X')
  if (!resolved || resolved.length === 0) {
    anyRouteEmpty = true
    want(false, `${route.pattern}: resolve được (probe path: ${probePath})`, 'KHÔNG KHỚP')
    continue
  }
  const last = resolved[resolved.length - 1]
  want(last.to === undefined, `${route.pattern}: crumb cuối ("${last.label}") không có \`to\``, JSON.stringify(last))
}
want(!anyRouteEmpty, 'ĐỐI CHỨNG: mọi pattern (trừ trang làm bài `crumbs: []`) tự khớp được probe path của chính nó')

console.log('\n══ 3. crumb động không bao giờ mang `to` ══')

let dynamicCrumbCount = 0
for (const route of ALL_ROUTES) {
  const probePath = route.pattern.replace(/:[a-zA-Z]+/g, 'x')
  const resolved = resolveBreadcrumbs(probePath, [route], 'Nhãn động')
  // An unset parent segment is not rendered, so it must not shift the index.
  for (const [i, seg] of route.crumbs.filter((c) => c.kind !== 'parent').entries()) {
    if (seg.kind !== 'dynamic') continue
    dynamicCrumbCount++
    const crumb = resolved?.[i]
    want(
      crumb !== undefined && crumb.to === undefined,
      `${route.pattern}: crumb động ở vị trí ${i} không có \`to\``,
      JSON.stringify(crumb),
    )
  }
}
want(dynamicCrumbCount > 0, `ĐỐI CHỨNG: có ít nhất 1 crumb động để kiểm (đếm được ${dynamicCrumbCount})`, String(dynamicCrumbCount))

console.log('\n══ 4. path lạ → null ══')

want(
  resolveBreadcrumbs('/khong-ton-tai', ALL_ROUTES, null) === null,
  'path không khớp route nào trong 2 bảng → null',
)
want(
  resolveBreadcrumbs('/admin/exams/extra/segment/qua-dai', ALL_ROUTES, null) === null,
  'path THỪA segment so với mọi pattern (exact match) → null',
)
want(
  resolveBreadcrumbs('/admin/exams', ALL_ROUTES, null) !== null,
  'ĐỐI CHỨNG: path thật (/admin/exams) PHẢI khớp được, không phải null luôn luôn',
)

const doResolved = resolveBreadcrumbs('/practice/e1/do', STUDENT_BREADCRUMBS, null)
want(
  doResolved !== null && doResolved.length === 0,
  "'/practice/e1/do' → mảng RỖNG (trang làm bài ẩn breadcrumb), KHÔNG phải null",
  JSON.stringify(doResolved),
)

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('bảng route → breadcrumb khớp cấu hình thật'))
