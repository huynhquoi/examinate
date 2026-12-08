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

export { ALLOWED_MEDIA_EXTS } from './media-extensions.ts'

for (const ext of ALLOWED_MEDIA_EXTS) {
  if (!MIME_BY_EXT[ext]) throw new Error(`MIME_BY_EXT thiếu ${ext} (có trong ALLOWED_MEDIA_EXTS)`)
}

export class MediaUploadError extends Error {
  readonly uploadedPaths: string[]

  constructor(message: string, uploadedPaths: string[]) {
    super(message)
    this.name = 'MediaUploadError'
    this.uploadedPaths = uploadedPaths
  }
}

export type UploadResult = {
  pathByFileName: Map<string, string>
  uploadedPaths: string[]
}

export async function uploadMedia(
  supabase: SupabaseClient,
  examId: string,
  mediaDir: string,
  fileNames: string[],
): Promise<UploadResult> {
  const pathByFileName = new Map<string, string>()
  const uploadedPaths: string[] = []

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
  failedPaths: string[]
  message: string | null
}

export async function deleteUploaded(
  supabase: SupabaseClient,
  paths: string[],
): Promise<CleanupResult> {
  if (paths.length === 0) return { removed: 0, failedPaths: [], message: null }

  const { data, error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) return { removed: 0, failedPaths: paths, message: error.message }

  const removed = new Set((data ?? []).map((o: { name: string }) => o.name))
  const failedPaths = paths.filter((p) => !removed.has(p))
  return {
    removed: removed.size,
    failedPaths,
    message: failedPaths.length > 0 ? 'Storage không xoá hết' : null,
  }
}
