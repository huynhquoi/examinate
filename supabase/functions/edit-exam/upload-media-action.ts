import { json } from '../_shared/http.ts'
import { mimeForFileName } from '../_shared/media-mime.ts'
import { presignPut } from '../_shared/media-storage.ts'

export async function handleUploadMedia(req: Request, examId: string): Promise<Response> {
  let fileNames: string[]
  try {
    const body = await req.json()
    fileNames = Array.isArray(body?.fileNames) ? body.fileNames.map(String) : []
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  if (fileNames.length === 0) {
    return json({ error: 'bad_request', message: 'Không có file nào để tải lên.' }, 400)
  }

  const uploads: { name: string; path: string; url: string; contentType: string }[] = []
  for (const name of fileNames) {
    if (name.includes('/') || name.includes('..') || name.trim() === '') {
      return json({ error: 'bad_request', message: `Tên file không hợp lệ: "${name}"` }, 400)
    }
    const contentType = mimeForFileName(name)
    if (!contentType) {
      return json({ error: 'bad_request', message: `Loại file không được hỗ trợ: "${name}"` }, 400)
    }

    // UUID prefix avoids overwriting existing files and cache collisions.
    const path = `${examId}/${crypto.randomUUID()}-${name}`
    try {
      uploads.push({ name, path, url: await presignPut(path, contentType), contentType })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      return json(
        { error: 'storage_error', message: `Không cấp được URL tải lên cho "${name}": ${message}` },
        500,
      )
    }
  }

  return json({ uploads })
}
