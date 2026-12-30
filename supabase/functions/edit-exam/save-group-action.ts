import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { deleteObjects } from '../_shared/media-storage.ts'
import { validateDictationTemplate, validateGroupEdit, type EditQuestion } from './validate-group-edit.ts'

const ERRORS: Record<string, { status: number; message: string }> = {
  EDIT_NOT_OWNER: { status: 403, message: 'Đề không tồn tại hoặc không thuộc tài khoản này.' },
  EDIT_GROUP_NOT_FOUND: { status: 404, message: 'Nhóm câu không thuộc đề này. Tải lại trang.' },
  EDIT_QUESTION_SET_MISMATCH: {
    status: 400,
    message: 'Danh sách câu không khớp với nhóm. Tải lại trang rồi sửa lại.',
  },
  EDIT_WRITE_MISMATCH: { status: 500, message: 'Ghi không đủ số câu — đã huỷ toàn bộ thay đổi.' },
  EDIT_BAD_PAYLOAD: { status: 400, message: 'Dữ liệu gửi lên không hợp lệ.' },
}

type GroupPatch = {
  id?: string
  audio_url?: string | null
  audio_duration_seconds?: number | null
  image_url?: string | null
  passages?: unknown
  transcript?: string | null
  dictation_template?: string | null
  part?: number
}

export async function handleSaveGroup(
  req: Request,
  admin: SupabaseClient,
  teacherId: string,
  examId: string,
): Promise<Response> {
  let body: { group?: GroupPatch; questions?: EditQuestion[] }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const group = body.group ?? {}
  const questions = Array.isArray(body.questions) ? body.questions : []

  if (typeof group.id !== 'string' || group.id === '') {
    return json({ error: 'bad_request', message: 'Thiếu group.id.' }, 400)
  }
  if (questions.length === 0) {
    return json({ error: 'bad_request', message: 'Nhóm phải có ít nhất một câu.' }, 400)
  }

  for (const [field, path] of [
    ['audio_url', group.audio_url],
    ['image_url', group.image_url],
  ] as const) {
    if (path === null || path === undefined) continue
    // Media paths must stay inside this exam's folder.
    if (typeof path !== 'string' || !path.startsWith(`${examId}/`) || path.includes('..')) {
      return json(
        {
          error: 'bad_request',
          message: `Đường dẫn media không thuộc đề này: "${path}" (${field}).`,
        },
        400,
      )
    }
  }

  const issues = validateGroupEdit(questions)
  const templateIssues = validateDictationTemplate(group.dictation_template ?? null, group.part)
  const allIssues = [...issues, ...templateIssues]
  if (allIssues.length > 0) {
    return json({ error: 'invalid_group', message: allIssues.join('\n'), issues: allIssues }, 400)
  }

  const { data, error } = await admin.rpc('edit_exam_group', {
    payload: {
      teacher_id: teacherId,
      exam_id: examId,
      group: {
        id: group.id,
        audio_url: group.audio_url ?? null,
        audio_duration_seconds: group.audio_duration_seconds ?? null,
        image_url: group.image_url ?? null,
        passages: Array.isArray(group.passages) ? group.passages : [],
        transcript: group.transcript ?? null,
        dictation_template: group.dictation_template ?? null,
      },
      questions,
    },
  })

  if (error) {
    const token = (error.message ?? '').split(':')[0].trim()
    const known = ERRORS[token]
    if (known) return json({ error: token.toLowerCase(), message: known.message }, known.status)

    console.error(`edit_exam_group thất bại: ${error.message}`)
    return json({ error: 'db_error', message: `Ghi DB thất bại: ${error.message}` }, 500)
  }

  const result = (data ?? {}) as { ok?: boolean; orphaned_media?: string[] }

  // Best-effort cleanup after the DB write; a storage failure must not fail the save.
  await removeOrphans(admin, examId, result.orphaned_media ?? [])

  return json({ ok: result.ok === true })
}

// Groups may share one media file, so a path one group dropped can still be in use by another.
async function pathsStillUsed(admin: SupabaseClient, examId: string, paths: string[]): Promise<Set<string>> {
  const used = new Set<string>()
  for (const column of ['audio_url', 'image_url'] as const) {
    const { data, error } = await admin.from('question_groups').select(column).eq('exam_id', examId).in(column, paths)
    if (error) throw new Error(`kiểm tra ${column}: ${error.message}`)
    for (const row of data ?? []) used.add((row as Record<string, string>)[column])
  }
  return used
}

async function removeOrphans(admin: SupabaseClient, examId: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return
  let errors: string[]
  try {
    const used = await pathsStillUsed(admin, examId, paths)
    const unused = paths.filter((path) => !used.has(path))
    if (unused.length === 0) return
    errors = (await deleteObjects(unused)).errors
  } catch (e) {
    errors = [e instanceof Error ? e.message : String(e)]
  }
  if (errors.length > 0) {
    console.error(
      `Không xoá được media mồ côi (DB đã ghi xong, không ảnh hưởng đề): ${errors.join(', ')}`,
    )
  }
}
