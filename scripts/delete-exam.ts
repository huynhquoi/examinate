/**
 * Xoá một đề: media trong bucket + mọi hàng trong DB — finding M21.
 *
 *   npx tsx scripts/delete-exam.ts <exam_id> [--remote] [--yes]
 *   npx tsx scripts/delete-exam.ts --list [--remote]
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * `import-exam.ts` sinh `exam_id` mới mỗi lần chạy. Import lại một đề vừa sửa
 * KHÔNG ghi đè bản cũ — nó tạo bản thứ hai. Đề sai cũ + media của nó nằm lại mãi,
 * và trang GV thì hiện cả hai với cùng cái tên. Không có đường dọn nào ngoài mở
 * Studio bấm tay, mà bấm tay thì không ai dọn bucket.
 *
 * ─── ĐỀ CÓ LƯỢT THI THÌ KHÔNG XOÁ ĐƯỢC ──────────────────────────────────────
 *
 * `exam_attempts.exam_id` là `on delete restrict` (§4: "xoá đề mà mất điểm học
 * sinh là không chấp nhận được"). Script này KHÔNG lách ràng buộc đó — nó kiểm
 * trước để nói cho GV biết lý do bằng tiếng Việt, thay vì để Postgres trả 23503.
 *
 * Chạy bằng service_role → CHỈ chạy local trên máy GV.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { BUCKET, deleteUploaded } from './lib/exam-import/upload-media.ts'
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

async function listExams(client: SupabaseClient): Promise<void> {
  const { data, error } = await client
    .from('exams')
    .select('id, title, is_published, created_at')
    .order('created_at', { ascending: false })
  if (error) {
    console.error(`✗ Không đọc được danh sách đề: ${error.message}`)
    process.exit(1)
  }
  console.log(`\n${data?.length ?? 0} đề trên ${useRemote ? 'REMOTE' : 'LOCAL'}:\n`)
  for (const e of data ?? []) {
    const { count } = await client
      .from('exam_attempts').select('*', { count: 'exact', head: true }).eq('exam_id', e.id)
    console.log(`  ${e.id}  ${e.is_published ? '●' : '○'} ${e.title}  (${count ?? 0} lượt thi)`)
  }
  console.log('\n  ● đang mở · ○ đã rút\n')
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

// ── Đề tồn tại và có bao nhiêu thứ dính vào ─────────────────────────────────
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
  const { count } = await supabase
    .from(table).select('*', { count: 'exact', head: true }).eq('exam_id', examId)
  return count ?? 0
}
const [attempts, groups, questions, audio] = await Promise.all([
  countFor('exam_attempts'), countFor('question_groups'),
  countFor('questions'), countFor('exam_audio_parts'),
])

console.log(`\n→ ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl}`)
console.log(`  Đề: ${exam.title}`)
console.log(`  ${groups} group · ${questions} câu · ${audio} part audio · ${attempts} lượt thi`)

if (attempts > 0) {
  console.error(
    `\n✗ Đề này có ${attempts} lượt thi nên KHÔNG xoá được — điểm học sinh đi theo đề.\n` +
      '  Muốn ẩn đề: đặt is_published = false (token cũ thành vô dụng ngay).\n' +
      '  Thật sự cần xoá: xoá từng lượt thi trước, ở trang GV hoặc Studio.\n',
  )
  process.exit(1)
}

// ── Xác nhận ───────────────────────────────────────────────────────────────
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

// ── Media trước, DB sau ────────────────────────────────────────────────────
//
// Thứ tự có chủ đích: mất hàng `exams` thì không còn gì trỏ tới thư mục media, và
// file rác trong bucket private không có ai truy vết được. Ngược lại, xoá media
// xong mà DB lỗi thì đề còn đó và chạy `import:exam` lại là ghi đè được media.
console.log('\n→ Xoá media')
const { data: files } = await supabase.storage.from(BUCKET).list(examId)
const paths = (files ?? []).map((f) => `${examId}/${f.name}`)
if (paths.length === 0) {
  console.log('  (không có file nào)')
} else {
  const cleanup = await deleteUploaded(supabase, paths)
  console.log(`  ✓ xoá ${cleanup.removed}/${paths.length} file`)
  if (cleanup.failedPaths.length > 0) {
    console.error(`  ⚠ ${cleanup.failedPaths.length} file KHÔNG xoá được:`)
    for (const p of cleanup.failedPaths) console.error(`      ${p}`)
    console.error(`    Storage nói: ${cleanup.message ?? '(không có thông điệp)'}`)
    console.error('  DỪNG — chưa xoá DB, để còn truy vết được đống rác trên.\n')
    process.exit(1)
  }
}

// `question_groups`/`questions`/`exam_audio_parts` đi theo cascade của `exams`.
console.log('→ Xoá DB')
const { error: deleteError } = await supabase.from('exams').delete().eq('id', examId)
if (deleteError) {
  console.error(`\n✗ Xoá DB thất bại: ${deleteError.message}`)
  console.error('  Media đã xoá. Chạy lại `import:exam` để nạp lại đề này.\n')
  process.exit(1)
}
console.log(`  ✓ đã xoá đề, ${groups} group, ${questions} câu, ${audio} part audio\n`)
