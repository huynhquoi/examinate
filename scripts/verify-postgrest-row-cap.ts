import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const FUNCTIONS_DIR = join(import.meta.dirname, '..', 'supabase', 'functions')

const PER_QUESTION_TABLES = ['questions', 'practice_answers']

const stripComments = (code: string): string =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function tsFilesIn(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...tsFilesIn(full))
    else if (entry.endsWith('.ts')) out.push(full)
  }
  return out
}

function chainsFrom(code: string, table: string): string[] {
  const chains: string[] = []
  const needle = `.from('${table}')`
  let from = 0
  for (;;) {
    const start = code.indexOf(needle, from)
    if (start === -1) return chains
    const semi = code.indexOf(';', start)
    const end = semi === -1 ? Math.min(start + 600, code.length) : semi
    chains.push(code.slice(start, end))
    from = start + needle.length
  }
}

const files = tsFilesIn(FUNCTIONS_DIR)
h.want(files.length > 0, 'quét được file .ts trong supabase/functions', `${files.length} file`)

let offenders = 0
for (const file of files) {
  const code = stripComments(readFileSync(file, 'utf8'))
  const rel = file.slice(file.indexOf('supabase/functions'))

  for (const table of PER_QUESTION_TABLES) {
    for (const chain of chainsFrom(code, table)) {
      const crossesExams = /\.in\(\s*['"]exam_id['"]/.test(chain)
      if (!crossesExams) continue
      const paginated = /\.range\(|\.limit\(/.test(chain)
      if (paginated) continue
      offenders++
      h.want(
        false,
        `${rel}: .from('${table}') + .in('exam_id') KHÔNG phân trang — sẽ bị PostgREST cắt ở 1000 hàng`,
        chain.replace(/\s+/g, ' ').slice(0, 120),
      )
    }
  }
}

h.want(offenders === 0, 'không Edge Function nào quét bảng cấp-câu-hỏi qua nhiều đề mà không phân trang')

const BAIT = `
  const x = admin.from('questions').select('exam_id, part').in('exam_id', examIds)
`
h.want(
  chainsFrom(BAIT, 'questions').some((c) => /\.in\(\s*['"]exam_id['"]/.test(c)),
  'ĐỐI CHỨNG: guard nhận diện được đúng hình dạng code đã gây sự cố',
)
h.want(
  !chainsFrom(
    `const y = admin.from('questions').select('part').eq('exam_id', id)`,
    'questions',
  ).some((c) => /\.in\(\s*['"]exam_id['"]/.test(c)),
  'ĐỐI CHỨNG: .eq(exam_id) một đề KHÔNG bị báo nhầm',
)

h.want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('không truy vấn nào chạm trần 1000 hàng của PostgREST'))
