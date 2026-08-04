/**
 * TanStack Query KHÔNG được vào bundle trang thi — CLAUDE.md §7, finding M15.
 *
 * ─── VÌ SAO CẦN MỘT BÀI TEST CHỨ KHÔNG PHẢI MỘT DÒNG NHẮC ───────────────────
 *
 * Rào chắn của §7 là CẤU TRÚC: `QueryClientProvider` nằm trong subtree `/teacher`
 * nên route thi không chạm được TanStack Query. Nhưng "không chạm được lúc chạy"
 * khác "không tải về". Học sinh thi tại nhà trên mạng yếu không có lý do gì tải
 * code trang giáo viên.
 *
 * Và phép đo này đã bắt được một lỗi thật: `manualChunks` trong `vite.config.ts`
 * — thêm vào CHÍNH VÌ mục đích này — lại làm chunk entry import TĨNH chunk
 * TanStack. Xem ghi chú dài trong `vite.config.ts`. Không có phép đo thì "đã có
 * manualChunks" nghe như đã xong.
 *
 * Hai lớp kiểm, độc lập nhau:
 *   1. NGUỒN  — đi đồ thị import TĨNH từ `src/main.tsx`; không được với tới file
 *               nào import TanStack. Bắt người thêm `useQuery` vào đường đi của
 *               học sinh, không cần build.
 *   2. BUNDLE — đọc `dist/.vite/manifest.json`, tính đóng bao TĨNH của chunk
 *               entry, grep marker thư viện trong từng chunk. Bắt lỗi do bundler.
 *
 * Chạy: npm run verify:student-bundle
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')
const DIST = join(ROOT, 'dist')

const h = makeHarness()
const want = h.want

const BANNED = '@tanstack/react-query'

// ════════════════════════════════════════════════════════════════════════════
// 1. NGUỒN
// ════════════════════════════════════════════════════════════════════════════

/**
 * Chỉ khớp import TĨNH. `lazy(() => import('...'))` là import ĐỘNG — đó chính là
 * đường ranh đang được bảo vệ, nên nó KHÔNG được đi qua: `(?!\s*\()`.
 *
 * `[^'"]*?from` cho phép xuống dòng (import nhiều dòng là chuyện thường), và an
 * toàn vì dấu nháy là vách chắn — nó không thể trượt sang câu import kế tiếp.
 */
const IMPORT_RE = /(?:^|\n)\s*(?:import|export)(?!\s*\()(?:[^'"]*?from)?\s*['"]([^'"]+)['"]/g

function resolveLocal(spec: string, fromFile: string): string | null {
  const base = spec.startsWith('@/')
    ? join(SRC, spec.slice(2))
    : spec.startsWith('.')
      ? join(dirname(fromFile), spec)
      : null // bare specifier → thư viện ngoài
  if (base === null) return null

  for (const c of [`${base}.ts`, `${base}.tsx`, base, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

/** Đóng bao import TĨNH: file nội bộ đã thăm + specifier ngoài → ai import nó. */
function walkStatic(entry: string) {
  const visited = new Set<string>()
  const external = new Map<string, string[]>()
  const queue = [entry]

  while (queue.length > 0) {
    const file = queue.pop()!
    if (visited.has(file)) continue
    visited.add(file)
    if (!/\.tsx?$/.test(file)) continue // css/asset: không có import cần theo

    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT_RE)) {
      const local = resolveLocal(m[1], file)
      if (local !== null) queue.push(local)
      else external.set(m[1], [...(external.get(m[1]) ?? []), file])
    }
  }
  return { visited, external }
}

const { visited, external } = walkStatic(join(SRC, 'main.tsx'))

want(
  !external.has(BANNED),
  `NGUỒN: không file nào trong đóng bao TĨNH của main.tsx import ${BANNED}`,
  (external.get(BANNED) ?? []).join(', '),
)
want(
  ![...visited].some((f) => f.includes('/routes/teacher/') || f.includes('/features/teacher/')),
  'NGUỒN: đóng bao TĨNH không chứa file GV nào (React.lazy đứng)',
  [...visited].filter((f) => f.includes('teacher')).join(', '),
)

// ĐỐI CHỨNG. Nếu `walkStatic` âm thầm không đọc được gì (đổi cú pháp import, sai
// đường dẫn) thì nó cũng "không thấy" TanStack — và hai phép thử trên PASS vì lý
// do sai. Ba mỏ neo dưới đây làm điều đó bất khả.
want(visited.size > 15, `ĐỐI CHỨNG: đọc được đồ thị (${visited.size} file)`, String(visited.size))
want(
  [...visited].some((f) => f.endsWith('routes/take-exam.tsx')),
  'ĐỐI CHỨNG: đồ thị có với tới trang thi',
)
want(external.has('react'), 'ĐỐI CHỨNG: đồ thị thấy được import ngoài (react)')

// Mỏ neo thứ tư, mạnh nhất: đi từ file GV thì PHẢI thấy TanStack. Không có câu này
// thì `BANNED` gõ sai làm mọi phép thử trên xanh vĩnh viễn.
want(
  walkStatic(join(SRC, 'routes/teacher/teacher-app.tsx')).external.has(BANNED),
  `ĐỐI CHỨNG: đi từ teacher-app thì TẤT NHIÊN thấy ${BANNED}`,
)

// ════════════════════════════════════════════════════════════════════════════
// 2. BUNDLE
// ════════════════════════════════════════════════════════════════════════════
type ManifestEntry = { file: string; isEntry?: boolean; imports?: string[] }

const manifestPath = join(DIST, '.vite', 'manifest.json')
if (!existsSync(manifestPath)) {
  console.error(`\n✗ Chưa có ${manifestPath} — npm script phải chạy \`npm run build\` trước.`)
  process.exit(1)
}
const manifest: Record<string, ManifestEntry> = JSON.parse(readFileSync(manifestPath, 'utf8'))

const entries = Object.values(manifest).filter((e) => e.isEntry)
want(entries.length === 1, 'build có đúng 1 entry', String(entries.length))

const closure = new Set<string>()
const chunks = [...entries]
while (chunks.length > 0) {
  const c = chunks.pop()!
  if (closure.has(c.file)) continue
  closure.add(c.file)
  for (const key of c.imports ?? []) if (manifest[key]) chunks.push(manifest[key])
}

// Tên biến bị mangle khi minify, chuỗi thông báo lỗi thì không.
const MARKERS = ['No QueryClient set', 'Missing queryFn']
const hasAllMarkers = (path: string) => {
  const code = readFileSync(path, 'utf8')
  return MARKERS.every((m) => code.includes(m))
}
const hasAnyMarker = (path: string) => {
  const code = readFileSync(path, 'utf8')
  return MARKERS.some((m) => code.includes(m))
}

const leaking = [...closure].filter((f) => f.endsWith('.js') && hasAnyMarker(join(DIST, f)))
want(
  leaking.length === 0,
  `BUNDLE: đóng bao TĨNH của entry (${closure.size} chunk) sạch marker TanStack`,
  leaking.join(', '),
)

// ĐỐI CHỨNG: marker phải THẬT SỰ tìm được thư viện ở đâu đó trong build — bằng
// không thì một marker gõ sai làm phép thử trên xanh mà chẳng kiểm gì.
const allChunks = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.js'))
const carriers = allChunks.filter((f) => hasAllMarkers(join(DIST, 'assets', f)))
want(
  carriers.length === 1,
  `ĐỐI CHỨNG: đúng 1 chunk CÓ marker (${carriers.join(', ') || 'KHÔNG CÓ — marker sai?'})`,
  `${carriers.length} / ${allChunks.length} chunk`,
)
/**
 * Code CẮT BĂNG cũng không được vào bundle trang thi.
 *
 * Phép thử NGUỒN ở trên bắt theo đường dẫn `/features/teacher/`, nhưng thuật toán mốc
 * nằm ở `src/lib/audio-cut/` — thư mục DÙNG CHUNG với CLI. Một phiên sau import nó từ
 * phía học sinh sẽ lọt qua phép thử đường dẫn. Marker chuỗi thì không lọt.
 *
 * Vì sao đáng chặn: cắt băng là việc của GV làm một lần trên máy mình. Học sinh thi tại
 * nhà trên mạng yếu không tải hộ phần đó.
 */
// Chuỗi từ `validateCueSheet` — hàm browser THẬT SỰ gọi. Marker đầu tiên tôi chọn
// (`parseTimecode`) chỉ CLI dùng nên đã bị tree-shake khỏi bundle, làm phép thử xanh
// mà không kiểm gì; đối chứng ngay dưới bắt được đúng chuyện đó.
const CUT_MARKER = 'khúc băng này sẽ mất'
const cutLeaking = [...closure].filter(
  (f) => f.endsWith('.js') && readFileSync(join(DIST, f), 'utf8').includes(CUT_MARKER),
)
want(cutLeaking.length === 0, 'BUNDLE: trang thi sạch code cắt băng audio', cutLeaking.join(', '))
want(
  allChunks.some((f) => readFileSync(join(DIST, 'assets', f), 'utf8').includes(CUT_MARKER)),
  'ĐỐI CHỨNG: marker cắt băng CÓ trong build (bằng không phép thử trên vô nghĩa)',
)

/**
 * LỐI TẮT DEV KHÔNG ĐƯỢC CÓ TRONG BẢN BUILD — dù chỉ là chuỗi.
 *
 * `dev-skip-listening` dời `listening_started_at`, tức mốc mà việc chấm điểm dựa vào.
 * Nút gọi nó chỉ render khi `import.meta.env.DEV`, và Vite thay hằng số đó thành `false`
 * lúc build nên cả component bị tree-shake. Nhưng "bị tree-shake" là điều phải KIỂM,
 * không phải điều để tin: đổi điều kiện render thành một biến runtime là nó ở lại ngay.
 *
 * Đây là lớp chốt thứ ba (lớp mỏng nhất). Hai lớp kia ở phía server — xem khối comment
 * đầu `supabase/functions/dev-skip-listening/index.ts`.
 */
const DEV_MARKER = 'DEV: bỏ qua phần Nghe'
const devLeaking = allChunks.filter((f) =>
  readFileSync(join(DIST, 'assets', f), 'utf8').includes(DEV_MARKER),
)
want(
  devLeaking.length === 0,
  'BUNDLE: KHÔNG chunk nào chứa nút lối tắt dev',
  devLeaking.join(', '),
)
// ĐỐI CHỨNG: marker phải khớp source thật, bằng không phép thử trên vô nghĩa.
want(
  readFileSync(join(SRC, 'features/exam/dev-skip-listening-button.tsx'), 'utf8').includes(
    DEV_MARKER,
  ),
  'ĐỐI CHỨNG: marker CÓ trong source (nếu FAIL: đã đổi nhãn nút)',
)

want(
  carriers.every((f) => !closure.has(`assets/${f}`)),
  'chunk chứa TanStack chỉ đến được qua import ĐỘNG',
  carriers.join(', '),
)

const entryFile = entries[0]?.file
if (entryFile) {
  const kb = (readFileSync(join(DIST, entryFile)).byteLength / 1024).toFixed(1)
  // Ghi lại để lần sau ai làm chunk trang thi phình lên thì thấy ngay trong log.
  console.log(`\n  chunk trang thi: ${entryFile} — ${kb} kB`)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('TanStack Query không vào bundle trang thi'))
