import {
  DURATION_LISTENING_SECONDS,
  DURATION_READING_SECONDS,
  partForQuestionNo,
} from '../../../src/lib/toeic-constants.ts'
import type { ExamImportPayload, ParsedWorkbook } from './exam-import-types.ts'

export class PayloadBuildError extends Error {}

export type BuildPayloadOptions = {
  title: string
  pathByFileName: Map<string, string>
  audioDurationSeconds: (fileName: string) => number
}

export function buildImportPayload(
  wb: ParsedWorkbook,
  { title, pathByFileName, audioDurationSeconds }: BuildPayloadOptions,
): ExamImportPayload {
  const resolve = (fileName: string): string => {
    const path = pathByFileName.get(fileName)
    if (!path) throw new PayloadBuildError(`Chưa upload "${fileName}" — thiếu trong pathByFileName`)
    return path
  }

  const groups = wb.groups.map((g) => {
    if (g.part === null || g.order === null) {
      throw new PayloadBuildError(`Group "${g.groupKey}" thiếu part hoặc order (dòng ${g.excelRow})`)
    }
    return {
      group_key: g.groupKey,
      part: g.part,
      order_index: g.order,
      image_url: g.imageFile !== null ? resolve(g.imageFile) : null,
      audio_url: g.audioFile !== null ? resolve(g.audioFile) : null,
      audio_duration_seconds:
        g.audioFile !== null ? audioDurationSeconds(g.audioFile) : null,
      passages: g.passageCells.filter((p): p is string => p !== null),
      transcript: g.transcript,
    }
  })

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
    groups,
    questions,
  }
}

export function collectMediaFileNames(wb: ParsedWorkbook): string[] {
  const names = new Set<string>()
  for (const g of wb.groups) {
    if (g.audioFile !== null) names.add(g.audioFile)
    if (g.imageFile !== null) names.add(g.imageFile)
  }
  return [...names]
}
