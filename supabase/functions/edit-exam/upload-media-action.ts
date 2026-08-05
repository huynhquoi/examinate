/**
 * `action=upload-media` — cấp signed upload URL cho file thay thế.
 *
 * ─── KHÁC `import-exam?action=upload` Ở MỘT ĐIỂM QUYẾT ĐỊNH ────────────────
 *
 * Bên đó SINH `examId` mới (đề chưa tồn tại). Bên này KHÔNG — đề đã có, `examId`
 * đến từ client và vì thế PHẢI kiểm quyền sở hữu trước (làm ở `index.ts`).
 *
 * Chính vì hai ngữ nghĩa upload trái ngược nhau mà hai action này không gộp làm một:
 * một cờ `isNewExam` là thứ có thể truyền sai, và truyền sai ở đây nghĩa là GV upload
 * được file vào thư mục đề của người khác.
 *
 * ─── PATH MỚI, KHÔNG ĐÈ PATH CŨ ────────────────────────────────────────────
 *
 * `{examId}/{uuid}-{tên file}`. Đè lên path cũ thì:
 *   · upload đứt giữa chừng = mất luôn file đang dùng, đề hỏng ngay
 *   · CDN/browser có thể còn giữ bản cũ dù DB đã trỏ đúng
 *
 * File cũ được xoá bởi `save-group` SAU khi DB commit, theo danh sách RPC trả về.
 */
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
    // Tên file KHÔNG được chứa `/` — bằng không nó thoát ra khỏi thư mục của đề.
    if (name.includes('/') || name.includes('..') || name.trim() === '') {
      return json({ error: 'bad_request', message: `Tên file không hợp lệ: "${name}"` }, 400)
    }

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
