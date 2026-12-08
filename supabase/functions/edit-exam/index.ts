import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { handleRead } from './read-exam-action.ts'
import { handleSaveGroup } from './save-group-action.ts'
import { handleUploadMedia } from './upload-media-action.ts'

const ACTIONS = ['read', 'save-group', 'upload-media'] as const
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

  let raw: unknown
  try {
    raw = await req.clone().json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  const examId = String((raw as { examId?: unknown })?.examId ?? '')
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
  if (action === 'upload-media') return handleUploadMedia(req, admin, examId)
  return handleSaveGroup(req, admin, teacherId, examId)
})
