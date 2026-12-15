import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { MIME_BY_EXT } from '../../../supabase/functions/_shared/media-mime.ts'
import type { MediaStorage } from '../media-storage.ts'
import { ALLOWED_MEDIA_EXTS } from './media-extensions.ts'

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
  storage: MediaStorage,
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

      try {
        await storage.putObject(objectPath, body, contentType)
      } catch (e) {
        throw new Error(`Upload "${fileName}" thất bại: ${e instanceof Error ? e.message : String(e)}`)
      }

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
  storage: MediaStorage,
  paths: string[],
): Promise<CleanupResult> {
  if (paths.length === 0) return { removed: 0, failedPaths: [], message: null }

  const { failed } = await storage.deleteObjects(paths)
  const failedPaths = failed.map((f) => f.key)
  return {
    removed: new Set(paths).size - failedPaths.length,
    failedPaths,
    message: failed.length > 0 ? failed.map((f) => `${f.key}: ${f.reason}`).join('; ') : null,
  }
}
