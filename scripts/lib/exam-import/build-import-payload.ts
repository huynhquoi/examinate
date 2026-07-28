/**
 * Dựng payload cho hàm plpgsql `import_exam` từ workbook ĐÃ validate.
 *
 * Chỉ gọi sau khi `validateExam` trả về 0 lỗi — hàm này giả định mọi bất biến
 * đã đúng (số câu đủ, part khớp, audio mỗi part một file) và sẽ throw nếu không.
 */
import { join } from 'node:path'
import {
  DURATION_LISTENING_SECONDS,
  DURATION_READING_SECONDS,
  LISTENING_PARTS,
  partForQuestionNo,
} from '../../../src/lib/toeic-constants.ts'
import type { ExamImportPayload, ParsedWorkbook } from './exam-import-types.ts'
import { probeAudioDurationSeconds } from './probe-audio-duration.ts'

export class PayloadBuildError extends Error {}

export type BuildPayloadOptions = {
  title: string
  mediaDir: string
  /** tên file trong Excel → đường dẫn trong bucket */
  pathByFileName: Map<string, string>
}

export function buildImportPayload(
  wb: ParsedWorkbook,
  { title, mediaDir, pathByFileName }: BuildPayloadOptions,
): ExamImportPayload {
  const resolve = (fileName: string): string => {
    const path = pathByFileName.get(fileName)
    if (!path) throw new PayloadBuildError(`Chưa upload "${fileName}" — thiếu trong pathByFileName`)
    return path
  }

  // ── Audio: đúng 1 file mỗi Listening part (validator đã bảo đảm) ──────────
  const audio_parts: ExamImportPayload['audio_parts'] = []
  for (const part of LISTENING_PARTS) {
    const files = new Set(
      wb.groups.filter((g) => g.part === part && g.audioFile !== null).map((g) => g.audioFile as string),
    )
    if (files.size !== 1) {
      throw new PayloadBuildError(
        `Part ${part} phải có đúng 1 file audio, tìm thấy ${files.size}. ` +
          'Đáng ra validateExam đã chặn — có phải đã bỏ qua bước validate?',
      )
    }
    const fileName = [...files][0]
    audio_parts.push({
      part,
      audio_url: resolve(fileName),
      duration_seconds: probeAudioDurationSeconds(join(mediaDir, fileName)),
    })
  }

  // ── Groups ────────────────────────────────────────────────────────────────
  const groups = wb.groups.map((g) => {
    if (g.part === null || g.order === null) {
      throw new PayloadBuildError(`Group "${g.groupKey}" thiếu part hoặc order (dòng ${g.excelRow})`)
    }
    return {
      group_key: g.groupKey,
      part: g.part,
      order_index: g.order,
      image_url: g.imageFile !== null ? resolve(g.imageFile) : null,
      // Gộp ở đây, không gộp ở parser: validator cần thấy khoảng trống để bắt
      // lỗi nhập lệch ô. Tới bước này thì mảng đặc mới là dạng đúng cho jsonb.
      passages: g.passageCells.filter((p): p is string => p !== null),
      transcript: g.transcript,
    }
  })

  // ── Questions ─────────────────────────────────────────────────────────────
  const questions = wb.questions.map((q) => {
    if (q.questionNo === null || q.answer === null) {
      throw new PayloadBuildError(`Câu ở dòng ${q.excelRow} thiếu question_no hoặc answer`)
    }
    const part = partForQuestionNo(q.questionNo)
    if (part === null) {
      throw new PayloadBuildError(`question_no ${q.questionNo} ngoài dải 1–200 (dòng ${q.excelRow})`)
    }
    return {
      group_key: q.groupKey,
      question_no: q.questionNo,
      // Suy ra từ question_no, KHÔNG lấy cột `part` do người nhập khai.
      part,
      question_text: q.questionText,
      option_a: q.optA,
      option_b: q.optB,
      option_c: q.optC,
      option_d: q.optD,
      correct_answer: q.answer,
      explanation: q.explanation,
    }
  })

  return {
    title,
    duration_listening: DURATION_LISTENING_SECONDS,
    duration_reading: DURATION_READING_SECONDS,
    audio_parts,
    groups,
    questions,
  }
}

/** Mọi tên file media được tham chiếu, không trùng. */
export function collectMediaFileNames(wb: ParsedWorkbook): string[] {
  const names = new Set<string>()
  for (const g of wb.groups) {
    if (g.audioFile !== null) names.add(g.audioFile)
    if (g.imageFile !== null) names.add(g.imageFile)
  }
  return [...names]
}
