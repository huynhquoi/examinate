/**
 * Upload audio/ảnh lên bucket private `exam-media`.
 *
 * THỨ TỰ QUAN TRỌNG: chỉ gọi hàm này SAU khi validate xong. Upload trước rồi mới
 * phát hiện đề thiếu câu là để lại rác trong bucket.
 *
 * ─── VÌ SAO LỖI PHẢI MANG THEO `uploadedPaths` ──────────────────────────────
 *
 * Upload tuần tự và dừng ở file lỗi đầu tiên. Nếu chỉ `throw` một Error trơn thì
 * danh sách file ĐÃ lên nằm trong biến local của hàm này và chết cùng stack —
 * caller không có gì để dọn. Đề thật ~54 file, hỏng ở file thứ 40 là 39 file rác
 * vĩnh viễn trong bucket, và lúc đó chưa có hàng `exams` nào để truy vết chúng về
 * đâu. Nên `MediaUploadError` mang theo đúng danh sách đó.
 */
import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ALLOWED_MEDIA_EXTS } from './media-extensions.ts'

export const BUCKET = 'exam-media'

const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

// Allow-list sống ở `media-extensions.ts` (file lá) để Edge Function import được —
// xem ghi chú trong file đó. Re-export để caller cũ không phải đổi.
export { ALLOWED_MEDIA_EXTS } from './media-extensions.ts'

// Danh sách MIME phải phủ ĐÚNG allow-list. Lệch nhau thì một đuôi được validator cho
// qua rồi chết ở `upload` vì không có content type — đúng lỗi H4 đã sửa.
for (const ext of ALLOWED_MEDIA_EXTS) {
  if (!MIME_BY_EXT[ext]) throw new Error(`MIME_BY_EXT thiếu ${ext} (có trong ALLOWED_MEDIA_EXTS)`)
}

export class MediaUploadError extends Error {
  /** File đã lên bucket TRƯỚC khi lỗi — caller phải dọn. */
  readonly uploadedPaths: string[]

  // Không dùng parameter property: `erasableSyntaxOnly` trong tsconfig cấm cú pháp
  // đó (nó không xoá được bằng phép cắt type đơn thuần).
  constructor(message: string, uploadedPaths: string[]) {
    super(message)
    this.name = 'MediaUploadError'
    this.uploadedPaths = uploadedPaths
  }
}

export type UploadResult = {
  /** tên file trong Excel → đường dẫn trong bucket */
  pathByFileName: Map<string, string>
  uploadedPaths: string[]
}

/**
 * `examId` do caller sinh trước (không phải DB sinh) để đường dẫn storage và
 * hàng `exams` dùng cùng một id — nếu chờ DB trả id thì không biết upload vào đâu.
 */
export async function uploadMedia(
  supabase: SupabaseClient,
  examId: string,
  mediaDir: string,
  fileNames: string[],
): Promise<UploadResult> {
  const pathByFileName = new Map<string, string>()
  const uploadedPaths: string[] = []

  // try quanh CẢ vòng lặp, không chỉ quanh lời gọi upload: `readFileSync` cũng ném
  // (file bị xoá giữa validate và upload, quyền đọc, đĩa lỗi) và ném Error TRƠN —
  // không bọc thì đúng loại lỗi đó lại làm mất danh sách cần dọn.
  try {
    for (const fileName of fileNames) {
      const ext = extname(fileName).toLowerCase()
      const contentType = MIME_BY_EXT[ext]
      if (!contentType) {
        throw new Error(
          `Đuôi file không được phép: "${fileName}". Bucket chỉ nhận ${ALLOWED_MEDIA_EXTS.join(', ')}.`,
        )
      }

      const objectPath = `${examId}/${fileName}`
      const body = readFileSync(join(mediaDir, fileName))

      const { error } = await supabase.storage.from(BUCKET).upload(objectPath, body, {
        contentType,
        upsert: true,
      })
      if (error) throw new Error(`Upload "${fileName}" thất bại: ${error.message}`)

      pathByFileName.set(fileName, objectPath)
      uploadedPaths.push(objectPath)
    }
  } catch (err) {
    throw new MediaUploadError(err instanceof Error ? err.message : String(err), uploadedPaths)
  }

  return { pathByFileName, uploadedPaths }
}

export type CleanupResult = {
  removed: number
  /** File KHÔNG xoá được — rác thật, phải in ra cho GV biết. */
  failedPaths: string[]
  /** Thông điệp lỗi của Storage API, nếu có. */
  message: string | null
}

/**
 * Dọn file đã upload khi bước sau thất bại.
 *
 * TRẢ VỀ KẾT QUẢ, không nuốt lỗi: bản trước bỏ `error` rồi CLI in "✓ đã dọn" vô
 * điều kiện. Nửa DB của lời hứa all-or-nothing là thật (`import-exam-atomicity.sql`
 * chứng minh); nửa Storage thì báo sai — và báo sai theo đúng hướng nguy hiểm nhất,
 * vì GV tin là đã sạch.
 */
export async function deleteUploaded(
  supabase: SupabaseClient,
  paths: string[],
): Promise<CleanupResult> {
  if (paths.length === 0) return { removed: 0, failedPaths: [], message: null }

  const { data, error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) return { removed: 0, failedPaths: paths, message: error.message }

  // `remove()` chỉ trả về những object nó THỰC SỰ xoá. Path không có trong đó là
  // path chưa được dọn — im lặng bỏ qua là quay lại đúng cái bug đang sửa.
  const removed = new Set((data ?? []).map((o: { name: string }) => o.name))
  const failedPaths = paths.filter((p) => !removed.has(p))
  return {
    removed: removed.size,
    failedPaths,
    message: failedPaths.length > 0 ? 'Storage không xoá hết' : null,
  }
}
