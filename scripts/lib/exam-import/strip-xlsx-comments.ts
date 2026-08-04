/**
 * Gỡ phần COMMENT khỏi bytes .xlsx trước khi đưa cho ExcelJS.
 *
 * ─── VÌ SAO CẦN ────────────────────────────────────────────────────────────
 *
 * ExcelJS GHI được comment nhưng ĐỌC LẠI thì chết, nếu file được editor khác lưu lại.
 * Nó tra `options.comments[rel.Target]`, và Target phụ thuộc editor:
 *
 *   ExcelJS tự ghi   → `../comments1.xml`            → tra được
 *   Editor khác lưu  → `/xl/comments/comment1.xml`   → tra MISS → crash
 *
 * Crash nằm trong `reconcile`, chạy bất chấp mọi option (đã thử `ignoreNodes`).
 * Triệu chứng: `TypeError: Cannot read properties of undefined (reading 'comments')`,
 * và importer báo "Phải là .xlsx thật" — một câu SAI, vì file đúng là .xlsx thật.
 * Đã làm mất một lượt debug: GV đi tìm lỗi trong dữ liệu đề.
 *
 * File mẫu của dự án CÓ ghi chú hover trên các header khó đoán, nên bất kỳ đề nào
 * soạn từ file mẫu rồi lưu bằng editor khác đều rơi vào đây. Và GV thêm note vào ô
 * bất kỳ cũng vậy — Excel làm việc đó quá dễ.
 *
 * Comment là trang trí: importer KHÔNG BAO GIỜ đọc chúng. Gỡ đi là an toàn.
 *
 * ─── VÌ SAO NHẬN `JSZip` LÀM THAM SỐ ───────────────────────────────────────
 *
 * Cùng lý do `build-template-workbook.ts` nhận `ExcelJS`: Deno cần `npm:jszip@3`,
 * Node cần `jszip`. Import cứng một trong hai làm chết bên còn lại — và ở Deno nó
 * chết lúc BOOT WORKER, ra HTTP 503 chứ không ra lỗi compile (bài học 57).
 */

/** Đủ dùng cho phần API của JSZip mà file này gọi. */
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

/**
 * Trả về bytes đã gỡ comment. KHÔNG có comment thì trả nguyên bytes đầu vào —
 * đường đi thường không phải trả giá cho việc giải nén rồi nén lại.
 */
export async function stripXlsxComments(
  JSZip: new () => unknown,
  bytes: ArrayBuffer | Uint8Array,
): Promise<ArrayBuffer | Uint8Array> {
  const zip = new JSZip() as unknown as ZipLike
  let archive: ZipInstance
  try {
    archive = await zip.loadAsync(bytes)
  } catch {
    // Không phải zip hợp lệ → để ExcelJS báo lỗi, nó nói rõ hơn.
    return bytes
  }

  const commentParts = Object.keys(archive.files).filter(
    (p) => !archive.files[p].dir && isCommentPart(p),
  )
  if (commentParts.length === 0) return bytes

  for (const p of commentParts) archive.remove(p)

  // Gỡ luôn con trỏ tới chúng. Bỏ file mà để lại quan hệ thì ExcelJS lại đi tìm
  // một part không còn tồn tại — đổi một crash thành một crash khác.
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
      // `remove` rồi ghi lại: JSZip không có API sửa nội dung tại chỗ.
      archive.remove(path)
      ;(archive as unknown as { file: (p: string, d: string) => void }).file(path, cleaned)
    }
  }

  return archive.generateAsync({ type: 'uint8array' })
}
