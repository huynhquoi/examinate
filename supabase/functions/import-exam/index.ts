import { handlePreflight, json } from '../_shared/http.ts'
import { mimeForFileName } from '../_shared/media-mime.ts'
import { presignPut } from '../_shared/media-storage.ts'
import { requireRole } from '../_shared/require-role.ts'
import { handleRead } from './read-workbook-action.ts'
import { handleImport } from './write-exam-action.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = new URL(req.url).searchParams.get('action') ?? 'read'
  if (action !== 'read' && action !== 'upload' && action !== 'import') {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${action}` }, 400)
  }

  const gate = await requireRole(req, ['admin'])
  if (!gate.ok) return gate.response
  const { admin, userId: teacherId } = gate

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
