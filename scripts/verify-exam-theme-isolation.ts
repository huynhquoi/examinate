/**
 * Cưỡng chế cô lập token CSS của `/t/:token` — phase 01, redesign pastel toàn app.
 *
 * ─── VÌ SAO CẦN GUARD NÀY ────────────────────────────────────────────────────────
 *
 * `:root` mang bộ token pastel (xanh/hồng), nhưng `/t/:token` — màn thi thật, đang
 * chấm điểm học sinh — phải giữ NGUYÊN bộ token xám cũ. Cơ chế cô lập là một block CSS
 * `.theme-exam-neutral` bọc quanh route đó (xem `src/app.tsx`), khai lại toàn bộ custom
 * property của `:root` với giá trị y hệt commit trước phase 01 (mốc dưới đây).
 *
 * Cơ chế này SỐNG hay CHẾT hoàn toàn bằng văn bản CSS — không có type nào của
 * TypeScript bắt được việc quên khai một token, hay chép nhầm giá trị mới vào khối
 * exam. Guard này đọc thẳng `index.css`/`app.tsx` làm văn bản, năm phép kiểm độc lập.
 *
 * Mốc "bộ token cũ": git rev-parse HEAD == 715a348c1f55cac94814905de1f333e7f23871d6
 * (commit ngay trước khi phase 01 bắt đầu sửa `:root`).
 *
 * GIỚI HẠN PHẢI BIẾT: đây là guard đọc SOURCE, không render DOM thật. Nếu `@theme
 * inline` bị đổi thành `@theme` (biến runtime var thành hằng số build-time), guard này
 * VẪN XANH vì nó chỉ đọc chuỗi CSS — cô lập chết ÂM THẦM. Đó là lỗ đã biết, ghi ở
 * `index.css` cạnh khai báo `@theme inline` thay vì giả vờ không có (phase-01.md
 * §Risk Assessment).
 *
 * Chạy: npm run verify:exam-theme-isolation
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ROOT = join(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')

const CSS_PATH = join(SRC, 'index.css')
const APP_PATH = join(SRC, 'app.tsx')
const css = readFileSync(CSS_PATH, 'utf8')
const app = readFileSync(APP_PATH, 'utf8')

// ════════════════════════════════════════════════════════════════════════════════
// Tiện ích: cắt khối `selector { ... }` bằng đếm ngoặc — an toàn với comment/giá trị
// có dấu ngoặc lồng bên trong như `oklch(...)` hay `calc(...)`.
// ════════════════════════════════════════════════════════════════════════════════

/** Trả về THÂN (không kèm `{`/`}`) của khối CSS đầu tiên khớp `selector`, hoặc `null`. */
function cssBlockBody(text: string, selector: string): string | null {
  const openerIdx = text.indexOf(`${selector} {`)
  if (openerIdx === -1) return null
  const braceStart = text.indexOf('{', openerIdx)
  let depth = 0
  for (let i = braceStart; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}') {
      depth--
      if (depth === 0) return text.slice(braceStart + 1, i)
    }
  }
  return null // ngoặc không cân — coi là không tìm thấy, không phải "sạch"
}

/** Bóc `--tên: giá-trị;` ra map, bỏ comment `/* … *\/` trước khi bóc. */
function customProps(block: string): Map<string, string> {
  const noComments = block.replace(/\/\*[\s\S]*?\*\//g, '')
  const map = new Map<string, string>()
  for (const m of noComments.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    map.set(m[1], m[2].trim())
  }
  return map
}

// ════════════════════════════════════════════════════════════════════════════════
// 1. `.theme-exam-neutral` tồn tại trong index.css
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 1. block .theme-exam-neutral tồn tại ══')

const examBlock = cssBlockBody(css, '.theme-exam-neutral')
const rootBlock = cssBlockBody(css, ':root')

want(examBlock !== null, 'index.css có block `.theme-exam-neutral { ... }`')
// ĐỐI CHỨNG: block `:root` cũng đọc được — bằng không `cssBlockBody` hỏng và mọi PASS
// ở đây vô nghĩa (cả hai đều null thì phép thử #1 vẫn "PASS" vì so sánh !== null sai chỗ).
want(rootBlock !== null, 'ĐỐI CHỨNG: block `:root` cũng đọc được bằng cùng cơ chế cắt')
want(
  (examBlock ?? '').length > 50 && (rootBlock ?? '').length > 50,
  'ĐỐI CHỨNG: cả hai block có nội dung thật (> 50 ký tự), không phải khối rỗng',
  `exam=${examBlock?.length ?? 0} root=${rootBlock?.length ?? 0}`,
)

// ════════════════════════════════════════════════════════════════════════════════
// 2. Tập tên custom property: .theme-exam-neutral ⊇ :root
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 2. tập tên property: exam ⊇ root ══')

const examProps = examBlock !== null ? customProps(examBlock) : new Map<string, string>()
const rootProps = rootBlock !== null ? customProps(rootBlock) : new Map<string, string>()

const missingInExam = [...rootProps.keys()].filter((k) => !examProps.has(k))
want(
  missingInExam.length === 0,
  '.theme-exam-neutral khai đủ mọi tên property mà :root khai',
  missingInExam.join(', '),
)
// ĐỐI CHỨNG: hai map phải thật sự có nội dung — bằng không phép thử trên PASS vì
// so sánh hai tập rỗng, không phải vì đã kiểm đúng.
want(rootProps.size >= 15, `ĐỐI CHỨNG: :root đọc được ≥15 property (${rootProps.size})`, String(rootProps.size))
want(
  examProps.size >= 15,
  `ĐỐI CHỨNG: .theme-exam-neutral đọc được ≥15 property (${examProps.size})`,
  String(examProps.size),
)

// ════════════════════════════════════════════════════════════════════════════════
// 3. Giá trị của .theme-exam-neutral khớp snapshot hardcode (bộ token xám @ HEAD 715a348)
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 3. giá trị .theme-exam-neutral khớp snapshot mốc 715a348 ══')

/**
 * Snapshot NGUYÊN VĂN, chép từ `:root` trong `src/index.css` @ commit
 * 715a348c1f55cac94814905de1f333e7f23871d6 — mốc NGAY TRƯỚC khi phase 01 sửa `:root`
 * sang pastel. 19 property gốc + 11 placeholder trung tính cho token mới thêm sau đó
 * (xem comment trong index.css cạnh `.theme-exam-neutral`).
 *
 * ĐỔI Ở ĐÂY CHỈ KHI: (a) một phiên sau thêm token mới vào `:root` và mirror nó vào
 * `.theme-exam-neutral` với giá trị XÁM/trung tính tương ứng — cập nhật cả hai nơi
 * cùng lúc. KHÔNG BAO GIỜ đổi giá trị của 19 property gốc bên dưới.
 */
const EXPECTED_EXAM_NEUTRAL: ReadonlyArray<readonly [string, string]> = [
  ['radius', '0.625rem'],
  ['border-width-card', '1.5px'],
  ['background', 'oklch(1 0 0)'],
  ['foreground', 'oklch(0.145 0 0)'],
  ['card', 'oklch(1 0 0)'],
  ['card-foreground', 'oklch(0.145 0 0)'],
  ['popover', 'oklch(1 0 0)'],
  ['popover-foreground', 'oklch(0.145 0 0)'],
  ['primary', 'oklch(0.205 0 0)'],
  ['primary-foreground', 'oklch(0.985 0 0)'],
  ['secondary', 'oklch(0.97 0 0)'],
  ['secondary-foreground', 'oklch(0.205 0 0)'],
  ['muted', 'oklch(0.97 0 0)'],
  ['muted-foreground', 'oklch(0.556 0 0)'],
  ['accent', 'oklch(0.97 0 0)'],
  ['accent-foreground', 'oklch(0.205 0 0)'],
  ['destructive', 'oklch(0.577 0.245 27.325)'],
  ['border', 'oklch(0.922 0 0)'],
  ['input', 'oklch(0.922 0 0)'],
  ['ring', 'oklch(0.708 0 0)'],
  ['primary-soft', 'oklch(0.97 0 0)'],
  ['primary-soft-border', 'oklch(0.922 0 0)'],
  ['primary-soft-foreground', 'oklch(0.145 0 0)'],
  ['accent-pink', 'oklch(0.205 0 0)'],
  ['accent-pink-soft', 'oklch(0.97 0 0)'],
  ['accent-pink-soft-border', 'oklch(0.922 0 0)'],
  ['accent-pink-soft-foreground', 'oklch(0.145 0 0)'],
  ['success-soft', 'oklch(0.97 0 0)'],
  ['success-soft-border', 'oklch(0.922 0 0)'],
  ['success-soft-foreground', 'oklch(0.145 0 0)'],
]

for (const [name, expected] of EXPECTED_EXAM_NEUTRAL) {
  const actual = examProps.get(name)
  want(actual === expected, `--${name}: ${expected}`, `thực tế: ${actual ?? '(không có)'}`)
}
// ĐỐI CHỨNG: snapshot phải khớp ĐÚNG SỐ LƯỢNG property đọc được từ block thật — bằng
// không snapshot thiếu/thừa entry so với file thật mà vẫn "xanh" vì loop trên chỉ kiểm
// một chiều (snapshot → thực tế), không bắt được property THỪA trong file.
want(
  examProps.size === EXPECTED_EXAM_NEUTRAL.length,
  `ĐỐI CHỨNG: số property thực tế trong .theme-exam-neutral khớp số dòng snapshot (${EXPECTED_EXAM_NEUTRAL.length})`,
  `thực tế: ${examProps.size}`,
)

// ════════════════════════════════════════════════════════════════════════════════
// 4. app.tsx: `/t/:token` nằm trong phần tử mang class `theme-exam-neutral`
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 4. app.tsx bọc /t/:token trong theme-exam-neutral ══')

const routeIdx = app.indexOf("path=\"/t/:token\"")
want(routeIdx !== -1, 'app.tsx có khai báo `<Route path="/t/:token" .../>`')

if (routeIdx !== -1) {
  // Route JSX kéo dài vài dòng (`element={...}` nhiều dòng) — lấy một cửa sổ đủ rộng
  // quanh vị trí path= để tìm class trên phần tử bọc, không cần parser JSX đầy đủ.
  const window = app.slice(Math.max(0, routeIdx - 200), routeIdx + 400)
  want(
    /className="theme-exam-neutral"/.test(window),
    'phần tử bọc `<TakeExam />` mang className="theme-exam-neutral"',
    window.replace(/\s+/g, ' ').slice(0, 200),
  )
}
// ĐỐI CHỨNG: app.tsx phải đọc được nhiều route khác — bằng không file đọc rỗng/sai
// đường dẫn thì phép thử trên "FAIL đúng" mà không nói lên điều gì về thực tế.
const routeCount = [...app.matchAll(/<Route\s+path=/g)].length
want(routeCount >= 5, `ĐỐI CHỨNG: app.tsx có ≥5 khai báo <Route path=`, String(routeCount))

// ════════════════════════════════════════════════════════════════════════════════
// 5. 21 file trong đóng bao `/t/:token` KHÔNG chứa utility palette mới
// ════════════════════════════════════════════════════════════════════════════════
console.log('\n══ 5. 21 file đóng bao /t/:token sạch utility pastel mới ══')

/**
 * Đóng bao TĨNH của `routes/take-exam.tsx`, lọc còn `.tsx` — tính bằng cách đi theo
 * import nội bộ giống `verify-student-bundle.ts`. 21 file này là ĐÚNG bộ file có thể
 * chứa class Tailwind (file `.ts` thuần logic không dùng className nên không đưa vào
 * danh sách kiểm — chúng vẫn nằm trong đóng bao thật nhưng không có bề mặt để phạm).
 */
const EXAM_CLOSURE_TSX_FILES: readonly string[] = [
  'components/ui/button.tsx',
  'features/exam/components/answer-options.tsx',
  'features/exam/components/exam-header.tsx',
  'features/exam/components/listening-gate.tsx',
  'features/exam/components/listening-header.tsx',
  'features/exam/components/listening-intro.tsx',
  'features/exam/components/listening-start-screen.tsx',
  'features/exam/components/passage-panel.tsx',
  'features/exam/components/question-group.tsx',
  'features/exam/components/submit-confirm.tsx',
  'features/exam/dev-skip-listening-button.tsx',
  'features/exam/listening-exam.tsx',
  'features/exam/reading-exam.tsx',
  'features/result/components/answer-review.tsx',
  'features/result/components/part-breakdown.tsx',
  'features/result/components/review-group-card.tsx',
  'features/result/components/review-navigator.tsx',
  'features/result/components/review-question-card.tsx',
  'features/result/components/score-summary.tsx',
  'features/result/result-view.tsx',
  'routes/take-exam.tsx',
]

want(
  EXAM_CLOSURE_TSX_FILES.length === 21,
  'ĐỐI CHỨNG: danh sách hardcode có đúng 21 file (nếu FAIL: danh sách trong script đã lệch khỏi tài liệu)',
  String(EXAM_CLOSURE_TSX_FILES.length),
)

const FORBIDDEN_PALETTE =
  /\b(?:blue|sky|indigo|violet|pink|rose|fuchsia|cyan|teal)-\d{2,3}\b/
const FORBIDDEN_SOFT_TOKENS = /\b(?:primary-soft|accent-pink|success-soft)\b/

let anyFileEmpty = false
for (const rel of EXAM_CLOSURE_TSX_FILES) {
  const abs = join(SRC, rel)
  let content = ''
  try {
    content = readFileSync(abs, 'utf8')
  } catch {
    want(false, `${rel}: đọc được file`, 'KHÔNG TÌM THẤY FILE')
    continue
  }
  if (content.length === 0) anyFileEmpty = true

  want(
    !FORBIDDEN_PALETTE.test(content),
    `${rel}: không dùng utility palette pastel mới (blue-/sky-/.../teal-)`,
    FORBIDDEN_PALETTE.exec(content)?.[0] ?? '',
  )
  want(
    !FORBIDDEN_SOFT_TOKENS.test(content),
    `${rel}: không dùng primary-soft/accent-pink/success-soft`,
    FORBIDDEN_SOFT_TOKENS.exec(content)?.[0] ?? '',
  )
}
// ĐỐI CHỨNG: mọi file đọc được PHẢI có nội dung thật (> 0 byte). Thiếu câu này, một
// file rỗng (đọc lỗi im lặng, hay bug đường dẫn trả về '') sẽ khiến cả hai `want` phía
// trên PASS vì regex không khớp trên chuỗi rỗng — "sạch" giả, không phải "sạch" thật.
want(!anyFileEmpty, 'ĐỐI CHỨNG: không file nào trong 21 file đọc ra rỗng (0 byte)')

// ĐỐI CHỨNG mạnh hơn: hai regex cấm phải THỰC SỰ bắt được vi phạm khi có vi phạm thật,
// bằng không "21 file sạch" có thể xanh chỉ vì regex viết sai không bao giờ khớp gì cả.
want(
  FORBIDDEN_PALETTE.test('<div className="bg-blue-500 text-sky-600">'),
  'ĐỐI CHỨNG: regex palette bắt được vi phạm giả (bg-blue-500)',
)
want(
  FORBIDDEN_SOFT_TOKENS.test('<Badge className="bg-primary-soft border-primary-soft-border">'),
  'ĐỐI CHỨNG: regex soft-token bắt được vi phạm giả (bg-primary-soft)',
)
want(
  !FORBIDDEN_PALETTE.test('<div className="bg-primary text-muted-foreground">'),
  'ĐỐI CHỨNG: regex palette KHÔNG báo động sai trên class token hợp lệ',
)

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('/t/:token cô lập khỏi token pastel mới'))
