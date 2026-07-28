/**
 * Upload audio/ảnh lên bucket private `exam-media`.
 *
 * THỨ TỰ QUAN TRỌNG: chỉ gọi hàm này SAU khi validate xong. Upload trước rồi mới
 * phát hiện đề thiếu câu là để lại rác trong bucket.
 *
 * Nếu bước ghi DB sau đó thất bại, gọi `deleteUploaded` để dọn — dữ liệu mồ côi
 * trong storage không gây hại nhưng tích lại thì không ai biết file nào của đề nào.
 */
import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'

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

export class MediaUploadError extends Error {}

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

  for (const fileName of fileNames) {
    const ext = extname(fileName).toLowerCase()
    const contentType = MIME_BY_EXT[ext]
    if (!contentType) {
      throw new MediaUploadError(
        `Đuôi file không được phép: "${fileName}". Bucket chỉ nhận ${Object.keys(MIME_BY_EXT).join(', ')}.`,
      )
    }

    const objectPath = `${examId}/${fileName}`
    const body = readFileSync(join(mediaDir, fileName))

    const { error } = await supabase.storage.from(BUCKET).upload(objectPath, body, {
      contentType,
      upsert: true,
    })
    if (error) {
      throw new MediaUploadError(`Upload "${fileName}" thất bại: ${error.message}`)
    }

    pathByFileName.set(fileName, objectPath)
    uploadedPaths.push(objectPath)
  }

  return { pathByFileName, uploadedPaths }
}

/** Dọn file đã upload khi bước sau thất bại. */
export async function deleteUploaded(
  supabase: SupabaseClient,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return
  await supabase.storage.from(BUCKET).remove(paths)
}
