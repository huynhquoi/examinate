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

/**
 * Ngưỡng "khoảng lặng mịn" — chỉ dùng để tìm mốc câu 1, KHÔNG dùng để đếm 100 khoảng nghỉ.
 *
 * Đo trên băng thật: khe hở TRƯỚC một câu là 1.3–1.6s, khe hở GIỮA bốn lựa chọn trong
 * cùng một câu là 0.7–0.9s. 1.2 nằm giữa hai dải đó.
 */
export const FINE_SILENCE_SECONDS = 1.2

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
   * Mốc bắt đầu của FILE ĐẦU TIÊN — tức CÂU 1.
   *
   * Mặc định là mốc suy ra từ phép đếm ngược, nên phần directions đầu băng bị CẮT BỎ.
   *
   * ─── ĐÂY LÀ ĐẢO NGƯỢC SO VỚI BẢN TRƯỚC ────────────────────────────────────
   *
   * Bản trước mặc định 0 để GIỮ directions trong file 1, vì lúc đó băng là nơi duy
   * nhất học sinh nghe được nó. Giờ directions có file riêng phát ở phần mở đầu
   * (`_intro/directions.mp3`), nên giữ lại trong file 1 nữa là nghe HAI LẦN — và câu 1
   * dài gấp bốn lần thật.
   */
  startSeconds: number
  /** Số khoảng nghỉ dùng để suy biên. `counted` ⟺ đúng 100. */
  pauseCount: number
  /** Giây đầu băng KHÔNG vào file nào — phần directions bị bỏ. */
  droppedHeadSeconds: number
}

/**
 * Neo từ CUỐI băng: lấy đúng 100 khoảng nghỉ CUỐI CÙNG.
 *
 * ─── VÌ SAO ĐẾM NGƯỢC, KHÔNG ĐẾM XUÔI ─────────────────────────────────────
 *
 * Hai đầu băng không giống nhau về độ tin cậy:
 *
 *   ĐẦU băng — directions, dài ngắn tuỳ đề, và ETS đọc kèm MỘT VÍ DỤ có khoảng nghỉ
 *   riêng. Số khoảng nghỉ ở đây KHÔNG cố định.
 *
 *   CUỐI băng — luôn là câu 100 và khoảng nghỉ trả lời của nó. Không có gì sau đó.
 *
 * Neo vào đầu là neo vào thứ hay đổi. Bản trước phải THỬ lần lượt 0 rồi cuối từng
 * khoảng lặng trong 8 khoảng đầu, tìm mốc nào để lại đúng 100 — một vòng dò với hằng
 * số 8 rút ra từ đúng một cuộn băng. Đếm ngược thì không cần dò gì: thừa bao nhiêu ở
 * đầu cũng tự rơi ra ngoài.
 *
 * Đo trên `Test_01.mp3`: 101 khoảng nghỉ sau khi gộp, dư đúng 1 ở đầu, và mốc câu 1
 * suy ra được là 1:05.7 — TRÙNG KHÍT giá trị vòng dò cũ tìm ra, nhưng không cần dò.
 *
 * `firstQuestionAt` = cuối khoảng lặng NGAY TRƯỚC khoảng nghỉ đầu tiên trong 100 cái
 * đó, tức chỗ giọng đọc câu 1 bắt đầu. Không có khoảng nào trước (băng đã cắt sẵn) →
 * 0.
 *
 * Trả `null` khi băng có DƯỚI 100 khoảng nghỉ — khi đó gọi đúng tên là phỏng đoán.
 */
function anchorFromEnd(
  silences: Silence[],
): { usable: Silence[]; firstQuestionAt: number } | null {
  if (silences.length < TOTAL_LISTENING_QUESTIONS) return null
  const from = silences.length - TOTAL_LISTENING_QUESTIONS
  return {
    usable: silences.slice(from),
    firstQuestionAt: from > 0 ? silences[from - 1].end : 0,
  }
}

/**
 * Mốc câu 1 — KHOẢNG LẶNG cuối cùng trước khoảng nghỉ trả lời của câu 1.
 *
 * ─── VÌ SAO `anchorFromEnd` MỘT MÌNH CHƯA ĐỦ ──────────────────────────────
 *
 * Nó cho mốc "hết khoảng nghỉ DÀI cuối cùng trước câu 1" — trên băng thật là 1:05.7,
 * mới chỉ hết phần nghỉ VÍ DỤ của general directions. Sau đó còn ~30s đọc "Part 1
 * Directions" rồi mới tới câu 1, và khe hở giữa chúng chỉ ~1.3s — dưới ngưỡng dò 3s
 * nên không thấy.
 *
 * ─── VÌ SAO KHÔNG SUY TỪ ĐỘ DÀI FILE ANH EM ───────────────────────────────
 *
 * Đã thử: `boundaries[0] − (file cùng part dài nhất)`. Ra 90.3s, SỚM 8.7s so với mốc
 * thật 99.0s. Lý do: các file Part 1 chênh nhau tới 6.5s (27.6–34.1s), quá thô để định
 * vị một mốc. Câu 1 thật ra NGẮN HƠN mọi file anh em (25.4s), nên mọi ước lượng theo
 * chúng đều sớm.
 *
 * ─── DÙNG CHÍNH KHOẢNG LẶNG, DÒ Ở NGƯỠNG MỊN HƠN ──────────────────────────
 *
 * Khe hở TRƯỚC một câu (~1.3–1.6s) dài hơn hẳn khe hở GIỮA bốn lựa chọn trong cùng câu
 * (~0.7–0.9s). Ngưỡng `FINE_SILENCE_SECONDS` nằm giữa hai dải đó, nên khoảng lặng cuối
 * cùng trước khoảng nghỉ trả lời của câu 1 CHÍNH LÀ chỗ câu 1 bắt đầu.
 *
 * Đo trên `Test_01.mp3` trong cửa sổ (65.7, 119.3): 68.0–69.0 · 82.5–83.8 · 94.2–95.8 ·
 * 97.7–99.0. Cái cuối kết thúc ở 99.0 — khớp đúng chỗ GV nghe ra ("1:37 hơn tí"). Và
 * giữa 99.0 với 119.3 không còn khoảng lặng nào ≥ ngưỡng, nên không có đường cắt nhầm
 * vào giữa câu.
 *
 * Không có danh sách mịn (caller không truyền) → giữ `safeAnchor`, không đoán.
 */
function firstFileStart(
  fineSilences: Silence[],
  safeAnchor: number,
  firstPauseStart: number,
): number {
  const inWindow = fineSilences.filter(
    (s) => s.end > safeAnchor && s.end < firstPauseStart && s.duration >= FINE_SILENCE_SECONDS,
  )
  const last = inWindow[inWindow.length - 1]
  return last === undefined ? safeAnchor : last.end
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
 *   2. NEO TỪ CUỐI băng, lấy 100 khoảng nghỉ cuối — thừa bao nhiêu ở đầu tự rơi ra
 *      ngoài, không cần dò (`anchorFromEnd`)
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
   * Mốc bắt đầu FILE ĐẦU, GV đặt tay. Bỏ trống → mốc câu 1 suy từ phép đếm ngược.
   *
   * Chỉ đặt khi phép đếm ngược ra sai — ví dụ băng có lời kết sau câu 100.
   */
  startOverride?: number,
  /**
   * Khoảng lặng dò ở ngưỡng MỊN (`FINE_SILENCE_SECONDS`) — chỉ để tìm mốc câu 1.
   *
   * Tách khỏi `rawSilences` vì hai việc cần hai ngưỡng khác nhau: đếm 100 khoảng nghỉ
   * TRẢ LỜI cần ngưỡng thô (3s), còn tìm khe hở trước câu 1 cần ngưỡng mịn. Trộn một
   * ngưỡng cho cả hai thì hoặc đếm ra 163 khoảng, hoặc không thấy khe hở nào.
   */
  fineSilences: Silence[] = [],
): Proposal {
  if (files.length === 0) throw new CueSheetError('Không có file đích nào để cắt.')

  const silences = mergeSplitSilences(rawSilences)
  const merged = rawSilences.length - silences.length

  const anchor = anchorFromEnd(silences)
  const lastOfGroup = lastQuestionOfEachGroup()
  const listening = inPlayOrder(groups)
  let boundaries: number[]
  let method: Proposal['method']
  let note: string

  const mergedNote =
    merged > 0 ? ` Đã gộp ${merged} khoảng nghỉ bị mẩu xướng số chẻ đôi.` : ''

  if (anchor) {
    const { usable } = anchor
    // Biên = cuối khoảng nghỉ sau câu cuối mỗi group. Bỏ số cuối (câu 100 = hết băng).
    boundaries = lastOfGroup.slice(0, -1).map((qNo) => usable[qNo - 1].end)
    method = 'counted'
    const extra = silences.length - TOTAL_LISTENING_QUESTIONS
    note =
      `Đếm NGƯỢC từ cuối băng, lấy đúng ${TOTAL_LISTENING_QUESTIONS} khoảng nghỉ cuối = số câu ` +
      'Listening, nên mốc được SUY RA từ cấu trúc đề (biên = sau câu cuối mỗi nhóm), không ' +
      `phải phỏng đoán.${extra > 0 ? ` Bỏ ${extra} khoảng nghỉ dư ở ĐẦU băng (directions).` : ''}` +
      `${mergedNote}` +
      ' HEAD_NOTE Vẫn nên nghe thử vài đoạn Part 3/4 để chắc.'
  } else {
    boundaries = [...silences]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, files.length - 1)
      .map((s) => s.end)
      .sort((a, b) => a - b)
    method = 'guessed'
    note =
      `Băng chỉ có ${silences.length} khoảng nghỉ, ÍT HƠN ${TOTAL_LISTENING_QUESTIONS} câu ` +
      `Listening nên không đếm ngược được.${mergedNote} Đã tạm lấy ${files.length - 1} khoảng ` +
      'lặng DÀI NHẤT — đây là PHỎNG ĐOÁN, phải xem lại từng mốc. Thử hạ ngưỡng dò khoảng lặng.'
  }

  /**
   * Bỏ trống → cắt từ CÂU 1. Directions đầu băng bị bỏ vì nó đã là file riêng ở phần
   * mở đầu (`_intro/directions.mp3`); giữ lại nữa là học sinh nghe hai lần.
   *
   * Tính SAU `boundaries` vì `firstFileStart` đọc nhịp từ chính chúng.
   */
  const startSeconds = Math.max(
    0,
    Math.min(
      startOverride ??
        (anchor
          ? firstFileStart(fineSilences, anchor.firstQuestionAt, anchor.usable[0].start)
          : 0),
      totalSeconds,
    ),
  )

  const headNote =
    startSeconds > 0
      ? `File 1 bắt đầu ở ${formatTimecode(startSeconds)} — ĐÃ BỎ phần đọc yêu cầu đầu băng ` +
        '(nó là file riêng ở phần mở đầu, giữ lại nữa là nghe hai lần).'
      : 'Không bỏ gì ở đầu băng — file 1 bắt đầu từ 0:00.'
  note = note.replace('HEAD_NOTE', headNote)

  const cues = files.map((file, i) => ({
    file,
    part: listening[i]?.part ?? 0,
    order: listening[i]?.order ?? i,
    startSeconds: i === 0 ? startSeconds : (boundaries[i - 1] ?? startSeconds),
    endSeconds: i === files.length - 1 ? totalSeconds : (boundaries[i] ?? totalSeconds),
  }))

  return {
    cues,
    method,
    note,
    startSeconds,
    pauseCount: anchor?.usable.length ?? silences.length,
    droppedHeadSeconds: startSeconds,
  }
}
