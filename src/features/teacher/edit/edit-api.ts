/**
 * Đường dây tới Edge Function `edit-exam`. Bốn action.
 *
 * Dùng `supabase.functions.invoke` chứ không `fetch` thuần: nó tự gắn `Authorization`
 * từ session GV. Gắn tay thì một lần refresh token là gửi token cũ.
 *
 * ─── THỨ TỰ THAY MEDIA LÀ BẤT BIẾN, KHÔNG PHẢI CHI TIẾT ────────────────────
 *
 *   requestMediaUpload → uploadMediaFile → (path mới vào draft) → saveGroup
 *
 * Server xoá file CŨ sau khi DB commit. Client KHÔNG BAO GIỜ gọi xoá — nó không có
 * quyền, và không nên có: một API "xoá path này" là một API xoá được media của đề
 * khác.
 *
 * Hệ quả chấp nhận được: upload xong mà GV không bấm Lưu thì file mới thành mồ côi
 * trong bucket. Vài trăm KB. Cách duy nhất tránh được là dời upload vào lúc bấm Lưu,
 * và như vậy nút Lưu treo vài giây mỗi lần đổi ảnh — đắt hơn nhiều.
 */
import { supabase } from '@/lib/supabase-client'
import { EdgeFunctionError, unwrapFunctionResponse as unwrap } from '../unwrap-function-response'
import { BUCKET } from '../import/media-bucket'
import { normalizeGroup } from './group-dirty-state'
import type {
  EditableGroup,
  ExamEditPayload,
  MediaUpload,
  RegradeResult,
  SaveGroupResult,
} from './edit-types'

/** Mã lỗi server trả khi đề đang mở — UI hiện banner riêng, không phải toast đỏ. */
export const EXAM_PUBLISHED = 'edit_published'

export const isExamPublishedError = (err: unknown): boolean =>
  err instanceof EdgeFunctionError && err.code === EXAM_PUBLISHED

export function fetchExamForEdit(examId: string): Promise<ExamEditPayload> {
  return unwrap<ExamEditPayload>(
    supabase.functions.invoke('edit-exam?action=read', { body: { examId } }),
  )
}

/** Xin signed upload URL. Server sinh path MỚI — không đè file đang dùng. */
export function requestMediaUpload(examId: string, fileNames: string[]): Promise<MediaUpload[]> {
  return unwrap<{ uploads: MediaUpload[] }>(
    supabase.functions.invoke('edit-exam?action=upload-media', { body: { examId, fileNames } }),
  ).then((r) => r.uploads)
}

/**
 * Đưa file lên Storage bằng signed URL — KHÔNG qua Edge Function.
 *
 * `authenticated` vẫn không có policy nào trên bucket; quyền nằm trong token, dùng
 * một lần, một path. Cùng cách `import-api.ts` làm.
 */
export async function uploadMediaFile(up: MediaUpload, file: File): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .uploadToSignedUrl(up.path, up.token, file, { contentType: file.type || undefined })
  if (error) throw new Error(`Tải "${up.name}" lên thất bại: ${error.message}`)
}

/**
 * Ghi một nhóm. Server validate LẠI và ghi all-or-nothing.
 *
 * Gửi bản ĐÃ CHUẨN HOÁ — cùng hàm mà `isGroupDirty` dùng để so sánh. Gửi bản thô thì
 * `''` đi vào DB, lần tải sau đọc ra `''` ≠ `null`, và nhóm "bẩn" ngay khi vừa mở.
 *
 * `audio_view_url` / `image_view_url` KHÔNG gửi lên: chúng là signed URL để xem, không
 * phải đường dẫn trong bucket.
 */
export function saveGroup(examId: string, draft: EditableGroup): Promise<SaveGroupResult> {
  const g = normalizeGroup(draft)
  return unwrap<SaveGroupResult>(
    supabase.functions.invoke('edit-exam?action=save-group', {
      body: {
        examId,
        group: {
          id: g.id,
          audio_url: g.audio_url,
          audio_duration_seconds: g.audio_duration_seconds,
          image_url: g.image_url,
          passages: g.passages,
          transcript: g.transcript,
        },
        questions: g.questions.map((q) => ({
          id: q.id,
          question_no: q.question_no,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          correct_answer: q.correct_answer,
          explanation: q.explanation,
        })),
      },
    }),
  )
}

/** Chấm lại các bài ĐÃ NỘP. Chỉ gọi khi GV bấm đồng ý — không tự động. */
export function regradeExam(examId: string): Promise<RegradeResult> {
  return unwrap<RegradeResult>(
    supabase.functions.invoke('edit-exam?action=regrade', { body: { examId } }),
  )
}
