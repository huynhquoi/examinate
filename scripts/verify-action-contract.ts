import { readFileSync } from 'node:fs'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

type Pair = { fn: string; client: string }

const PAIRS: Pair[] = [
  { fn: 'practice-exam', client: 'src/features/practice/practice-exam-api.ts' },
  { fn: 'practice-study', client: 'src/features/practice/practice-study-api.ts' },
  { fn: 'practice-history', client: 'src/features/practice/practice-history-api.ts' },
  { fn: 'dictation-history', client: 'src/features/dictation/dictation-history-api.ts' },
  { fn: 'dictation-segments', client: 'src/features/dictation/dictation-exam-progress-api.ts' },
  { fn: 'vocab', client: 'src/features/vocab/vocab-api.ts' },
]

const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function checkPair(serverSrc: string, clientSrc: string): string[] {
  const server = stripComments(serverSrc)
  const client = stripComments(clientSrc)
  const problems: string[] = []
  if (!/body\.action/.test(server)) problems.push('server không đọc body.action')
  if (/\?action=/.test(client)) problems.push('client gửi action trên query string')
  if (!/JSON\.stringify\(\{[^}]*\baction\b/.test(client)) problems.push('client không đưa action vào body')
  return problems
}

console.log('\n══ function học sinh: server đọc body.action ↔ client gửi action trong body ══')
for (const { fn, client } of PAIRS) {
  const problems = checkPair(
    readFileSync(`supabase/functions/${fn}/index.ts`, 'utf8'),
    readFileSync(client, 'utf8'),
  )
  want(problems.length === 0, `${fn} ↔ ${client}`, problems.join('; '))
}

console.log('\n══ ĐỐI CHỨNG: guard bắt được đúng lỗi đã lọt lên prod ══')
{
  const server = 'const action = body.action as Action'
  const broken = "fetch(`${BASE}/practice-exam?action=${action}`, { body: JSON.stringify({ identityToken, examId }) })"
  want(checkPair(server, broken).length === 2, 'client để action trên query string → 2 lỗi', checkPair(server, broken).join('; '))
  const fixed = 'fetch(`${BASE}/practice-exam`, { body: JSON.stringify({ identityToken, action, examId }) })'
  want(checkPair(server, fixed).length === 0, 'client để action trong body → sạch')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('hợp đồng action client ↔ Edge Function khớp'))
