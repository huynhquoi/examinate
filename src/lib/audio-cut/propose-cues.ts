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

export const FINE_SILENCE_SECONDS = 1.2

function inPlayOrder(groups: ListeningGroup[]): ListeningGroup[] {
  return groups
    .filter((g) => g.part !== null && LISTENING_PARTS.includes(g.part as PartNumber))
    .sort((a, b) => (a.part! - b.part!) || (a.order ?? 0) - (b.order ?? 0))
}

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
  method: 'counted' | 'guessed'
  note: string
  startSeconds: number
  pauseCount: number
  droppedHeadSeconds: number
}

function trimToRealPauses(silences: Silence[]): {
  usable: Silence[]
  firstQuestionAt: number
  headDropped: number
  tailDropped: number
} | null {
  if (silences.length < TOTAL_LISTENING_QUESTIONS) return null
  let lo = 0
  let hi = silences.length - 1
  for (let excess = silences.length - TOTAL_LISTENING_QUESTIONS; excess > 0; excess--) {
    if (silences[hi].duration < silences[lo].duration) hi--
    else lo++
  }
  return {
    usable: silences.slice(lo, hi + 1),
    firstQuestionAt: lo > 0 ? silences[lo - 1].end : 0,
    headDropped: lo,
    tailDropped: silences.length - 1 - hi,
  }
}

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

export function proposeCues(
  files: string[],
  groups: ListeningGroup[],
  rawSilences: Silence[],
  totalSeconds: number,
  startOverride?: number,
  fineSilences: Silence[] = [],
): Proposal {
  if (files.length === 0) throw new CueSheetError('Không có file đích nào để cắt.')

  const silences = mergeSplitSilences(rawSilences)
  const merged = rawSilences.length - silences.length

  const anchor = trimToRealPauses(silences)
  const lastOfGroup = lastQuestionOfEachGroup()
  const listening = inPlayOrder(groups)
  let boundaries: number[]
  let method: Proposal['method']
  let note: string

  const mergedNote =
    merged > 0 ? ` Đã gộp ${merged} khoảng nghỉ bị mẩu xướng số chẻ đôi.` : ''

  if (anchor) {
    const { usable, headDropped, tailDropped } = anchor
    boundaries = lastOfGroup.slice(0, -1).map((qNo) => usable[qNo - 1].end)
    method = 'counted'
    const tailNote =
      tailDropped > 0
        ? ` Bỏ ${tailDropped} khoảng lặng NGẮN BẤT THƯỜNG ở CUỐI băng (lời kết / đệm cuối ` +
          'file — không khớp độ dài khoảng nghỉ thật, không phải câu 100).'
        : ''
    note =
      `Lấy đúng ${TOTAL_LISTENING_QUESTIONS} khoảng nghỉ = số câu Listening, nên mốc được SUY RA ` +
      'từ cấu trúc đề (biên = sau câu cuối mỗi nhóm), không phải phỏng đoán.' +
      `${headDropped > 0 ? ` Bỏ ${headDropped} khoảng nghỉ dư ở ĐẦU băng (directions).` : ''}` +
      `${tailNote}` +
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
