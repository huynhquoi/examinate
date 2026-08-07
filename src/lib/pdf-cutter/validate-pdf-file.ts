/**
 * Chặn file PDF theo kích thước, TRƯỚC khi đọc byte nào. HÀM THUẦN.
 *
 * ─── VÌ SAO KIỂM SIZE TRƯỚC KHI CHẠM BYTES ──────────────────────────────────
 *
 * Tham số là `{ size: number }` chứ không phải `File`: cấu trúc tối thiểu — truyền
 * `File` thật vào vẫn khớp kiểu, nhưng test không phải dựng một `File` chỉ để đọc
 * một con số. Quan trọng hơn: hàm KHÔNG NHẬN `Uint8Array`, nên về mặt kiểu dữ liệu
 * không tồn tại đường nào để một file 500MB bị đọc vào RAM rồi mới bị từ chối —
 * validate luôn đứng trước mọi lần đọc bytes, không phải nhờ kỷ luật gọi đúng thứ tự.
 */

export const MAX_PDF_BYTES = 500 * 1024 * 1024

const toMb = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(0)

/** null = hợp lệ. Chuỗi = thông báo tiếng Việt hiện thẳng lên UI. */
export function validatePdfFile(file: { size: number }): string | null {
  if (file.size > MAX_PDF_BYTES) {
    // Cả hai con số: "file quá lớn" không cho GV biết phải cắt nhỏ tới đâu.
    return `File nặng ${toMb(file.size)} MB, tối đa ${toMb(MAX_PDF_BYTES)} MB.`
  }
  return null
}
