/**
 * Sinh signed URL cho media của đề (audio Listening + ảnh Part 1/7). CLAUDE.md §6.
 *
 * TTL 3 GIỜ: full test 2 tiếng, cần dư cho học sinh vào muộn hoặc mạng chậm.
 *
 * SINH MỘT LẦN DUY NHẤT lúc `start-attempt`, client giữ trong state.
 * Sinh lại mỗi render → query string đổi → browser coi là URL khác → cache bust →
 * tải lại 5 MB từ đầu, giữa lúc đang thi.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const BUCKET = 'exam-media'
export const SIGNED_URL_TTL_SECONDS = 3 * 60 * 60

/**
 * Cắt origin khỏi signed URL, chỉ giữ path + query.
 *
 * VÌ SAO: trong local stack, `SUPABASE_URL` mà Edge Function nhận là hostname
 * NỘI BỘ Docker (`http://kong:8000`). supabase-js dựng signed URL từ đó, nên URL
 * đầy đủ trả về browser sẽ là `http://kong:8000/...` — resolve được trong
 * container, KHÔNG resolve được ở máy học sinh. Trên Supabase hosted thì
 * `SUPABASE_URL` là URL công khai nên vô tình đúng; nghĩa là bug này chỉ lộ ở
 * local, đúng lúc đang phát triển UI.
 *
 * Cách sửa bằng env var `PUBLIC_SUPABASE_URL` thì thêm một thứ để cấu hình sai.
 * Trả path tương đối thì đúng ở MỌI môi trường mà không cần cấu hình gì: client
 * ghép với base URL mà chính nó vừa dùng để gọi function — theo định nghĩa là
 * URL nó tới được.
 */
function toRelativePath(signedUrl: string): string {
  try {
    const u = new URL(signedUrl)
    return `${u.pathname}${u.search}`
  } catch {
    // supabase-js có bản trả sẵn path tương đối — dùng luôn.
    return signedUrl.startsWith('/') ? signedUrl : `/${signedUrl}`
  }
}

/**
 * Sign MỌI media của một payload trong MỘT lời gọi API.
 *
 * Audio và ảnh dùng cùng hàm này từ khi audio thành một-file-mỗi-group: cả hai đều chỉ
 * là "đường dẫn trong bucket cần token". Trước đây có `signAudioParts` riêng vì audio
 * mang thêm `part` và `duration` — giờ hai thứ đó nằm trên `question_groups`, nên hàm
 * riêng chỉ còn là một cách gọi `createSignedUrls` lần thứ hai.
 *
 * MỘT lời gọi cho ~61 path (54 audio + 7 ảnh) thay vì hai: đây là đường đi lúc học
 * sinh đang chờ màn hình bắt đầu.
 *
 * Trả map `đường dẫn trong bucket → path TƯƠNG ĐỐI kèm token` — xem `toRelativePath`.
 */
export async function signMediaPaths(
  supabase: SupabaseClient,
  bucketPaths: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(bucketPaths)]
  if (unique.length === 0) return new Map()

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS)

  if (error) throw new Error(`Sinh signed URL thất bại: ${error.message}`)

  return new Map<string, string>(
    (data ?? []).map((d) => [d.path ?? '', toRelativePath(d.signedUrl as string)]),
  )
}
