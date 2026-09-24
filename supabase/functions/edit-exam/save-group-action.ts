/**
 * `action=save-group` — cửa DUY NHẤT ghi nội dung đề đã nhập.
 *
 * ─── MỌI PATH MEDIA PHẢI NẰM DƯỚI `examId` CỦA ĐỀ NÀY ──────────────────────
 *
 * Không kiểm thì client sửa `image_url` trỏ sang thư mục đề của GV khác là xong —
 * signed URL lúc thi do server sinh theo đường dẫn trong DB, nên ảnh của người ta
 * sẽ hiện trong đề này. Cùng lỗ hổng mà `import-exam/write-exam-action.ts` đã bịt;
 * ở đây nó quay lại vì đây cũng là một đường ghi `*_url` vào DB.
 *
 * ─── VÀ VALIDATE LẠI, DÙ CLIENT ĐÃ VALIDATE ────────────────────────────────
 *
 * Client giữ draft trong state nên nó SỬA ĐƯỢC trước khi gửi. Cái đã validate
 * không phải cái đang ghi.
 *
 * ─── DỌN MEDIA MỒ CÔI SAU KHI COMMIT, KHÔNG TRƯỚC ──────────────────────────
 *
 * RPC trả `orphaned_media` — path CŨ nào vừa bị thay. Xoá SAU khi DB đã đúng thì
 * không có khoảnh khắc nào DB trỏ vào chỗ trống. Và xoá theo danh sách RPC trả về,
 * KHÔNG theo danh sách client gửi: client gửi path để xoá là cho phép xoá media
 * của đề khác.
 *
 * Xoá THẤT BẠI không làm hỏng request: DB đã đúng, file mồ côi vài trăm KB là vô hại.
 *
 * ─── `dictation_template` (phase 04) VALIDATE Ở ĐÂY, CHECK Ở DB LÀ LƯỚI THỨ HAI ─
 *
 * `validateDictationTemplate` bắt trước: ngoặc cân/không lồng/không ô rỗng, Part
 * 1-4, có ít nhất một ô nếu GV đã gõ gì đó — trả câu tiếng Việt rõ ràng. CHECK
 * `question_groups_dictation_listening_only` ở DB vẫn đứng sau lưng (client bug
 * hay validate ở đây bị bỏ sót thì DB vẫn chặn, chỉ là thông điệp kém thân thiện
 * hơn — xem `edit-exam-group.sql`).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { BUCKET } from '../_shared/signed-urls.ts'
import { validateDictationTemplate, validateGroupEdit, type EditQuestion } from './validate-group-edit.ts'

/**
 * TOKEN từ `raise exception` của RPC → HTTP + tiếng Việt.
 *
 * Message của RPC là ASCII thuần (PostgREST 14.15 nuốt sạch code/message/hint khi
 * có ký tự ngoài ASCII — HANDOFF §2). Bản dịch sống ở đây, tầng sinh câu chữ cho người.
 */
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
  /** Part của group — GIỮ NGUYÊN, không sửa được ở trang này (§5 cấu trúc khoá
   *  cứng). Client gửi kèm CHỈ để validate `dictation_template` ở đây, KHÔNG được
   *  RPC dùng để ghi gì (RPC không đọc trường này khỏi payload group). */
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

  // ── Path media phải thuộc đề này ──────────────────────────────────────────
  for (const [field, path] of [
    ['audio_url', group.audio_url],
    ['image_url', group.image_url],
  ] as const) {
    if (path === null || path === undefined) continue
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

  // ── Validate lại ở server ─────────────────────────────────────────────────
  const issues = validateGroupEdit(questions)
  const templateIssues = validateDictationTemplate(group.dictation_template ?? null, group.part)
  const allIssues = [...issues, ...templateIssues]
  if (allIssues.length > 0) {
    return json({ error: 'invalid_group', message: allIssues.join('\n'), issues: allIssues }, 400)
  }

  const { data, error } = await admin.rpc('edit_exam_group', {
    payload: {
      // Từ JWT, KHÔNG từ body — GV chỉ sửa được đề của chính mình.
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

  await removeOrphans(admin, result.orphaned_media ?? [])

  return json({ ok: result.ok === true })
}

/** Xoá file media không còn được tham chiếu. Thất bại thì chỉ ghi log. */
async function removeOrphans(admin: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const { error } = await admin.storage.from(BUCKET).remove(paths)
  if (error) {
    console.error(
      `Không xoá được media mồ côi (DB đã ghi xong, không ảnh hưởng đề): ` +
        `${paths.join(', ')} — ${error.message}`,
    )
  }
}
