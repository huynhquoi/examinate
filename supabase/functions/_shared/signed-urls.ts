import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const BUCKET = 'exam-media'
export const SIGNED_URL_TTL_SECONDS = 3 * 60 * 60

function toRelativePath(signedUrl: string): string {
  try {
    const u = new URL(signedUrl)
    return `${u.pathname}${u.search}`
  } catch {
    return signedUrl.startsWith('/') ? signedUrl : `/${signedUrl}`
  }
}

export async function signMediaPaths(
  supabase: SupabaseClient,
  bucketPaths: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(bucketPaths)]
  if (unique.length === 0) return new Map()

  // Sign all paths in one call; re-signing per render busts the browser cache.
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS)

  if (error) throw new Error(`Sinh signed URL thất bại: ${error.message}`)

  const missing: string[] = []
  const entries: [string, string][] = []
  for (const d of data ?? []) {
    const url = d.signedUrl as string | null | undefined
    // Missing files come back with a null URL; skip them instead of failing the whole exam.
    if (typeof url !== 'string' || url === '') {
      missing.push(d.path ?? '(không rõ path)')
      continue
    }
    entries.push([d.path ?? '', toRelativePath(url)])
  }
  if (missing.length > 0) {
    console.error(
      `signMediaPaths: ${missing.length}/${unique.length} file KHÔNG có trong bucket ` +
        `"${BUCKET}" — nhập lại media cho những file này: ${missing.join(', ')}`,
    )
  }

  return new Map<string, string>(entries)
}
