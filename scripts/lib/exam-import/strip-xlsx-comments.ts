type ZipLike = {
  loadAsync: (data: ArrayBuffer | Uint8Array) => Promise<ZipInstance>
}
type ZipInstance = {
  files: Record<string, { dir: boolean }>
  file: (path: string) => { async: (kind: 'string') => Promise<string> } | null
  remove: (path: string) => void
  generateAsync: (opts: { type: 'uint8array' }) => Promise<Uint8Array>
}

const isCommentPart = (path: string): boolean => {
  const p = path.toLowerCase()
  return p.includes('comment') || p.endsWith('.vml')
}

export async function stripXlsxComments(
  JSZip: new () => unknown,
  bytes: ArrayBuffer | Uint8Array,
): Promise<ArrayBuffer | Uint8Array> {
  const zip = new JSZip() as unknown as ZipLike
  let archive: ZipInstance
  try {
    archive = await zip.loadAsync(bytes)
  } catch {
    return bytes
  }

  const commentParts = Object.keys(archive.files).filter(
    (p) => !archive.files[p].dir && isCommentPart(p),
  )
  if (commentParts.length === 0) return bytes

  for (const p of commentParts) archive.remove(p)

  for (const path of Object.keys(archive.files)) {
    if (archive.files[path].dir) continue
    const isRels = path.endsWith('.rels')
    const isContentTypes = path === '[Content_Types].xml'
    if (!isRels && !isContentTypes) continue

    const entry = archive.file(path)
    if (!entry) continue
    const xml = await entry.async('string')
    const cleaned = isRels
      ? xml.replace(/<Relationship\b[^>]*?(?:comments|vmlDrawing)[^>]*?\/>/gi, '')
      : xml
          .replace(/<Override\b[^>]*?comment[^>]*?\/>/gi, '')
          .replace(/<Default\b[^>]*?vml[^>]*?\/>/gi, '')
    if (cleaned !== xml) {
      archive.remove(path)
      ;(archive as unknown as { file: (p: string, d: string) => void }).file(path, cleaned)
    }
  }

  return archive.generateAsync({ type: 'uint8array' })
}
