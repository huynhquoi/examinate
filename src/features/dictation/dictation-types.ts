/**
 * Hình dạng payload của `dictation-start` (phase 02, luyện nghe điền từ).
 *
 * Khai lại ĐỘC LẬP với `_shared/**` của Edge Function — những file đó là Deno và
 * import `npm:@supabase/supabase-js@2`, kéo vào bundle Vite là vỡ (cùng lý do
 * `practice-types.ts`/`exam-types.ts`). Hợp đồng được cưỡng chế bằng
 * `verify:dictation-fn` chạy trên đường dây thật, không bằng type dùng chung.
 *
 * KHÔNG tái dùng `PracticeGroup` (`practice-types.ts`) — group ở đây không có
 * `questions`, không có `passages`, có `transcript`: shape khác hẳn, ép chung là
 * type nói dối.
 */
export type DictationGroup = {
  id: string
  part: number
  orderIndex: number
  transcript: string
  /** `null` khi group không có ảnh (Part 2/3/4 phần lớn) hoặc chưa upload. */
  imagePath: string | null
  /** `null` khi file audio chưa upload trong bucket — transcript vẫn luyện được. */
  audioPath: string | null
  audioDurationSeconds: number | null
}
