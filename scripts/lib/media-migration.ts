import { extname } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MIME_BY_EXT } from '../../supabase/functions/_shared/media-mime.ts'
import type { MediaStorage } from './media-storage.ts'

export const SOURCE_BUCKET = 'exam-media'
// Both loops stop on an EMPTY page: a server-side cap below PAGE must not end paging early.
const PAGE = 1000

export type SourceObject = { size: number; mimetype: string | null }

export async function listDbMediaKeys(admin: SupabaseClient): Promise<string[]> {
  const keys = new Set<string>()
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from('question_groups')
      .select('id, audio_url, image_url')
      .or('audio_url.not.is.null,image_url.not.is.null')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(`Không đọc được question_groups: ${error.message}`)
    if (data.length === 0) break
    for (const row of data) {
      if (row.audio_url) keys.add(row.audio_url)
      if (row.image_url) keys.add(row.image_url)
    }
  }
  return [...keys].sort()
}

const dirOf = (key: string) => key.slice(0, Math.max(key.lastIndexOf('/'), 0))

// Lists only the directories the DB points at (full dirname, so nested keys are found too).
export async function listSourceObjects(
  admin: SupabaseClient,
  keys: string[],
): Promise<Map<string, SourceObject>> {
  const dirs = [...new Set(keys.map(dirOf))]
  const found = new Map<string, SourceObject>()
  for (const dir of dirs) {
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await admin.storage
        .from(SOURCE_BUCKET)
        .list(dir, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
      if (error) throw new Error(`Không liệt kê được "${dir}/" trên Supabase Storage: ${error.message}`)
      if (data.length === 0) break
      for (const o of data) {
        if (o.id === null) continue
        found.set(dir ? `${dir}/${o.name}` : o.name, {
          size: Number(o.metadata?.size ?? 0),
          mimetype: (o.metadata?.mimetype as string | undefined) ?? null,
        })
      }
    }
  }
  return found
}

// Keys the listing called missing but that do exist mean the listing is wrong; the caller must stop.
export async function findListingMisses(admin: SupabaseClient, missingKeys: string[]): Promise<string[]> {
  const misses: string[] = []
  for (const key of missingKeys) {
    // info(), not exists(): exists() reports a missing object as a bare 400, indistinguishable from real errors.
    const { data, error } = await admin.storage.from(SOURCE_BUCKET).info(key)
    if (data) misses.push(key)
    else if ((error as { statusCode?: string } | null)?.statusCode !== '404') {
      throw new Error(`Không kiểm được "${key}": ${error?.message ?? 'không rõ lỗi'}`)
    }
  }
  return misses
}

export async function copyObject(
  admin: SupabaseClient,
  dest: MediaStorage,
  key: string,
  source: SourceObject,
): Promise<void> {
  const { data, error } = await admin.storage.from(SOURCE_BUCKET).download(key)
  if (error || !data) throw new Error(`tải "${key}" từ Supabase thất bại: ${error?.message ?? 'không có dữ liệu'}`)
  const bytes = new Uint8Array(await data.arrayBuffer())
  if (bytes.length !== source.size) throw new Error(`"${key}" tải về ${bytes.length} byte, list báo ${source.size}`)
  const contentType = MIME_BY_EXT[extname(key).toLowerCase()] ?? source.mimetype ?? 'application/octet-stream'
  await dest.putObject(key, bytes, contentType)
}

export const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
