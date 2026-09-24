/**
 * RNG có seed từ một chuỗi (group id) — CỐ ĐỊNH: cùng `groupId` luôn cho cùng dãy
 * số ngẫu nhiên, không phụ thuộc thời điểm gọi, thứ tự gọi, hay máy chạy. Dùng để
 * tự đục lỗ ỔN ĐỊNH cho group Listening GV chưa đánh dấu `[từ]` tay (CLAUDE.md §3,
 * §4 — "Group chưa đánh dấu → tự đục CỐ ĐỊNH, seed = FNV-1a(group.id)").
 *
 * FNV-1a 32-bit băm chuỗi thành một seed số nguyên, rồi mulberry32 sinh dãy số
 * [0,1) — cả hai là thuật toán CÔNG KHAI, không cần thư viện ngoài. LIB THUẦN:
 * chạy được cả ở trình duyệt lẫn Deno (Edge Function `dictation-submit` import
 * thẳng file này để chấm lại — `resolve-dictation-cloze.ts`).
 *
 * ĐỔI thuật toán này (hay `DEFAULT_BLANK_RATE`/cách tách từ ở `blank-transcript.ts`)
 * SẼ ĐỔI bộ ô tự đục của MỌI group chưa có mẫu tay. Lượt CŨ không bị ảnh hưởng —
 * `dictation_attempts.marked_text` là snapshot (phase-04.md KI3/KI4) — nhưng học
 * viên mở lại group đó lần sau sẽ thấy bộ ô KHÁC. Đừng đổi mà không có lý do rõ ràng.
 */

/** FNV-1a 32-bit — băm chuỗi thành uint32. */
function fnv1a(str: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** mulberry32 — PRNG nhanh, chu kỳ dài, seed 32-bit. Cùng chữ ký `Math.random`. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** RNG cố định từ một chuỗi seed (group id). Cùng seed → cùng dãy số, mọi lúc, mọi máy. */
export function seededRng(seed: string): () => number {
  return mulberry32(fnv1a(seed))
}
