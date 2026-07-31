/**
 * Allow-list đuôi file media. FILE LÁ — KHÔNG import gì.
 *
 * Vì sao tách khỏi `upload-media.ts`: validator dùng danh sách này, và validator được
 * import từ CẢ Edge Function (Deno). `upload-media.ts` import `@supabase/supabase-js`
 * bằng bare specifier — Deno không resolve được. Một file chỉ có hằng số thì cả hai
 * bên dùng được mà không kéo theo gì.
 */
export const ALLOWED_MEDIA_EXTS = ['.mp3', '.m4a', '.aac', '.png', '.jpg', '.jpeg', '.webp']
