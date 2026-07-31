/**
 * Tên bucket media. FILE LÁ — KHÔNG import gì.
 *
 * Trùng với `BUCKET` trong `supabase/functions/_shared/signed-urls.ts`, nhưng file đó là
 * Deno (`npm:` specifier) nên bundle Vite không import được. Một hằng số một dòng ở hai
 * nơi là đánh đổi rẻ hơn nhiều so với việc kéo cả module Deno vào bundle trang GV.
 *
 * Đổi tên bucket thì phải sửa cả hai chỗ. `verify:import-exam-web` upload thật lên
 * bucket này nên nó sẽ đỏ nếu hai bên lệch.
 */
export const BUCKET = 'exam-media'
