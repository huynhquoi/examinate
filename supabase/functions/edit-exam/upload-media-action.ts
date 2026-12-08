import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { BUCKET } from '../_shared/signed-urls.ts'

export async function handleUploadMedia(
  req: Request,
  admin: SupabaseClient,
  examId: string,
): Promise<Response> {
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

  const uploads: { name: string; path: string; token: string }[] = []
  for (const name of fileNames) {
    if (name.includes('/') || name.includes('..') || name.trim() === '') {
      return json({ error: 'bad_request', message: `Tên file không hợp lệ: "${name}"` }, 400)
    }

    // UUID prefix avoids overwriting existing files and cache collisions.
    const path = `${examId}/${crypto.randomUUID()}-${name}`
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
    if (error || !data) {
      return json(
        {
          error: 'storage_error',
          message: `Không cấp được URL tải lên cho "${name}": ${error?.message}`,
        },
        500,
      )
    }
    uploads.push({ name, path, token: data.token })
  }

  return json({ uploads })
}
