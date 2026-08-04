/**
 * Kiểm file mốc cắt TRƯỚC khi cắt. HÀM THUẦN.
 *
 * Cắt là việc tốn thời gian và ghi ra 54 file; sai một mốc thì phải làm lại từ đầu.
 * Quan trọng hơn: một mốc lệch ở Part 3 làm mọi câu sau đó lệch theo, âm thầm, cho
 * tới khi học sinh thi thật (§6). Bắt ở đây, kèm số dòng.
 */
import { EXPECTED_SEGMENTS, formatTimecode, type CueRow } from './cue-sheet.ts'

/** Sai lệch cho phép khi so hai mốc liền nhau — làm tròn 0.1s ở file TSV. */
const JOIN_TOLERANCE_SECONDS = 0.15

/** Đoạn ngắn hơn/dài hơn mức này gần như chắc chắn là mốc nhập sai. */
const MIN_SEGMENT_SECONDS = 2
const MAX_SEGMENT_SECONDS = 600

export type CueIssue = { row: number | null; message: string }

export function validateCueSheet(
  cues: CueRow[],
  expectedFiles: string[],
  sourceSeconds: number,
): CueIssue[] {
  const issues: CueIssue[] = []
  const at = (i: number) => i + 2 // +1 header, +1 người đếm từ 1

  if (cues.length !== EXPECTED_SEGMENTS) {
    issues.push({
      row: null,
      message: `Có ${cues.length} dòng, cần đúng ${EXPECTED_SEGMENTS} (Part 1: 6 · Part 2: 25 · Part 3: 13 · Part 4: 10)`,
    })
  }

  // Tên file phải khớp ĐÚNG cột audio_file trong Excel, đúng thứ tự phát. Lệch tên
  // nghĩa là import sẽ báo "file không tồn tại" — bắt ở đây rẻ hơn nhiều.
  const seen = new Set<string>()
  cues.forEach((c, i) => {
    if (seen.has(c.file)) issues.push({ row: at(i), message: `tên file trùng: "${c.file}"` })
    seen.add(c.file)
    const want = expectedFiles[i]
    if (want !== undefined && c.file !== want) {
      issues.push({ row: at(i), message: `tên file lệch Excel: có "${c.file}", Excel khai "${want}"` })
    }
  })

  cues.forEach((c, i) => {
    const len = c.endSeconds - c.startSeconds
    if (!(c.endSeconds > c.startSeconds)) {
      issues.push({
        row: at(i),
        message: `ket_thuc (${formatTimecode(c.endSeconds)}) phải LỚN HƠN bat_dau (${formatTimecode(c.startSeconds)})`,
      })
      return
    }
    if (len < MIN_SEGMENT_SECONDS) {
      issues.push({ row: at(i), message: `đoạn chỉ ${len.toFixed(1)}s — ngắn bất thường, nhập sai mốc?` })
    }
    if (len > MAX_SEGMENT_SECONDS) {
      issues.push({ row: at(i), message: `đoạn dài ${formatTimecode(len)} — dài bất thường, thiếu một mốc?` })
    }
    if (c.endSeconds > sourceSeconds + JOIN_TOLERANCE_SECONDS) {
      issues.push({
        row: at(i),
        message: `ket_thuc ${formatTimecode(c.endSeconds)} vượt quá độ dài file gốc (${formatTimecode(sourceSeconds)})`,
      })
    }
  })

  /**
   * Hai đoạn liền nhau phải KHÍT: `end` của đoạn trước = `start` của đoạn sau.
   *
   * Hở ra nghĩa là một khúc băng không nằm trong file nào — mất luôn phần đó khi thi.
   * Trùng lên nhau nghĩa là học sinh nghe lại một đoạn hai lần. Cả hai đều là lỗi
   * nhập, không phải lựa chọn.
   */
  for (let i = 1; i < cues.length; i++) {
    const gap = cues[i].startSeconds - cues[i - 1].endSeconds
    if (Math.abs(gap) <= JOIN_TOLERANCE_SECONDS) continue
    issues.push({
      row: at(i),
      message:
        gap > 0
          ? `HỞ ${gap.toFixed(1)}s so với đoạn trên (${formatTimecode(cues[i - 1].endSeconds)} → ${formatTimecode(cues[i].startSeconds)}) — khúc băng này sẽ mất`
          : `TRÙNG ${(-gap).toFixed(1)}s với đoạn trên — học sinh sẽ nghe lại đoạn đó`,
    })
  }

  return issues
}

export function formatCueIssues(issues: CueIssue[], limit = 30): string {
  const shown = issues.slice(0, limit).map((i) => (i.row === null ? `  ${i.message}` : `  dòng ${i.row}: ${i.message}`))
  if (issues.length > limit) shown.push(`  … và ${issues.length - limit} lỗi nữa`)
  return shown.join('\n')
}
