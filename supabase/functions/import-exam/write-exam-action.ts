/**
 * `action=import` — cửa DUY NHẤT vào DB. Mọi phép kiểm cuối nằm ở đây.
 *
 * ─── MỌI PATH MEDIA PHẢI NẰM DƯỚI `examId` CỦA CHÍNH LẦN NHẬP NÀY ──────────
 *
 * Không kiểm thì client sửa `mediaPaths` trỏ sang thư mục của đề GV KHÁC là xong — signed
 * URL lúc thi do server sinh theo đường dẫn trong DB, nên audio của người ta sẽ phát
 * trong đề này.
 *
 * ─── VÀ VALIDATE LẠI, DÙ BƯỚC `read` ĐÃ VALIDATE ───────────────────────────
 *
 * Client giữ rows trong state giữa hai bước, nên nó SỬA ĐƯỢC trước khi gửi. Cái đã
 * validate không phải cái đang ghi.
 */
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

  // Mọi path media phải nằm dưới `examId` — xem khối comment đầu file.
  for (const [name, path] of Object.entries(mediaPaths)) {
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

  // Validate LẠI ở server. Client đã validate ở bước `read`, nhưng nó có thể sửa rows
  // trước khi gửi — và đây là cửa duy nhất vào DB.
  const checked = validateAndSummarise(wb, new Set(Object.keys(mediaPaths)))
  if (!checked.ok) return json(checked)

  let payload
  try {
    payload = {
      ...buildImportPayload(wb, {
        title,
        pathByFileName: new Map(Object.entries(mediaPaths)),
        // Độ dài do BROWSER đo trên chính file đó (`measureAudioSeconds`). CLI dùng
        // ffprobe. Cùng phép đo, khác công cụ — và cả hai làm tròn LÊN.
        audioDurationSeconds: (fileName) => {
          const seconds = durations[fileName]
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
      // Từ JWT, KHÔNG từ body: GV chỉ nhập được đề cho chính mình.
      created_by: teacherId,
    }
  } catch (err) {
    return json({ error: 'bad_payload', message: msg(err) }, 400)
  }

  const { data, error } = await admin.rpc('import_exam', { payload })
  if (error) {
    console.error(`import_exam thất bại: ${error.message}`)
    return json({ error: 'db_error', message: `Ghi DB thất bại: ${error.message}` }, 500)
  }

  return json({ ok: true, examId: data, summary: checked.summary })
}
