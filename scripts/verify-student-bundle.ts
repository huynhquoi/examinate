import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')
const DIST = join(ROOT, 'dist')

const h = makeHarness()
const want = h.want

const BANNED = '@tanstack/react-query'

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)(?!\s*\()(?:[^'"]*?from)?\s*['"]([^'"]+)['"]/g

function resolveLocal(spec: string, fromFile: string): string | null {
  const base = spec.startsWith('@/')
    ? join(SRC, spec.slice(2))
    : spec.startsWith('.')
      ? join(dirname(fromFile), spec)
      : null
  if (base === null) return null

  for (const c of [`${base}.ts`, `${base}.tsx`, base, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

function walkStatic(entry: string) {
  const visited = new Set<string>()
  const external = new Map<string, string[]>()
  const queue = [entry]

  while (queue.length > 0) {
    const file = queue.pop()!
    if (visited.has(file)) continue
    visited.add(file)
    if (!/\.tsx?$/.test(file)) continue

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
  ![...external.keys()].some((spec) => spec.includes('ts-fsrs')),
  'NGUỒN: đóng bao TĨNH của main.tsx không import ts-fsrs (lịch ôn chỉ tính ở server)',
  [...external.keys()].filter((spec) => spec.includes('ts-fsrs')).join(', '),
)
want(
  ![...external.keys()].some((spec) => spec.includes('exceljs')),
  'NGUỒN: đóng bao TĨNH của main.tsx không import exceljs (file xlsx sổ từ dựng ở server)',
  [...external.keys()].filter((spec) => spec.includes('exceljs')).join(', '),
)
want(
  ![...external.keys()].some((spec) => spec.includes('perfect-freehand')),
  'NGUỒN: đóng bao TĨNH của main.tsx không import perfect-freehand (bộ công cụ GV nạp động)',
  [...external.keys()].filter((spec) => spec.includes('perfect-freehand')).join(', '),
)
want(
  ![...external.keys()].some((spec) => spec.startsWith('@tiptap')),
  'NGUỒN: đóng bao TĨNH của main.tsx không import @tiptap (sổ ghi chú GV nạp động)',
  [...external.keys()].filter((spec) => spec.startsWith('@tiptap')).join(', '),
)
want(
  ![...visited].some((f) => /\/routes\/(teacher|admin|staff)\/|\/features\/teacher\//.test(f)),
  'NGUỒN: đóng bao TĨNH không chứa file GV nào (React.lazy đứng)',
  [...visited].filter((f) => /teacher|admin|staff/.test(f)).join(', '),
)

want(visited.size > 15, `ĐỐI CHỨNG: đọc được đồ thị (${visited.size} file)`, String(visited.size))
want(
  [...visited].some((f) => f.endsWith('routes/practice-shell.tsx')),
  'ĐỐI CHỨNG: đồ thị có với tới khung trang học sinh (PracticeShell)',
)
want(external.has('react'), 'ĐỐI CHỨNG: đồ thị thấy được import ngoài (react)')

want(
  [...walkStatic(join(ROOT, 'supabase/functions/vocab/index.ts')).external.keys()].some((spec) => spec.includes('ts-fsrs')),
  'ĐỐI CHỨNG: đi từ function vocab thì TẤT NHIÊN thấy ts-fsrs',
)
want(
  [...walkStatic(join(ROOT, 'supabase/functions/vocab/index.ts')).external.keys()].some((spec) => spec.includes('exceljs')),
  'ĐỐI CHỨNG: đi từ function vocab thì TẤT NHIÊN thấy exceljs',
)
want(
  walkStatic(join(SRC, 'features/annotate/annotation-toolkit.tsx')).external.has('perfect-freehand'),
  'ĐỐI CHỨNG: đi từ annotation-toolkit thì TẤT NHIÊN thấy perfect-freehand',
)
want(
  walkStatic(join(SRC, 'features/annotate/notebook/teacher-notebook.tsx')).external.has('@tiptap/react'),
  'ĐỐI CHỨNG: đi từ teacher-notebook thì TẤT NHIÊN thấy @tiptap/react',
)
want(
  walkStatic(join(SRC, 'routes/staff/staff-app.tsx')).external.has(BANNED),
  `ĐỐI CHỨNG: đi từ staff-app thì TẤT NHIÊN thấy ${BANNED}`,
)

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

const allChunks = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.js'))
const carriers = allChunks.filter((f) => hasAllMarkers(join(DIST, 'assets', f)))
want(
  carriers.length === 1,
  `ĐỐI CHỨNG: đúng 1 chunk CÓ marker (${carriers.join(', ') || 'KHÔNG CÓ — marker sai?'})`,
  `${carriers.length} / ${allChunks.length} chunk`,
)
const CUT_MARKER = 'khúc băng này sẽ mất'
const cutLeaking = [...closure].filter(
  (f) => f.endsWith('.js') && readFileSync(join(DIST, f), 'utf8').includes(CUT_MARKER),
)
want(cutLeaking.length === 0, 'BUNDLE: trang học sinh sạch code cắt băng audio', cutLeaking.join(', '))
want(
  allChunks.some((f) => readFileSync(join(DIST, 'assets', f), 'utf8').includes(CUT_MARKER)),
  'ĐỐI CHỨNG: marker cắt băng CÓ trong build (bằng không phép thử trên vô nghĩa)',
)

const POPUP_MARKER = 'Lý do nghỉ sẽ được in trong báo cáo học tập'
const withPopup = allChunks.filter((f) => readFileSync(join(DIST, 'assets', f), 'utf8').includes(POPUP_MARKER))
want(withPopup.length > 0, 'ĐỐI CHỨNG: form điểm danh CÓ trong build')
want(withPopup.every((f) => !closure.has(`assets/${f}`)), 'BUNDLE: trang học sinh sạch code điểm danh', withPopup.join(', '))

want(
  carriers.every((f) => !closure.has(`assets/${f}`)),
  'chunk chứa TanStack chỉ đến được qua import ĐỘNG',
  carriers.join(', '),
)

const entryFile = entries[0]?.file
if (entryFile) {
  const kb = (readFileSync(join(DIST, entryFile)).byteLength / 1024).toFixed(1)
  console.log(`\n  chunk trang học sinh: ${entryFile} — ${kb} kB`)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('TanStack Query không vào bundle trang học sinh'))
