import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { deleteUploaded } from './lib/exam-import/upload-media.ts'
import { openMediaStorage } from './lib/media-storage.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { readRemoteServiceEnv } from './lib/remote-service-env.ts'

const args = process.argv.slice(2)
const useRemote = args.includes('--remote')
const skipPrompt = args.includes('--yes')
const wantList = args.includes('--list')
const examId = args.find((a) => /^[0-9a-f-]{36}$/i.test(a))

const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const supabase = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
// Opened before the confirm prompt so a missing MEDIA_S3_* fails before the user says yes.
const storage = openMediaStorage(useRemote ? 'remote' : 'local')

async function listExams(client: SupabaseClient): Promise<void> {
  const { data, error } = await client
    .from('exams')
    .select('id, title, is_disabled, created_at')
    .order('created_at', { ascending: false })
  if (error) {
    console.error(`✗ Không đọc được danh sách đề: ${error.message}`)
    process.exit(1)
  }
  console.log(`\n${data?.length ?? 0} đề trên ${useRemote ? 'REMOTE' : 'LOCAL'}:\n`)
  for (const e of data ?? []) {
    const { count } = await client
      .from('practice_attempts').select('*', { count: 'exact', head: true }).eq('exam_id', e.id)
    console.log(`  ${e.id}  ${e.is_disabled ? '○' : '●'} ${e.title}  (${count ?? 0} lượt luyện tập)`)
  }
  console.log('\n  ● đang hiện · ○ đã ẩn\n')
}

if (wantList) {
  await listExams(supabase)
  process.exit(0)
}

if (!examId) {
  console.error('Dùng: npx tsx scripts/delete-exam.ts <exam_id> [--remote] [--yes]')
  console.error('      npx tsx scripts/delete-exam.ts --list [--remote]')
  process.exit(1)
}

const { data: exam, error: examError } = await supabase
  .from('exams').select('id, title').eq('id', examId).maybeSingle()
if (examError) {
  console.error(`✗ Không đọc được đề: ${examError.message}`)
  process.exit(1)
}
if (!exam) {
  console.error(`✗ Không có đề nào với id ${examId}`)
  process.exit(1)
}

const countFor = async (table: string): Promise<number> => {
  const { count, error } = await supabase
    .from(table).select('*', { count: 'exact', head: true }).eq('exam_id', examId)
  if (error || count === null) {
    console.error(`✗ Không đếm được ${table}: ${error?.message ?? 'không có số đếm'}. Chưa xoá gì.`)
    process.exit(1)
  }
  return count
}
const [groups, questions, practiceAttempts, dictationAttempts, studySessions, studyChecks, assignments] =
  await Promise.all([
    countFor('question_groups'), countFor('questions'), countFor('practice_attempts'),
    countFor('dictation_attempts'), countFor('study_sessions'), countFor('study_checks'), countFor('assignments'),
  ])
// Study rows restrict the exam FK too; checking them here gives a clear message instead of an FK error.
const studyRows = studySessions + studyChecks

console.log(`\n→ ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl}`)
console.log(`  Đề: ${exam.title}`)
console.log(
  `  ${groups} group · ${questions} câu · ${practiceAttempts} lượt luyện tập · ` +
    `${dictationAttempts} lượt luyện nghe điền từ · ${studySessions} phiên chế độ Luyện tập · ${assignments} bài giao`,
)

if (practiceAttempts > 0 || dictationAttempts > 0 || studyRows > 0) {
  console.error(
    `\n✗ Đề này có ${practiceAttempts} lượt luyện tập, ${dictationAttempts} lượt luyện nghe ` +
      `điền từ và ${studySessions} phiên chế độ Luyện tập nên KHÔNG xoá được (FK restrict).\n` +
      '  Muốn ẩn đề: bật "Ẩn đề" (is_disabled) ở trang sửa đề.\n' +
      '  Thật sự cần xoá: xoá từng lượt trước, ở Studio.\n',
  )
  process.exit(1)
}

if (assignments > 0) {
  console.error(
    `\n✗ Đề này đang nằm trong ${assignments} bài giao nên KHÔNG xoá được (FK restrict).\n` +
      '  Xoá bài giao ở trang lớp trước, hoặc bật "Ẩn đề" ở trang sửa đề.\n',
  )
  process.exit(1)
}

if (!skipPrompt) {
  process.stdout.write(`\nXoá hẳn đề này? Gõ "xoa" để xác nhận: `)
  const answer = await new Promise<string>((resolve) => {
    process.stdin.once('data', (d) => resolve(d.toString().trim()))
  })
  if (answer !== 'xoa') {
    console.log('  Bỏ qua, không xoá gì.\n')
    process.exit(0)
  }
}

console.log('\n→ Liệt kê media')
let paths: string[]
try {
  paths = await storage.listKeys(`${examId}/`)
} catch (e) {
  console.error(`\n✗ ${e instanceof Error ? e.message : String(e)}`)
  console.error('  DỪNG — chưa xoá gì, cả media lẫn DB.\n')
  process.exit(1)
}
console.log(`  ${paths.length} file`)

// DB first: a foreign key can still refuse the delete, and media must survive that.
console.log('→ Xoá DB')
const { error: deleteError } = await supabase.from('exams').delete().eq('id', examId)
if (deleteError) {
  console.error(`\n✗ Xoá DB thất bại: ${deleteError.message}`)
  console.error('  Chưa xoá gì, media còn nguyên.\n')
  process.exit(1)
}
console.log(`  ✓ đã xoá đề, ${groups} group, ${questions} câu`)

console.log('→ Xoá media')
if (paths.length === 0) {
  console.log('  (không có file nào)\n')
} else {
  const cleanup = await deleteUploaded(storage, paths)
  console.log(`  ✓ xoá ${cleanup.removed}/${paths.length} file\n`)
  if (cleanup.failedPaths.length > 0) {
    console.error(`  ⚠ Đề đã xoá nhưng còn sót ${cleanup.failedPaths.length} file media, xoá tay trong bucket:`)
    for (const p of cleanup.failedPaths) console.error(`      ${p}`)
    console.error(`    Storage nói: ${cleanup.message ?? '(không có thông điệp)'}\n`)
    process.exit(1)
  }
}
