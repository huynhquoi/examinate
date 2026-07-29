/**
 * Sinh signed URL cho audio Listening. CLAUDE.md §6.
 *
 * TTL 3 GIỜ: full test 2 tiếng, cần dư cho học sinh vào muộn hoặc mạng chậm.
 *
 * SINH MỘT LẦN DUY NHẤT lúc `start-attempt`, client giữ trong state.
 * Sinh lại mỗi render → query string đổi → browser coi là URL khác → cache bust →
 * tải lại 5 MB từ đầu, giữa lúc đang thi.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { AudioPart } from './exam-payload.ts'

export const BUCKET = 'exam-media'
export const SIGNED_URL_TTL_SECONDS = 3 * 60 * 60

export type SignedAudioPart = {
  part: number
  /**
   * Đường dẫn TƯƠNG ĐỐI kèm token, ví dụ
   * `/storage/v1/object/sign/exam-media/<id>/part1.mp3?token=…`
   *
   * Client ghép với base URL của chính nó: `${VITE_SUPABASE_URL}${path}`.
   */
  path: string
  durationSeconds: number
}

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
 * Sinh URL cho cả 4 part trong MỘT lời gọi API.
 *
 * `createSignedUrls` (số nhiều) chứ không phải 4 lần `createSignedUrl` — 4
 * round-trip tuần tự trong lúc học sinh chờ màn hình bắt đầu là vô nghĩa.
 */
export async function signAudioParts(
  supabase: SupabaseClient,
  audioParts: AudioPart[],
): Promise<SignedAudioPart[]> {
  if (audioParts.length === 0) return []

  const paths = audioParts.map((a) => a.audio_url)
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)

  if (error) throw new Error(`Sinh signed URL thất bại: ${error.message}`)

  const urlByPath = new Map<string, string>(
    (data ?? []).map((d) => [d.path ?? '', d.signedUrl as string]),
  )

  return audioParts.map((a) => {
    const signed = urlByPath.get(a.audio_url)
    if (!signed) throw new Error(`Không sinh được signed URL cho "${a.audio_url}"`)
    return {
      part: a.part,
      path: toRelativePath(signed),
      durationSeconds: a.duration_seconds,
    }
  })
}

/**
 * Ảnh của Part 1 / Part 7. Cùng TTL để hết hạn đồng thời với audio.
 *
 * Trả map `đường dẫn trong bucket → path tương đối kèm token`. Tương đối vì cùng
 * lý do như audio — xem `toRelativePath`.
 */
export async function signImageUrls(
  supabase: SupabaseClient,
  imagePaths: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(imagePaths)]
  if (unique.length === 0) return new Map()

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS)

  if (error) throw new Error(`Sinh signed URL cho ảnh thất bại: ${error.message}`)

  return new Map<string, string>(
    (data ?? []).map((d) => [d.path ?? '', toRelativePath(d.signedUrl as string)]),
  )
}
