import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { mimeForFileName } from '../_shared/media-mime.ts'
import { presignPut } from '../_shared/media-storage.ts'
import { handleRead } from './read-workbook-action.ts'
import { handleImport } from './write-exam-action.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = new URL(req.url).searchParams.get('action') ?? 'read'
  if (action !== 'read' && action !== 'upload' && action !== 'import') {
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

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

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

    const examId = crypto.randomUUID()
    const uploads: { name: string; path: string; url: string; contentType: string }[] = []
    for (const name of fileNames) {
      if (name.includes('/') || name.includes('..')) {
        return json({ error: 'bad_request', message: `Tên file không hợp lệ: "${name}"` }, 400)
      }
      const contentType = mimeForFileName(name)
      if (!contentType) {
        return json({ error: 'bad_request', message: `Loại file không được hỗ trợ: "${name}"` }, 400)
      }
      const path = `${examId}/${name}`
      try {
        uploads.push({ name, path, url: await presignPut(path, contentType), contentType })
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        return json({ error: 'storage_error', message: `Không cấp được URL upload cho "${name}": ${message}` }, 500)
      }
    }
    return json({ examId, uploads })
  }

  if (action === 'read') return handleRead(req)

  return handleImport(req, admin, teacherId)
})
