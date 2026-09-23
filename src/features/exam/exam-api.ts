/**
 * Ghép path media TƯƠNG ĐỐI với base URL của Supabase Functions.
 *
 * Dùng chung bởi mọi màn hình đọc media qua signed path: luyện tập
 * (`use-sequential-audio`, `use-audio-preload`, `passage-panel`, `question-group`),
 * xem lại (`review-group-card`) và luyện nghe điền từ (`dictation-player`), cùng
 * trang sửa đề của GV (`group-media-panel`).
 *
 * Signed path do server trả về CỐ Ý là tương đối — ở local stack `SUPABASE_URL` mà
 * Edge Function thấy là hostname nội bộ Docker (`http://kong:8000`), không resolve
 * được ở máy học sinh/GV. Ghép base URL của TRÌNH DUYỆT ở đây thay vì nhét thẳng vào
 * `<img src>`/`<audio src>`.
 */
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

export const mediaUrl = (relativePath: string) => `${SUPABASE_URL}${relativePath}`
