/**
 * State machine và toán deadline của một lượt thi. HÀM THUẦN.
 *
 * CỐ Ý không import gì của Deno hay Supabase: để unit-test được bằng `tsx` từ
 * Node. Toán deadline là nơi lỗi lệch-một-giây trú ẩn, và nó quyết định điểm của
 * học sinh — nó xứng đáng có test, không phải chỉ có review.
 *
 * NEVER #3: client chỉ hiển thị đồng hồ. Mọi mốc ở đây do server tính.
 */

export type AttemptStatus = 'pending' | 'in_progress' | 'submitted' | 'expired'

/** Chỉ những cột cần cho việc tính mốc thời gian. */
export type AttemptTiming = {
  status: AttemptStatus
  expires_at: string
  listening_started_at: string | null
  reading_started_at: string | null
  /** Bù mạng chập chờn. Cap 180s đã cưỡng chế ở DB. */
  stall_credit_seconds: number
}

export type ExamDurations = {
  duration_listening: number
  duration_reading: number
  /**
   * Tổng độ dài audio Listening thực tế (giây). 0 = đề chưa có audio.
   *
   * Xem `effectiveListeningSeconds` để biết vì sao nó quyết định deadline.
   */
  listening_audio_seconds: number
}

/**
 * Phần Nghe dài bao nhiêu — theo BĂNG, không theo con số cấu hình.
 *
 * ─── VÌ SAO KHÔNG PHẢI `duration_listening` ─────────────────────────────────
 *
 * TOEIC: phần Nghe kết thúc khi băng hết. 45 phút không phải một khoảng thời gian
 * được cấp, nó là ĐỘ DÀI CỦA BĂNG. Neo deadline vào con số cấu hình thay vì vào
 * băng thật tạo ra một khoảng chết: băng hết ở giây 2650 nhưng học sinh bị giữ ở
 * phần Nghe tới giây 2700, ngồi nhìn màn hình không có gì.
 *
 * Với đề test (băng vài chục giây) khoảng chết đó là 44 phút — màn hình kẹt ở
 * "Đang chuyển sang phần Đọc…" vĩnh viễn. Đó là cách lỗi này bị phát hiện.
 *
 * `min` chứ không phải lấy thẳng độ dài băng: `duration_listening` vẫn là trần cứng,
 * để một file audio bị lỗi metadata (dài 10 tiếng) không giam học sinh trong đó.
 *
 * Audio = 0 (đề Reading-only, hoặc chưa nhập audio) → rơi về con số cấu hình.
 */
export function effectiveListeningSeconds(exam: ExamDurations): number {
  return exam.listening_audio_seconds > 0
    ? Math.min(exam.duration_listening, exam.listening_audio_seconds)
    : exam.duration_listening
}

/** Học sinh đang ở đâu trong bài thi. */
export type AttemptPhase =
  /** Chưa bấm bắt đầu. */
  | 'not_started'
  | 'listening'
  | 'reading'
  /** Hết giờ Reading. Vẫn nhận submit (clamp, không reject — CLAUDE.md §7). */
  | 'time_up'
  | 'submitted'
  /** Quá `expires_at` mà chưa từng bắt đầu. */
  | 'expired'

export type AttemptState = {
  phase: AttemptPhase
  /** ISO, null nếu section đó chưa bắt đầu. */
  listeningDeadline: string | null
  readingDeadline: string | null
  /** Còn bao nhiêu giây ở section hiện tại. 0 khi đã hết. */
  secondsRemaining: number
  /**
   * Giây thứ mấy trong TOÀN BỘ dòng Listening 45 phút, để client seek khi resume.
   * null nếu chưa bắt đầu Listening hoặc đã sang Reading.
   */
  listeningOffsetSeconds: number | null
  /**
   * Khi Listening vừa hết giờ mà `reading_started_at` còn NULL, caller PHẢI đóng
   * dấu mốc này vào DB rồi tính lại. Neo vào thời điểm Listening thực sự kết thúc
   * chứ không phải lúc học sinh tình cờ reload — bằng không đóng tab 3 tiếng rồi
   * mở lại sẽ được tặng thêm 75 phút.
   */
  mustStampReadingStartAt: string | null
}

const addSeconds = (iso: string, seconds: number): Date =>
  new Date(new Date(iso).getTime() + seconds * 1000)

/**
 * Giây thứ mấy trong dòng audio 45 phút, để client seek khi resume.
 *
 * ─── VÌ SAO PHẢI TRỪ `stall_credit_seconds` ─────────────────────────────────
 *
 * Offset neo theo wall-clock (§6), nhưng khi mạng đói buffer thì audio DỪNG mà
 * wall-clock vẫn chạy. Nên thời gian đã trôi ≠ lượng nội dung đã nghe:
 *
 *     nội dung đã nghe = (now − listening_started_at) − thời gian bị đứng
 *
 * `stall_credit_seconds` chính là tổng thời gian bị đứng (server cộng đúng bằng
 * số giây client báo, cap 180). Không trừ nó ra thì reload sau một lần nghẽn 60s
 * sẽ seek VƯỢT vị trí thật 60 giây — học sinh mất trắng đoạn chưa từng nghe, và
 * mất im lặng: không lỗi, không thông báo, chỉ là thiếu một đoạn.
 *
 * Cap trên bằng độ dài BĂNG (`effectiveListeningSeconds`): seek quá đó là quá
 * cuối file. Cap dưới 0 cho trường hợp đồng hồ server nhảy lùi.
 *
 * Giới hạn còn lại (chấp nhận): quá 180s bị nghẽn thì credit ngừng cộng, nên
 * offset lại vượt. Cap tồn tại để chặn lạm dụng — xem bảng rủi ro phase 07.
 */
function listeningOffset(attempt: AttemptTiming, exam: ExamDurations, now: Date): number {
  const elapsed = Math.floor(
    (now.getTime() - new Date(attempt.listening_started_at as string).getTime()) / 1000,
  )
  const heard = elapsed - attempt.stall_credit_seconds
  return Math.min(effectiveListeningSeconds(exam), Math.max(0, heard))
}

export function computeAttemptState(
  attempt: AttemptTiming,
  exam: ExamDurations,
  now: Date,
): AttemptState {
  const base: AttemptState = {
    phase: 'not_started',
    listeningDeadline: null,
    readingDeadline: null,
    secondsRemaining: 0,
    listeningOffsetSeconds: null,
    mustStampReadingStartAt: null,
  }

  if (attempt.status === 'submitted') return { ...base, phase: 'submitted' }

  // Hết hạn token mà chưa từng bắt đầu.
  const neverStarted = attempt.listening_started_at === null && attempt.reading_started_at === null
  if (neverStarted && now >= new Date(attempt.expires_at)) {
    return { ...base, phase: 'expired' }
  }
  if (attempt.status === 'expired') return { ...base, phase: 'expired' }
  if (neverStarted) return base // not_started

  const lDeadline =
    attempt.listening_started_at !== null
      ? addSeconds(
          attempt.listening_started_at,
          effectiveListeningSeconds(exam) + attempt.stall_credit_seconds,
        )
      : null

  const rDeadline =
    attempt.reading_started_at !== null
      ? addSeconds(attempt.reading_started_at, exam.duration_reading)
      : null

  const iso = (d: Date | null) => (d ? d.toISOString() : null)
  const secondsLeft = (d: Date) => Math.max(0, Math.floor((d.getTime() - now.getTime()) / 1000))

  // ── Đang trong Listening ─────────────────────────────────────────────────
  if (lDeadline !== null && attempt.reading_started_at === null && now < lDeadline) {
    return {
      phase: 'listening',
      listeningDeadline: iso(lDeadline),
      readingDeadline: null,
      secondsRemaining: secondsLeft(lDeadline),
      listeningOffsetSeconds: listeningOffset(attempt, exam, now),
      mustStampReadingStartAt: null,
    }
  }

  // ── Listening vừa hết giờ, chưa sang Reading → caller phải đóng dấu ──────
  if (lDeadline !== null && attempt.reading_started_at === null && now >= lDeadline) {
    return {
      ...base,
      phase: 'reading',
      listeningDeadline: iso(lDeadline),
      mustStampReadingStartAt: lDeadline.toISOString(),
    }
  }

  // ── Đang trong Reading ───────────────────────────────────────────────────
  if (rDeadline !== null) {
    const up = now >= rDeadline
    return {
      phase: up ? 'time_up' : 'reading',
      listeningDeadline: iso(lDeadline),
      readingDeadline: iso(rDeadline),
      secondsRemaining: up ? 0 : secondsLeft(rDeadline),
      listeningOffsetSeconds: null,
      mustStampReadingStartAt: null,
    }
  }

  return base
}

/** Reading-only: đề không có Listening thì bỏ qua hẳn section đó. */
export function isReadingOnly(audioPartCount: number): boolean {
  return audioPartCount === 0
}
