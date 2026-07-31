/**
 * `import-exam` — nhập đề từ Excel qua trang web. Ba action.
 *
 * ─── FUNCTION ĐẦU TIÊN YÊU CẦU JWT ──────────────────────────────────────────
 *
 * Sáu function kia là của HỌC SINH: `verify_jwt = false`, định danh là token UUID
 * trong body (§4 — học sinh không có tài khoản). Function này là của GIÁO VIÊN, và GV
 * CÓ tài khoản Auth. Nên nó giữ MẶC ĐỊNH `verify_jwt = true` (không có entry nào trong
 * `config.toml`), và `created_by` lấy từ JWT — KHÔNG lấy từ body.
 *
 * ─── VÌ SAO PARSE Ở SERVER, KHÔNG Ở BROWSER ────────────────────────────────
 *
 * `import_exam` chỉ cấp EXECUTE cho `service_role`, và `questions`/`question_groups`
 * deny-all với `authenticated` (NEVER #2). Browser không ghi đề được, nên đường nào
 * cũng phải qua đây.
 *
 * Và parse ở đây thì dùng ĐÚNG `parse-workbook.ts` + `validate-exam.ts` mà CLI dùng —
 * 26 case test đang bảo vệ chúng. Parse ở browser là bản thứ hai của cùng luật, và bản
 * trôi đi sẽ là bản không ai test.
 *
 * ─── FILE EXCEL KHÔNG ĐƯỢC LƯU Ở ĐÂU CẢ ────────────────────────────────────
 *
 * Bytes đi vào, parse, rồi biến mất cùng request. Không Storage, không /tmp. Chỉ file
 * MEDIA lên bucket, vì đề cần chúng lúc thi.
 *
 * File này chỉ định tuyến và xác định GV. Ba action nằm ở:
 *   - `read-workbook-action.ts` — đọc Excel
 *   - `action=upload` — ngay dưới đây (ngắn, và nó SINH `examId` mà bước ghi dựa vào)
 *   - `write-exam-action.ts` — ghi DB
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { BUCKET } from '../_shared/signed-urls.ts'
import { handleRead } from './read-workbook-action.ts'
import { handleImport } from './write-exam-action.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  // File mẫu KHÔNG đi qua đây: nó là file tĩnh `/exam-template.xlsx`, sinh lúc build
  // (`examTemplatePlugin` trong `vite.config.ts`). Tải về không cần auth.
  const action = new URL(req.url).searchParams.get('action') ?? 'read'
  if (action !== 'read' && action !== 'upload' && action !== 'import') {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${action}` }, 400)
  }

  // ── GV là ai ──────────────────────────────────────────────────────────────
  //
  // `verify_jwt = true` đã chặn request không có token, nhưng nó KHÔNG nói token thuộc
  // về ai. Phải tự đọc.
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

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── action=upload: cấp signed upload URL cho media ────────────────────────
  if (action === 'upload') {
    let fileNames: string[]
    try {
      const body = await req.json()
      fileNames = Array.isArray(body?.fileNames) ? body.fileNames.map(String) : []
    } catch {
      return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
    }
    if (fileNames.length === 0) {
      return json({ error: 'bad_request', message: 'Không có file nào để upload.' }, 400)
    }

    // `examId` sinh Ở ĐÂY, không nhận từ client: nó là tiền tố mà `action=import` dùng
    // để kiểm mọi path media. Client tự đặt thì phép kiểm đó thành vô nghĩa.
    const examId = crypto.randomUUID()
    const uploads: { name: string; path: string; token: string }[] = []
    for (const name of fileNames) {
      // Tên file KHÔNG được chứa `/` — bằng không nó thoát ra khỏi thư mục của đề.
      if (name.includes('/') || name.includes('..')) {
        return json({ error: 'bad_request', message: `Tên file không hợp lệ: "${name}"` }, 400)
      }
      const path = `${examId}/${name}`
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
      if (error || !data) {
        return json({ error: 'storage_error', message: `Không cấp được URL upload cho "${name}": ${error?.message}` }, 500)
      }
      uploads.push({ name, path, token: data.token })
    }
    return json({ examId, uploads })
  }

  if (action === 'read') return handleRead(req)

  return handleImport(req, admin, teacherId)
})
