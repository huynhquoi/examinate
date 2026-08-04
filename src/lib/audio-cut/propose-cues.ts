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
}

/**
 * Đề xuất mốc cắt.
 *
 * ─── ĐƯỜNG CHÍNH: ĐẾM KHOẢNG NGHỈ ─────────────────────────────────────────
 *
 * Băng Listening có đúng 100 khoảng nghỉ trả lời — một cho mỗi câu. Nếu dò được đúng
 * 100 khoảng lặng thì biên là điều xác định, không phải phỏng đoán: khoảng nghỉ thứ
 * `k` là biên khi `k` là câu cuối của một group (xem `lastQuestionOfEachGroup`).
 *
 * Máy KHÔNG cần biết đang nói gì. Nó chỉ cần đếm.
 *
 * ─── ĐƯỜNG DỰ PHÒNG: 53 KHOẢNG LẶNG DÀI NHẤT ─────────────────────────────
 *
 * Dò ra số khác 100 nghĩa là ngưỡng chưa khớp băng này (nhạc nền, nhiễu, hoặc
 * directions có khoảng lặng dài). Khi đó KHÔNG giả vờ chắc chắn: rơi về phỏng đoán và
 * NÓI RA là phỏng đoán, để GV biết phải xem từng mốc.
 */
export function proposeCues(
  files: string[],
  groups: ListeningGroup[],
  silences: Silence[],
  totalSeconds: number,
): Proposal {
  if (files.length === 0) throw new CueSheetError('Không có file đích nào để cắt.')

  const lastOfGroup = lastQuestionOfEachGroup()
  let boundaries: number[]
  let method: Proposal['method']
  let note: string

  if (silences.length === TOTAL_LISTENING_QUESTIONS) {
    // Biên = cuối khoảng nghỉ sau câu cuối mỗi group. Bỏ số cuối (câu 100 = hết băng).
    boundaries = lastOfGroup.slice(0, -1).map((qNo) => silences[qNo - 1].end)
    method = 'counted'
    note =
      `Dò được đúng ${TOTAL_LISTENING_QUESTIONS} khoảng nghỉ = số câu Listening, nên mốc ` +
      'được SUY RA từ cấu trúc đề (biên = sau câu cuối mỗi nhóm), không phải phỏng đoán. ' +
      'Vẫn nên nghe thử vài đoạn Part 3/4 để chắc.'
  } else {
    boundaries = [...silences]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, files.length - 1)
      .map((s) => s.end)
      .sort((a, b) => a - b)
    method = 'guessed'
    note =
      `Dò được ${silences.length} khoảng lặng, KHÁC ${TOTAL_LISTENING_QUESTIONS} câu Listening ` +
      'nên không suy ra được biên từ cấu trúc. Đã tạm lấy ' +
      `${files.length - 1} khoảng lặng DÀI NHẤT — đây là PHỎNG ĐOÁN, phải xem lại từng mốc. ` +
      'Thử đổi --min-silence (mặc định 3s) cho khớp băng này rồi chạy lại.'
  }

  const listening = inPlayOrder(groups)

  const cues = files.map((file, i) => ({
    file,
    part: listening[i]?.part ?? 0,
    order: listening[i]?.order ?? i,
    startSeconds: i === 0 ? 0 : (boundaries[i - 1] ?? 0),
    endSeconds: i === files.length - 1 ? totalSeconds : (boundaries[i] ?? totalSeconds),
  }))

  return { cues, method, note }
}

