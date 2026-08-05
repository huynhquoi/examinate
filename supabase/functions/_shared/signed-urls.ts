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
 * Phần mở đầu bài nghe — DÙNG CHUNG MỌI ĐỀ, path cố định, KHÔNG có trong DB.
 *
 * ─── VÌ SAO KHÔNG PHẢI CỘT TRÊN `exams` ────────────────────────────────────
 *
 * Hai file này gần như không đổi, và giống nhau ở mọi đề. Một cột nullable nhân
 * cho mỗi đề là lưu đi lưu lại cùng một đường dẫn. Path cố định thì đổi file =
 * upload đè, không migration, không deploy.
 *
 * ─── VÌ SAO KHÔNG NẰM TRONG SOURCE CODE ────────────────────────────────────
 *
 * `directions.mp3` là giọng đọc trong đĩa ETS — nội dung sách có bản quyền.
 * NEVER #6 cấm commit nó vào Git, và lý do là bất đối xứng: history không xoá
 * được, bucket thì dọn được. `.gitignore` chặn `*.mp3` chính vì việc này.
 *
 * ─── THIẾU FILE LÀ HỢP LỆ ──────────────────────────────────────────────────
 *
 * `signMediaPaths` bỏ qua path không tồn tại (không ném — xem ghi chú trong hàm),
 * nên đề chưa upload phần mở đầu vẫn thi được: học sinh vào thẳng câu 1.
 *
 * Nạp bằng: `npm run upload:intro -- <volume.mp3> <directions.mp3>`
 */
export const INTRO_VOLUME_PATH = '_intro/volume.mp3'
export const INTRO_DIRECTIONS_PATH = '_intro/directions.mp3'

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

  /**
   * MỘT FILE THIẾU KHÔNG ĐƯỢC LÀM SẬP CẢ ĐỀ.
   *
   * `createSignedUrls` không ném khi một path không tồn tại trong bucket — nó trả về
   * hàng đó với `signedUrl: null`. Bản đầu đưa thẳng giá trị đó vào `toRelativePath`,
   * nên `new URL(null)` ném, nhánh catch gọi `null.startsWith` và `start-attempt` trả
   * HTTP 500 `server_error`.
   *
   * Hậu quả: một lần upload lỗi trong 65 file media là CẢ ĐỀ không mở được, và học
   * sinh chỉ thấy "server_error" — không nói file nào, không gợi ý gì. Trong khi các
   * chỗ dùng map này đều đã chịu được thiếu (`?? null` / `?? ''`): ảnh thiếu thì
   * `PassagePanel` hiện "Không tải được hình", audio thiếu thì hỏng đúng đoạn đó.
   *
   * Nên: bỏ qua path thiếu, ghi log ĐỦ TÊN để GV sửa, và để phần còn lại chạy.
   */
  const missing: string[] = []
  const entries: [string, string][] = []
  for (const d of data ?? []) {
    const url = d.signedUrl as string | null | undefined
    if (typeof url !== 'string' || url === '') {
      missing.push(d.path ?? '(không rõ path)')
      continue
    }
    entries.push([d.path ?? '', toRelativePath(url)])
  }
  if (missing.length > 0) {
    console.error(
      `signMediaPaths: ${missing.length}/${unique.length} file KHÔNG có trong bucket ` +
        `"${BUCKET}" — nhập lại media cho những file này: ${missing.join(', ')}`,
    )
  }

  return new Map<string, string>(entries)
}
