import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { MAX_XLSX_BYTES } from '../_shared/parse-exam-xlsx.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { handleRead } from './read-exam-action.ts'
import { handleSaveGroup } from './save-group-action.ts'
import { handleUploadMedia } from './upload-media-action.ts'
import { handleXlsxUpdate } from './xlsx-update-action.ts'

const ACTIONS = ['read', 'save-group', 'upload-media', 'xlsx-preview', 'xlsx-apply'] as const
const XLSX_FORM_SLACK_BYTES = 64 * 1024
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = (new URL(req.url).searchParams.get('action') ?? 'read') as Action
  if (!ACTIONS.includes(action)) {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${action}` }, 400)
  }

  const asTeacher = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    },
  )
  const { data: userData } = await asTeacher.auth.getUser()
  const teacherId = userData?.user?.id
  if (!teacherId) {
    return json({ error: 'unauthorized', message: 'Cần đăng nhập bằng tài khoản giáo viên.' }, 401)
  }

  const isXlsx = action === 'xlsx-preview' || action === 'xlsx-apply'
  // Reject before any body is buffered; slack covers multipart framing and the other form fields.
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (isXlsx && declared > MAX_XLSX_BYTES + XLSX_FORM_SLACK_BYTES) {
    return json(
      {
        error: 'too_large',
        message: `File vượt mức ${MAX_XLSX_BYTES / 1024 / 1024} MB. Đề 200 câu chỉ khoảng 100 KB — kiểm lại xem có nhúng ảnh vào Excel không.`,
      },
      413,
    )
  }

  let rawExamId: unknown
  try {
    // Xlsx actions are multipart; the rest are JSON.
    rawExamId = isXlsx
      ? (await req.clone().formData()).get('examId')
      : ((await req.clone().json()) as { examId?: unknown })?.examId
  } catch {
    return json(
      { error: 'bad_request', message: isXlsx ? 'Body phải là form-data.' : 'Body phải là JSON.' },
      400,
    )
  }
  const examId = String(rawExamId ?? '')
  if (!UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'Thiếu examId.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // Every action is gated on exam ownership (created_by = auth.uid()) before running.
  if (!(await ownsExam(admin, examId, teacherId))) {
    return json(
      { error: 'forbidden', message: 'Đề không tồn tại hoặc không thuộc tài khoản này.' },
      403,
    )
  }

  if (action === 'read') return handleRead(admin, examId)
  if (action === 'upload-media') return handleUploadMedia(req, examId)
  if (isXlsx) return handleXlsxUpdate(req, admin, teacherId, examId, action === 'xlsx-apply')
  return handleSaveGroup(req, admin, teacherId, examId)
})
