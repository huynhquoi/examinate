/**
 * Suy ra mốc cắt từ CẤU TRÚC đề, không phải từ việc hiểu nội dung. HÀM THUẦN.
 *
 * ─── MÁY KHÔNG CẦN BIẾT ĐANG NÓI GÌ ───────────────────────────────────────
 *
 * Nhận ra "Questions 32 through 34 refer to the following conversation" thì phải nhận
 * dạng giọng nói. Không cần: băng Listening có đúng MỘT khoảng nghỉ trả lời cho mỗi
 * câu, tức đúng 100 khoảng. Biên giữa hai đoạn là khoảng nghỉ SAU CÂU CUỐI của group —
 * Part 1/2 mỗi group 1 câu nên biên là mọi khoảng nghỉ; Part 3/4 mỗi group 3 câu nên
 * biên là sau câu 34, 37, 40…
 *
 * Chỉ cần ĐẾM. Và phép đếm tự kiểm được: dò ra khác 100 nghĩa là ngưỡng chưa khớp băng
 * này, và khi đó script NÓI RA là đang phỏng đoán thay vì giả vờ chắc chắn.
 */
import {
  LAST_LISTENING_QUESTION_NO as TOTAL_LISTENING_QUESTIONS,
  PART_SPEC,
  type PartNumber,
} from '../toeic-constants.ts'
import {
  CueSheetError,
  EXPECTED_SEGMENTS,
  LISTENING_PARTS,
  type CueRow,
  type ListeningGroup,
  type Silence,
} from './cue-sheet.ts'
import { formatTimecode } from './cue-sheet.ts'
import { mergeSplitSilences } from './merge-split-silences.ts'

/** Group Listening theo đúng thứ tự phát `(part, order)`. */
function inPlayOrder(groups: ListeningGroup[]): ListeningGroup[] {
  return groups
    .filter((g) => g.part !== null && LISTENING_PARTS.includes(g.part as PartNumber))
    .sort((a, b) => (a.part! - b.part!) || (a.order ?? 0) - (b.order ?? 0))
}

/**
 * Danh sách file audio mà ĐỀ đang trông đợi, theo đúng thứ tự phát `(part, order)`.
 *
 * Lấy từ Excel chứ không tự sinh tên: `audio_file` trong Excel là thứ importer sẽ đi
 * tìm. Script tự đặt tên theo quy ước riêng thì GV phải đổi tên tay 54 file, và một
 * chỗ lệch là một lỗi "file không tồn tại" lúc import.
 */
export function expectedAudioFiles(groups: ListeningGroup[]): string[] {
  const listening = inPlayOrder(groups)

  const missing = listening.filter((g) => g.audioFile === null)
  if (missing.length > 0) {
    throw new CueSheetError(
      `${missing.length} group Listening trong Excel chưa có audio_file ` +
        `(dòng ${missing.slice(0, 5).map((g) => g.excelRow).join(', ')}…). ` +
        'Điền cột đó trước — script cắt file theo đúng tên bạn đã khai.',
    )
  }
  if (listening.length !== EXPECTED_SEGMENTS) {
    throw new CueSheetError(
      `Excel có ${listening.length} group Listening, cần đúng ${EXPECTED_SEGMENTS} ` +
        '(Part 1: 6 · Part 2: 25 · Part 3: 13 · Part 4: 10). Sửa Excel trước khi cắt.',
    )
  }
  return listening.map((g) => g.audioFile!)
}

/**
 * Câu cuối của mỗi group Listening, theo thứ tự phát. 54 số, số cuối là 100.
 *
 * Đây là toàn bộ "trí tuệ" cần cho việc tìm biên: biên giữa hai đoạn là khoảng nghỉ
 * trả lời SAU câu cuối của group. Part 1/2 mỗi group 1 câu nên biên là mọi khoảng
 * nghỉ; Part 3/4 mỗi group 3 câu nên biên là sau câu 34, 37, 40…
 *
 * Suy ra từ `PART_SPEC`, không viết tay — cùng bảng hằng số mà validator dùng.
 */
export function lastQuestionOfEachGroup(): number[] {
  const out: number[] = []
  for (const part of LISTENING_PARTS) {
    const spec = PART_SPEC[part]
    const perGroup = spec.perGroup ?? 1
    for (let g = 0; g < (spec.groups ?? 0); g++) {
      out.push(spec.from + (g + 1) * perGroup - 1)
    }
  }
  return out
}

export type Proposal = {
  cues: CueRow[]
  /** `counted` = suy ra từ cấu trúc, đáng tin. `guessed` = phỏng đoán, phải xem kỹ. */
  method: 'counted' | 'guessed'
  note: string
  /**
   * Mốc bắt đầu của FILE ĐẦU TIÊN. Mặc định 0 — giữ nguyên phần directions.
   *
   * Khác `countFromSeconds`: đây là "file 1 bắt đầu ở đâu", còn cái kia là "đếm khoảng
   * nghỉ từ đâu". Trộn hai thứ này lại là làm MẤT phần đọc yêu cầu đầu băng.
   */
  startSeconds: number
  /**
   * Mốc bắt đầu ĐẾM khoảng nghỉ — bỏ khoảng nghỉ ví dụ trong directions.
   *
   * Chỉ ảnh hưởng tới việc tìm biên, KHÔNG cắt mất audio nào.
   */
  countFromSeconds: number
  /** Số khoảng nghỉ dùng để đếm, sau khi gộp và bỏ phần đầu. */
  pauseCount: number
}

/** Bao nhiêu khoảng nghỉ nằm sau mốc `from`. */
const countAfter = (silences: Silence[], from: number): number =>
  silences.filter((s) => s.end > from).length

/**
 * Tìm mốc bắt đầu của câu 1 — tức bỏ phần directions ở đầu băng.
 *
 * KHÔNG phải phỏng đoán: đây là GIẢI một ẩn số theo ràng buộc đã biết. Sau mốc đúng
 * phải còn lại chính xác 100 khoảng nghỉ. Thử lần lượt 0 rồi cuối từng khoảng lặng đầu
 * băng, lấy giá trị đầu tiên thoả ràng buộc đó.
 *
 * Vì sao cần: băng ETS đọc directions kèm MỘT VÍ DỤ có khoảng nghỉ riêng, nên khoảng
 * nghỉ đó lọt vào phép đếm và đẩy tổng lên 101. Đo trên `Test_01.mp3`: bỏ 1:05.7 đầu
 * băng là còn đúng 100.
 *
 * Trả `null` nếu không mốc nào thoả — khi đó gọi tên đúng là phỏng đoán.
 */
function solveStartSeconds(silences: Silence[]): number | null {
  if (countAfter(silences, 0) === TOTAL_LISTENING_QUESTIONS) return 0
  // Chỉ xét vài khoảng lặng đầu: directions nằm ở đầu băng, không rải khắp bài.
  for (const s of silences.slice(0, 8)) {
    if (countAfter(silences, s.end) === TOTAL_LISTENING_QUESTIONS) return s.end
  }
  return null
}

/**
 * Đề xuất mốc cắt.
 *
 * ─── ĐƯỜNG CHÍNH: ĐẾM KHOẢNG NGHỈ ─────────────────────────────────────────
 *
 * Băng Listening có đúng 100 khoảng nghỉ trả lời — một cho mỗi câu. Có đúng 100 thì
 * biên là điều xác định, không phải phỏng đoán: khoảng nghỉ thứ `k` là biên khi `k` là
 * câu cuối của một group (xem `lastQuestionOfEachGroup`).
 *
 * Máy KHÔNG cần biết đang nói gì. Nó chỉ cần đếm.
 *
 * Hai bước làm sạch trước khi đếm, cả hai học từ băng thật:
 *   1. GỘP khoảng nghỉ bị mẩu "Number 2." chẻ đôi (`merge-split-silences.ts`)
 *   2. BỎ phần directions đầu băng, giải theo ràng buộc "còn đúng 100"
 *
 * ─── ĐƯỜNG DỰ PHÒNG ──────────────────────────────────────────────────────
 *
 * Vẫn không ra 100 thì KHÔNG giả vờ chắc chắn: lấy các khoảng lặng dài nhất và NÓI RA
 * là phỏng đoán, để GV biết phải xem từng mốc.
 */
export function proposeCues(
  files: string[],
  groups: ListeningGroup[],
  rawSilences: Silence[],
  totalSeconds: number,
  /**
   * Mốc bắt đầu FILE ĐẦU. Bỏ trống → 0, giữ nguyên phần đọc yêu cầu đầu băng.
   *
   * Chỉ đặt khi muốn CẮT BỎ phần đó — ví dụ GV tự đọc yêu cầu cho lớp.
   */
  startOverride?: number,
): Proposal {
  if (files.length === 0) throw new CueSheetError('Không có file đích nào để cắt.')

  const silences = mergeSplitSilences(rawSilences)
  const merged = rawSilences.length - silences.length

  /**
   * Hai mốc KHÁC NHAU, và trộn chúng là bug.
   *
   * `countFromSeconds` — bỏ khoảng nghỉ ví dụ trong directions ra khỏi phép ĐẾM, để
   * còn đúng 100 và suy được biên. Không cắt mất gì.
   *
   * `startSeconds` — file 1 bắt đầu ở đâu. MẶC ĐỊNH 0: directions là một phần của băng,
   * học sinh phải nghe được nó. Y như directions Part 2/3/4 vẫn nằm trong file đầu của
   * part đó (§6 — băng chạy liền mạch). Bản đầu của hàm này lấy luôn mốc đếm làm mốc
   * file 1, và thế là mất phần đọc yêu cầu.
   */
  const countFromSeconds =
    startOverride ?? solveStartSeconds(silences) ?? 0
  const startSeconds = Math.max(0, Math.min(startOverride ?? 0, totalSeconds))
  const usable = silences.filter((s) => s.end > countFromSeconds)

  const lastOfGroup = lastQuestionOfEachGroup()
  let boundaries: number[]
  let method: Proposal['method']
  let note: string

  const mergedNote =
    merged > 0 ? ` Đã gộp ${merged} khoảng nghỉ bị mẩu xướng số chẻ đôi.` : ''
  const headNote =
    startSeconds > 0
      ? ` File đầu bắt đầu từ ${formatTimecode(startSeconds)} — đã CẮT BỎ phần trước đó.`
      : countFromSeconds > 0
        ? ` Giữ nguyên ${formatTimecode(countFromSeconds)} đọc yêu cầu ở đầu file 1` +
          ' (chỉ bỏ nó khỏi phép đếm, không cắt mất).'
        : ''

  if (usable.length === TOTAL_LISTENING_QUESTIONS) {
    // Biên = cuối khoảng nghỉ sau câu cuối mỗi group. Bỏ số cuối (câu 100 = hết băng).
    boundaries = lastOfGroup.slice(0, -1).map((qNo) => usable[qNo - 1].end)
    method = 'counted'
    note =
      `Còn đúng ${TOTAL_LISTENING_QUESTIONS} khoảng nghỉ = số câu Listening, nên mốc được ` +
      'SUY RA từ cấu trúc đề (biên = sau câu cuối mỗi nhóm), không phải phỏng đoán.' +
      `${mergedNote}${headNote} Vẫn nên nghe thử vài đoạn Part 3/4 để chắc.`
  } else {
    boundaries = [...usable]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, files.length - 1)
      .map((s) => s.end)
      .sort((a, b) => a - b)
    method = 'guessed'
    note =
      `Còn ${usable.length} khoảng nghỉ, KHÁC ${TOTAL_LISTENING_QUESTIONS} câu Listening nên ` +
      `không suy ra được biên từ cấu trúc.${mergedNote}${headNote} Đã tạm lấy ` +
      `${files.length - 1} khoảng lặng DÀI NHẤT — đây là PHỎNG ĐOÁN, phải xem lại từng mốc. ` +
      'Thử sửa mốc bắt đầu file 1, hoặc đổi ngưỡng dò khoảng lặng.'
  }

  const listening = inPlayOrder(groups)

  const cues = files.map((file, i) => ({
    file,
    part: listening[i]?.part ?? 0,
    order: listening[i]?.order ?? i,
    startSeconds: i === 0 ? startSeconds : (boundaries[i - 1] ?? startSeconds),
    endSeconds: i === files.length - 1 ? totalSeconds : (boundaries[i] ?? totalSeconds),
  }))

  return { cues, method, note, startSeconds, countFromSeconds, pauseCount: usable.length }
}
