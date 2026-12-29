import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { buildImportPayload } from '../../../scripts/lib/exam-import/build-import-payload.ts'
import type { ParsedWorkbook } from '../../../scripts/lib/exam-import/exam-import-types.ts'
import { json } from '../_shared/http.ts'
import { validateAndSummarise } from './summarise.ts'

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err))

export async function handleImport(
  req: Request,
  admin: SupabaseClient,
  teacherId: string,
): Promise<Response> {
  let body: {
    examId?: string
    title?: string
    groups?: ParsedWorkbook['groups']
    questions?: ParsedWorkbook['questions']
    mediaPaths?: Record<string, string>
    durations?: Record<string, number>
    isDisabled?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const examId = String(body.examId ?? '')
  const title = String(body.title ?? '').trim()
  const wb: ParsedWorkbook = {
    groups: Array.isArray(body.groups) ? body.groups : [],
    questions: Array.isArray(body.questions) ? body.questions : [],
  }
  const mediaPaths = body.mediaPaths ?? {}
  const durations = body.durations ?? {}

  if (!/^[0-9a-f-]{36}$/i.test(examId)) {
    return json({ error: 'bad_request', message: 'Thiếu examId (lấy từ bước upload).' }, 400)
  }
  if (title === '') {
    return json({ error: 'bad_request', message: 'Thiếu tên đề.' }, 400)
  }
  const isDisabled = body.isDisabled ?? false
  if (typeof isDisabled !== 'boolean') {
    return json({ error: 'bad_request', message: 'isDisabled phải là true hoặc false.' }, 400)
  }

  for (const [name, path] of Object.entries(mediaPaths)) {
    // Reject media paths outside the exam's own folder.
    if (path !== `${examId}/${name}`) {
      return json(
        {
          error: 'bad_request',
          message: `Đường dẫn media không thuộc đề này: "${path}". Chỉ nhận "${examId}/<tên file>".`,
        },
        400,
      )
    }
  }

  const checked = validateAndSummarise(wb, new Set(Object.keys(mediaPaths)))
  if (!checked.ok) return json(checked)

  let payload
  try {
    payload = {
      ...buildImportPayload(wb, {
        title,
        pathByFileName: new Map(Object.entries(mediaPaths)),
        audioDurationSeconds: (fileName) => {
          const seconds = durations[fileName]
          // Durations come from the browser; sanity-check them since they drive audio timeline.
          if (!Number.isInteger(seconds) || seconds <= 0 || seconds > 3600) {
            throw new Error(
              `Độ dài audio không hợp lệ cho "${fileName}": ${seconds}. ` +
                'Trình duyệt phải đọc được metadata của file.',
            )
          }
          return seconds
        },
      }),
      exam_id: examId,
      created_by: teacherId,
      is_disabled: isDisabled,
    }
  } catch (err) {
    return json({ error: 'bad_payload', message: msg(err) }, 400)
  }

  const { data, error } = await admin.rpc('import_exam', { payload })
  if (error) {
    console.error(`import_exam thất bại: ${error.message}`)
    return json({ error: 'db_error', message: `Ghi DB thất bại: ${error.message}` }, 500)
  }

  // Read back, never echo: an older import_exam would drop the flag and leave the exam visible.
  const { data: saved, error: readError } = await admin.from('exams').select('is_disabled').eq('id', data).maybeSingle()
  if (readError) console.error(`đọc lại cờ ẩn thất bại: ${readError.code ?? '?'}`)

  return json({ ok: true, examId: data, isDisabled: saved?.is_disabled ?? null, summary: checked.summary })
}
