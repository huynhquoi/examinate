/**
 * Đuôi file media được phép, cho `<input accept>`. FILE LÁ — KHÔNG import gì.
 *
 * Trùng với `ALLOWED_MEDIA_EXTS` ở `scripts/lib/exam-import/media-extensions.ts`. File đó
 * được Edge Function (Deno) và CLI (Node) dùng qua đường import tương đối ra ngoài `src`,
 * mà bundle Vite thì không nên import từ `scripts/`.
 *
 * Đây CHỈ là gợi ý cho hộp chọn file — nó không cưỡng chế gì. Luật thật nằm ở validator
 * phía server, và `verify:exam-validator` có case cho nó. Lệch nhau thì hậu quả tệ nhất
 * là hộp chọn file ẩn mất một đuôi hợp lệ, không phải nhập được đề sai.
 */
export const ALLOWED_MEDIA_EXTS = ['.mp3', '.m4a', '.aac', '.png', '.jpg', '.jpeg', '.webp']
