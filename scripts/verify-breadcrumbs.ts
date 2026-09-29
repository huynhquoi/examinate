/**
 * Cưỡng chế bảng route → breadcrumb (phase 03, `khung-trang-chung-gv-hs.md`) khớp
 * ĐÚNG với `resolve-breadcrumbs.ts` + hai bảng cấu hình thật (`teacher-breadcrumbs.ts`,
 * `student-breadcrumbs.ts`) — không phải chép tay lại một bảng thứ hai rồi để nó trôi
 * khỏi bảng gốc trong phase file.
 *
 * Bốn nhóm phép kiểm:
 *   1. Mỗi route GV/HS khớp đúng chuỗi nhãn kỳ vọng, cả khi nhãn động CHƯA có
 *      (→ "…") lẫn khi ĐÃ có (→ giá trị thật).
 *   2. Crumb cuối cùng của mọi route không mang `to` (luôn là trang hiện tại, không
 *      tự link tới chính nó).
 *   3. Crumb ĐỘNG không bao giờ mang `to` (không link) — đúng quy ước "crumb cha là
 *      link; crumb động là text, không link".
 *   4. Path không khớp route nào → `resolveBreadcrumbs` trả `null`.
 *
 * Mỗi nhóm có ĐỐI CHỨNG riêng để tự thử regex/logic trên một mẫu SAI trước khi tin
 * mẫu ĐÚNG (cùng phong cách `verify-exam-theme-isolation.ts`).
 *
 * Chạy: npm run verify:breadcrumbs
 */
import { resolveBreadcrumbs, type Crumb } from '../src/components/app-shell/resolve-breadcrumbs.ts'
import { TEACHER_BREADCRUMBS } from '../src/routes/teacher/teacher-breadcrumbs.ts'
import { STUDENT_BREADCRUMBS } from '../src/routes/student-breadcrumbs.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ALL_ROUTES = [...TEACHER_BREADCRUMBS, ...STUDENT_BREADCRUMBS]

function labelsOf(crumbs: Crumb[] | null): string[] {
  return crumbs?.map((c) => c.label) ?? []
}

// ════════════════════════════════════════════════════════════════════════════════
// 1. Bảng route → nhãn, đúng thứ tự bảng ở phase-03.md
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 1. route → nhãn (nhãn động: chưa có → "…", đã có → giá trị thật) ══')

const CASES: {
  path: string
  routes: typeof ALL_ROUTES
  dynamicLabel: string | null
  expected: string[]
}[] = [
  { path: '/teacher/exams', routes: TEACHER_BREADCRUMBS, dynamicLabel: null, expected: ['Đề thi'] },
  {
    path: '/teacher/exams/new',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Đề thi', 'Nhập đề mới'],
  },
  {
    path: '/teacher/exams/e1/edit',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Đề thi', '…', 'Sửa đề'],
  },
  {
    path: '/teacher/exams/e1/edit',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Đề thi', 'TOEIC Test 1', 'Sửa đề'],
  },
  { path: '/teacher/students', routes: TEACHER_BREADCRUMBS, dynamicLabel: null, expected: ['Học sinh'] },
  {
    path: '/teacher/students/s1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Học sinh', '…'],
  },
  {
    path: '/teacher/students/s1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Học sinh', 'Nguyễn Văn An'],
  },
  {
    path: '/teacher/students/s1/practice/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Học sinh', '…', 'Lượt luyện tập'],
  },
  {
    path: '/teacher/students/s1/practice/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Học sinh', 'Nguyễn Văn An', 'Lượt luyện tập'],
  },
  {
    path: '/teacher/students/s1/dictation/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Học sinh', '…', 'Lượt dictation'],
  },
  {
    path: '/teacher/students/s1/dictation/a1',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: 'Nguyễn Văn An',
    expected: ['Học sinh', 'Nguyễn Văn An', 'Lượt dictation'],
  },
  { path: '/teacher/practice', routes: TEACHER_BREADCRUMBS, dynamicLabel: null, expected: ['Luyện tập'] },
  {
    path: '/teacher/scores',
    routes: TEACHER_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Bảng quy đổi điểm'],
  },
  {
    path: '/teacher/tools/pdf-cutter',
    routes: TEACHER_BREADCRUMBS,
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
  // Trang làm bài — `crumbs: []`, KHÔNG phải thiếu cấu hình (khác path lạ → `null`,
  // xem nhóm 4 bên dưới).
  { path: '/practice/e1/do', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: [] },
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
  // Trang làm bài của một đoạn — `crumbs: []`, cùng lý do `/practice/e1/do` ở trên.
  { path: '/dictation/e1/g1', routes: STUDENT_BREADCRUMBS, dynamicLabel: null, expected: [] },
  {
    path: '/dictation/e1/g1/result',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: 'TOEIC Test 1',
    expected: ['Luyện nghe điền từ', 'TOEIC Test 1', 'Kết quả'],
  },
  {
    path: '/dictation/history',
    routes: STUDENT_BREADCRUMBS,
    dynamicLabel: null,
    expected: ['Luyện nghe điền từ', 'Lịch sử'],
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

for (const c of CASES) {
  const actual = labelsOf(resolveBreadcrumbs(c.path, c.routes, c.dynamicLabel))
  want(
    JSON.stringify(actual) === JSON.stringify(c.expected),
    `${c.path} (dynamicLabel=${JSON.stringify(c.dynamicLabel)}) → ${JSON.stringify(c.expected)}`,
    JSON.stringify(actual),
  )
}

want(
  CASES.length === 31,
  'ĐỐI CHỨNG: đủ 31 ca (14 route GV + 17 route HS — phase 03 thêm ' +
    '/practice/:examId/{setup,do,result} + /dictation/:examId/{:groupId,:groupId/result}: ' +
    'setup/result mỗi route 1-2 biến thể nhãn động, do/:groupId chỉ 1 ca vì ' +
    '`crumbs: []` không có gì để biến thể)',
  String(CASES.length),
)

// ════════════════════════════════════════════════════════════════════════════════
// 2. Crumb CUỐI không bao giờ mang `to`
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 2. crumb cuối không mang `to` (trang hiện tại, không tự link) ══')

let anyRouteEmpty = false
for (const route of ALL_ROUTES) {
  // Trang làm bài (`crumbs: []`) không có crumb cuối để kiểm — bỏ qua CÓ CHỦ Ý, khác
  // "không khớp được" (nhánh dưới, vẫn tính là FAIL).
  if (route.crumbs.length === 0) continue

  // Path giả để khớp pattern — thay mọi `:param` bằng một segment cụ thể.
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

// ════════════════════════════════════════════════════════════════════════════════
// 3. Crumb ĐỘNG không bao giờ mang `to`
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 3. crumb động không bao giờ mang `to` ══')

let dynamicCrumbCount = 0
for (const route of ALL_ROUTES) {
  const probePath = route.pattern.replace(/:[a-zA-Z]+/g, 'x')
  const resolved = resolveBreadcrumbs(probePath, [route], 'Nhãn động')
  for (const [i, seg] of route.crumbs.entries()) {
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

// ════════════════════════════════════════════════════════════════════════════════
// 4. Path không khớp route nào → null
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 4. path lạ → null ══')

want(
  resolveBreadcrumbs('/khong-ton-tai', ALL_ROUTES, null) === null,
  'path không khớp route nào trong 2 bảng → null',
)
want(
  resolveBreadcrumbs('/teacher/exams/extra/segment/qua-dai', ALL_ROUTES, null) === null,
  'path THỪA segment so với mọi pattern (exact match) → null',
)
// ĐỐI CHỨNG: một path THẬT phải khớp — bằng không `resolveBreadcrumbs` luôn trả null
// (bug) và cả hai phép thử trên "PASS" vô nghĩa.
want(
  resolveBreadcrumbs('/teacher/exams', ALL_ROUTES, null) !== null,
  'ĐỐI CHỨNG: path thật (/teacher/exams) PHẢI khớp được, không phải null luôn luôn',
)

// Trang làm bài: `crumbs: []` (mảng RỖNG, route CÓ khớp) — khác path lạ (`null`, route
// KHÔNG khớp) — hai giá trị "falsy-ish" này không được lẫn vào nhau.
const doResolved = resolveBreadcrumbs('/practice/e1/do', STUDENT_BREADCRUMBS, null)
want(
  doResolved !== null && doResolved.length === 0,
  "'/practice/e1/do' → mảng RỖNG (trang làm bài ẩn breadcrumb), KHÔNG phải null",
  JSON.stringify(doResolved),
)

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('bảng route → breadcrumb khớp cấu hình thật'))
