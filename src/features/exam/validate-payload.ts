/**
 * Kiểm hình dạng payload lúc RUNTIME.
 *
 * TypeScript không giúp được gì ở biên mạng: `as StartAttemptResult` bị xoá lúc
 * compile, nên một payload thiếu field vẫn "đúng kiểu" cho tới khi UI dereference
 * nó và nổ TRONG LÚC RENDER — tức trang trắng giữa giờ thi.
 *
 * Tách khỏi `exam-api.ts` vì đây là mối quan tâm riêng (tin cậy dữ liệu ngoài),
 * không phải chuyện gọi HTTP.
 */
import { MalformedPayloadError } from './exam-errors'
import type { StartAttemptResult } from './exam-types'

/**
 * Kiểm tối thiểu những field mà UI THỰC SỰ dereference. Cố ý KHÔNG validate schema
 * đầy đủ — mục tiêu là "không có gì nổ trong lúc render", không phải mô tả lại
 * toàn bộ hợp đồng (việc đó đã có `verify:no-answer-leak` /
 * `verify:listening-payload` kiểm trên đường dây thật).
 */
export function assertValidSession(json: unknown): StartAttemptResult {
  const p = json as Record<string, unknown> | null
  if (p === null || typeof p !== 'object') {
    throw new MalformedPayloadError('Máy chủ trả về dữ liệu không đọc được.')
  }

  // Nhánh đã nộp: chỉ cần `score`, không có đề (§8).
  if (p.phase === 'submitted') {
    if (p.score === null || typeof p.score !== 'object') {
      throw new MalformedPayloadError('Thiếu điểm trong dữ liệu bài đã nộp.')
    }
    return json as StartAttemptResult
  }

  // Liệt kê field thiếu rồi báo MỘT LẦN: sửa server dễ hơn khi biết đủ danh sách,
  // thay vì mỗi lần deploy lại phát hiện thêm một field.
  const missing = [
    typeof p.attemptId === 'string' ? null : 'attemptId',
    Array.isArray(p.questions) ? null : 'questions',
    Array.isArray(p.groups) ? null : 'groups',
    Array.isArray(p.audioSegments) ? null : 'audioSegments',
    p.timing !== null && typeof p.timing === 'object' ? null : 'timing',
    p.exam !== null && typeof p.exam === 'object' ? null : 'exam',
    // `savedAnswers` rỗng là hợp lệ, nhưng nó phải là object.
    p.savedAnswers !== null && typeof p.savedAnswers === 'object' ? null : 'savedAnswers',
  ].filter((f): f is string => f !== null)

  if (missing.length > 0) {
    throw new MalformedPayloadError(`Dữ liệu đề thiếu field: ${missing.join(', ')}.`)
  }
  return json as StartAttemptResult
}
