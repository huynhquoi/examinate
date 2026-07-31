/**
 * Đường dây tới Edge Function `import-exam`.
 *
 * Dùng `supabase.functions.invoke` chứ không `fetch` thuần: nó tự gắn `Authorization`
 * từ session GV, và function này là function DUY NHẤT của dự án cần JWT. Gắn tay thì
 * một lần refresh token là gửi token cũ.
 *
 * KHÔNG dùng TanStack Query cho `upload`: nó là một chuỗi thao tác có tiến độ (61 file),
 * không phải một mutation. Trang này sống trong subtree `/teacher` nên vẫn dùng Query
 * cho những mutation thật (xem `use-import-exam.ts`).
 */
import { supabase } from '@/lib/supabase-client'
import { BUCKET } from './media-bucket'
import type { ImportReadResult, ParsedGroup, ParsedQuestion } from './import-types'

class ImportError extends Error {}

/** Bóc `{ error, message }` của Edge Function thành một Error đọc được. */
async function unwrap<T>(
  promise: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T> {
  const { data, error } = await promise
  if (error) {
    // `FunctionsHttpError` giữ response trong `context` — thông điệp thật nằm ở body,
    // không ở `error.message` (nó chỉ nói "non-2xx status code").
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null)
      if (body?.message) throw new ImportError(String(body.message))
    }
    throw new ImportError(error instanceof Error ? error.message : String(error))
  }
  return data as T
}

/**
 * Đọc file Excel. KHÔNG lưu file — server parse rồi bỏ.
 *
 * `mediaNames` để validator kiểm được "file được tham chiếu có trong số file bạn đã
 * chọn". Chưa chọn media thì truyền rỗng: validator bỏ riêng phép thử đó và vẫn báo mọi
 * lỗi khác, nên GV sửa được cấu trúc đề trước rồi mới đi tìm file.
 */
export function readWorkbook(file: File, mediaNames: string[]): Promise<ImportReadResult> {
  const form = new FormData()
  form.append('file', file)
  form.append('mediaNames', JSON.stringify(mediaNames))
  return unwrap<ImportReadResult>(
    supabase.functions.invoke('import-exam?action=read', { body: form }),
  )
}

export type UploadPlan = {
  examId: string
  uploads: { name: string; path: string; token: string }[]
}

/** Xin signed upload URL. `examId` do SERVER sinh — xem ghi chú trong Edge Function. */
export function requestUploadUrls(fileNames: string[]): Promise<UploadPlan> {
  return unwrap<UploadPlan>(
    supabase.functions.invoke('import-exam?action=upload', { body: { fileNames } }),
  )
}

/**
 * Upload media TRỰC TIẾP lên Storage bằng signed URL.
 *
 * Không đi qua Edge Function: 61 file / ~21 MB qua một function có giới hạn body là
 * đường sai. Signed upload URL nghĩa là browser nói thẳng với Storage, mà `authenticated`
 * vẫn KHÔNG có policy nào trên bucket — quyền nằm trong token, dùng một lần, một path.
 */
export async function uploadMedia(
  plan: UploadPlan,
  filesByName: Map<string, File>,
  onProgress: (done: number, total: number, name: string) => void,
): Promise<{ mediaPaths: Record<string, string>; errors: string[] }> {
  const mediaPaths: Record<string, string> = {}
  const errors: string[] = []

  for (const [i, up] of plan.uploads.entries()) {
    const file = filesByName.get(up.name)
    if (!file) {
      errors.push(`Thiếu file "${up.name}" trong danh sách đã chọn.`)
      continue
    }
    const { error } = await supabase.storage
      .from(BUCKET)
      .uploadToSignedUrl(up.path, up.token, file, { contentType: file.type || undefined })

    if (error) errors.push(`Upload "${up.name}" thất bại: ${error.message}`)
    else mediaPaths[up.name] = up.path

    onProgress(i + 1, plan.uploads.length, up.name)
  }

  return { mediaPaths, errors }
}

export type ImportInput = {
  examId: string
  title: string
  groups: ParsedGroup[]
  questions: ParsedQuestion[]
  mediaPaths: Record<string, string>
  durations: Record<string, number>
}

/** Ghi đề vào DB. Server validate LẠI trước khi ghi. */
export function importExam(input: ImportInput): Promise<ImportReadResult & { examId?: string }> {
  return unwrap<ImportReadResult & { examId?: string }>(
    supabase.functions.invoke('import-exam?action=import', { body: input }),
  )
}
