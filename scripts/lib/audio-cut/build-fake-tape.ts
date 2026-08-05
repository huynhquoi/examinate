/**
 * Sinh "băng Listening" giả để test cắt audio. CHỈ DÙNG TRONG TEST.
 *
 * Ghi WAV PCM trực tiếp, không cần ffmpeg: xác định hoàn toàn, chạy trong vài chục ms,
 * và mốc thời gian biết TRƯỚC nên test so được mốc dò ra với mốc đúng.
 *
 * Cấu trúc mô phỏng băng thật (§3):
 *   Part 1/2 — mỗi câu: tiếng nói rồi khoảng nghỉ trả lời
 *   Part 3/4 — mỗi nhóm: đoạn hội thoại rồi 3 lần (đọc câu + khoảng nghỉ)
 *   Cuối băng: một câu kết ("This is the end…") để khoảng lặng cuối ĐÓNG lại —
 *              silencedetect không in `silence_end` cho khoảng lặng chạy tới EOF,
 *              và thiếu nó thì đếm ra 99 thay vì 100.
 */
import { PART_SPEC, type PartNumber } from '../../../src/lib/toeic-constants.ts'

const SAMPLE_RATE = 8000

export type FakeTapeSpec = {
  /** Giây: đoạn "đang nói" của một câu ở Part 1/2. */
  questionSpeech: number
  /** Giây: đoạn hội thoại/độc thoại mở đầu một nhóm Part 3/4. */
  passageSpeech: number
  /** Giây: khoảng nghỉ trả lời sau MỖI câu. */
  answerPause: number
  /**
   * Directions đầu băng: đọc yêu cầu rồi có MỘT khoảng nghỉ ví dụ.
   *
   * Băng ETS thật có phần này, và khoảng nghỉ ví dụ đó lọt vào phép đếm làm tổng lên
   * 101 thay vì 100. Đặt 0 để tắt.
   */
  leadInSpeech: number
  leadInPause: number
  /**
   * Khe hở NGẮN giữa "Part 1 Directions" và câu 1.
   *
   * Băng thật có (~1.3s trên `Test_01.mp3`), và nó NGẮN HƠN ngưỡng đếm 3s nên lần dò
   * chính không thấy — đó chính là lý do phải dò lần hai ở ngưỡng mịn. Fixture không có
   * khe này thì `firstFileStart` không có gì để tìm và phép thử mất hết ý nghĩa.
   */
  leadInGap: number
  /**
   * Mẩu xướng số câu ("Number 2.") chẻ khoảng nghỉ Part 1/2 thành hai.
   *
   * Băng thật làm vậy, và mỗi lần chẻ là một khoảng lặng thừa. Đặt 0 để tắt.
   */
  announcement: number
}

export const DEFAULT_TAPE: FakeTapeSpec = {
  questionSpeech: 3,
  passageSpeech: 6,
  answerPause: 5,
  leadInSpeech: 0,
  leadInPause: 0,
  leadInGap: 0,
  announcement: 0,
}

/** Băng giống ETS thật: có directions kèm ví dụ, và có xướng số chẻ khoảng nghỉ. */
export const REALISTIC_TAPE: FakeTapeSpec = {
  ...DEFAULT_TAPE,
  leadInSpeech: 20,
  leadInPause: 4,
  leadInGap: 1.3,
  announcement: 1.6,
}

export type FakeTape = {
  wav: Uint8Array
  /** Mốc biên ĐÚNG (cuối khoảng nghỉ sau câu cuối mỗi nhóm), tính bằng giây. */
  boundaries: number[]
  totalSeconds: number
  /** Mốc câu 1 bắt đầu — sau phần directions. */
  firstQuestionAt: number
}

export function buildFakeTape(spec: FakeTapeSpec = DEFAULT_TAPE): FakeTape {
  const pieces: { speech: boolean; seconds: number }[] = []
  const boundaries: number[] = []
  let t = 0
  const push = (speech: boolean, seconds: number) => {
    pieces.push({ speech, seconds })
    t += seconds
  }

  // Directions + ví dụ trước câu 1.
  if (spec.leadInSpeech > 0) {
    push(true, spec.leadInSpeech) // general directions
    push(false, spec.leadInPause) // nghỉ VÍ DỤ — dài, lần dò chính thấy được
    push(true, spec.leadInSpeech) // "Part 1 Directions"
    push(false, spec.leadInGap) // khe hở NGẮN — chỉ ngưỡng mịn mới thấy
  }
  const firstQuestionAt = t

  for (const part of [1, 2, 3, 4] as PartNumber[]) {
    const s = PART_SPEC[part]
    const perGroup = s.perGroup ?? 1
    for (let g = 0; g < (s.groups ?? 0); g++) {
      if (perGroup > 1) push(true, spec.passageSpeech)
      for (let q = 0; q < perGroup; q++) {
        push(true, spec.questionSpeech)
        // Xướng số chẻ khoảng nghỉ thành hai nửa — chỉ Part 1/2, như băng thật.
        if (spec.announcement > 0 && perGroup === 1) {
          push(false, spec.answerPause)
          push(true, spec.announcement)
          push(false, spec.answerPause)
        } else {
          push(false, spec.answerPause)
        }
        // Cuối nhóm → đây là một biên. Mốc = CUỐI khoảng nghỉ (§6).
        if (q === perGroup - 1) boundaries.push(t)
      }
    }
  }
  push(true, 2) // câu kết, để khoảng lặng cuối đóng lại
  boundaries.pop() // biên cuối không phải mốc cắt — đó là hết băng

  return { wav: renderWav(pieces), boundaries, totalSeconds: t, firstQuestionAt }
}

function renderWav(pieces: { speech: boolean; seconds: number }[]): Uint8Array {
  const total = pieces.reduce((n, p) => n + Math.round(p.seconds * SAMPLE_RATE), 0)
  const bytes = new Uint8Array(44 + total * 2)
  const view = new DataView(bytes.buffer)

  const ascii = (off: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[off + i] = text.charCodeAt(i)
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + total * 2, true)
  ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, total * 2, true)

  let i = 0
  for (const piece of pieces) {
    const n = Math.round(piece.seconds * SAMPLE_RATE)
    for (let k = 0; k < n; k++, i++) {
      // Sine 440Hz biên độ lớn cho "đang nói", im tuyệt đối cho khoảng nghỉ.
      const v = piece.speech ? Math.round(12000 * Math.sin((2 * Math.PI * 440 * k) / SAMPLE_RATE)) : 0
      view.setInt16(44 + i * 2, v, true)
    }
  }
  return bytes
}
