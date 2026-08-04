/**
 * Lớp chốt CỨNG của lối tắt dev: instance có phải local không.
 *
 * ─── VÌ SAO Ở FILE RIÊNG ───────────────────────────────────────────────────
 *
 * Để suite Node import được mà KHÔNG kéo theo `Deno.serve` — import file `index.ts`
 * là gọi luôn `Deno.serve` lúc nạp module, và trong Node thì `Deno` không tồn tại.
 *
 * Đây là lớp duy nhất không phụ thuộc biến môi trường nào, nên nó là lớp không ai
 * cấu hình sai được — và vì thế nó phải có phép thử riêng, không thể chỉ đọc mắt.
 */
export function isLocalInstance(url: string): boolean {
  return (
    url.includes('://kong:') ||
    url.includes('://localhost') ||
    url.includes('://127.0.0.1') ||
    url.includes('://host.docker.internal')
  )
}
