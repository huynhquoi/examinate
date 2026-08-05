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
 * Mốc câu 1 — suy từ NHỊP của chính băng, không từ một ngưỡng dò nào.
 *
 * ─── VÌ SAO `anchorFromEnd` MỘT MÌNH CHƯA ĐỦ ──────────────────────────────
 *
 * Nó cho mốc "hết khoảng nghỉ dài cuối cùng trước câu 1" — trên băng thật là 1:05.7,
 * hết phần nghỉ ví dụ của general directions. Nhưng SAU đó vẫn còn ~30s đọc "Part 1
 * Directions" rồi mới tới câu 1, và khe hở giữa chúng chỉ ~1.6s — dưới ngưỡng dò 3s
 * nên không thấy. Đo được: file 1 ra 58.7s trong khi 5 file Part 1 còn lại là
 * 27.6–34.1s.
 *
 * ─── BĂNG TỰ NÓI FILE 1 NÊN DÀI BAO NHIÊU ─────────────────────────────────
 *
 * Các câu cùng part có cùng cấu trúc, nên độ dài các file ANH EM là thước đo sẵn có:
 * `boundaries[0] − (file cùng part DÀI NHẤT)`. Không cần dò lại ở ngưỡng khác, không
 * cần hằng số nào.
 *
 * Kiểm chéo trên `Test_01.mp3`: cách này ra ~90s; lấy trung vị ra 95.8s — trùng đúng
 * cuối một khoảng lặng dò được ở ngưỡng 1s (94.2→95.8). Hai đường độc lập gặp nhau.
 *
 * ─── LẤY DÀI NHẤT, KHÔNG LẤY TRUNG VỊ ──────────────────────────────────────
 *
 * Hai chiều sai KHÔNG cân nhau:
 *   · sớm quá → file 1 ôm thêm ít giây directions. Vô hại, học sinh nghe thừa.
 *   · muộn quá → CẮT MẤT đầu câu 1. Học sinh mất chữ đầu, giữa bài thi.
 * Nên lấy file anh em DÀI NHẤT: bảo đảm không bao giờ cắt vào câu 1.
 *
 * Không bao giờ trả mốc SỚM hơn `safeAnchor` — quá mốc đó là ôm lại cả phần nghỉ ví dụ.
 */
function firstFileStart(
  boundaries: number[],
  listening: ListeningGroup[],
  safeAnchor: number,
): number {
  const firstPart = listening[0]?.part
  const siblings: number[] = []
  for (let i = 1; i < boundaries.length; i++) {
    if (listening[i]?.part !== firstPart) break
    siblings.push(boundaries[i] - boundaries[i - 1])
  }
  // Dưới 2 file anh em thì không có nhịp nào để đọc — giữ mốc an toàn.
  if (siblings.length < 2) return safeAnchor
  return Math.max(safeAnchor, boundaries[0] - Math.max(...siblings))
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
      startOverride ?? (anchor ? firstFileStart(boundaries, listening, anchor.firstQuestionAt) : 0),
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
