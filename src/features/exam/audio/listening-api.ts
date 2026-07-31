/**
 * Hai endpoint riêng của phần Nghe.
 *
 * Tách khỏi `exam-api.ts` để file đó không phình quá ngưỡng, và vì đây là mối quan
 * tâm riêng: `exam-api` lo vòng đời lượt thi (mở / sync / nộp), file này lo đúng
 * phần audio.
 */
import { InvalidTokenError, MalformedPayloadError } from '../exam-errors'
import type { StartAttemptResult } from '../exam-types'
import { assertValidSession } from '../validate-payload'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

/**
 * Bấm "Bắt đầu phần Nghe" — mốc đồng hồ Listening BẮT ĐẦU CHẠY.
 *
 * Cũng là lần đầu nội dung Part 1–4 về client: trước khi bấm, `start-attempt` chỉ
 * trả audio URL để preload, không trả câu hỏi nào (xem `_shared/exam-sections.ts`).
 * Không có luật đó thì học sinh đọc trước Part 3/4 VÔ THỜI HẠN, vì đồng hồ chưa chạy.
 *
 * Gọi lại KHÔNG dời mốc — server chặn bằng `is null` guard.
 */
export async function startListening(token: string): Promise<StartAttemptResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/start-listening`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })

  if (res.status === 403) throw new InvalidTokenError('Lượt thi không còn hợp lệ.')
  if (res.status === 400) {
    throw new MalformedPayloadError('Đề này không có phần Nghe.')
  }
  if (!res.ok) throw new Error(`start-listening lỗi ${res.status}`)

  return assertValidSession(await res.json())
}

export type StallReport = {
  stallCreditSeconds: number
  listeningDeadline: string | null
  secondsRemaining: number
}

/**
 * Báo audio vừa đứng `seconds` giây vì mạng.
 *
 * Cap 180s do SERVER cưỡng chế (`add_stall_credit`) — gửi số lớn không xin được
 * thêm giờ. Trả về deadline mới để client cập nhật đồng hồ ngay, không phải chờ
 * lần fetch sau.
 */
export async function reportStall(token: string, seconds: number): Promise<StallReport> {
  const res = await fetch(`${FUNCTIONS_BASE}/report-stall`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, seconds }),
  })

  if (res.status === 403) throw new InvalidTokenError('Lượt thi không còn hợp lệ.')
  if (!res.ok) throw new Error(`report-stall lỗi ${res.status}`)

  return (await res.json()) as StallReport
}
