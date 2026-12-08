import { PART_NUMBERS, PART_SPEC } from '../../../src/lib/toeic-constants.ts'
import type { GroupRow, ParsedWorkbook, QuestionRow } from './exam-import-types.ts'

const PART7_GROUP_SIZES = [2, 3, 4, 2, 3, 4, 5, 5, 4, 3, 2, 4, 5, 4, 4]

export type Fixture = ParsedWorkbook & {
  mediaFiles: string[]
}

export function buildValidExamFixture(): Fixture {
  const groups: GroupRow[] = []
  const questions: QuestionRow[] = []
  const mediaFiles = new Set<string>()

  let groupsRow = 2
  let questionsRow = 2
  let keyCounter = 0

  const nextKey = () => `G${String(++keyCounter).padStart(3, '0')}`

  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    const sizes =
      part === 7 ? PART7_GROUP_SIZES : Array(spec.groups as number).fill(spec.perGroup as number)

    let questionNo = spec.from
    let orderIndex = 0

    for (const size of sizes) {
      const key = nextKey()
      const audioFile = spec.needsAudio ? `p${part}-q${questionNo}.mp3` : null
      const imageFile = spec.needsImage ? `q${questionNo}.png` : null
      if (audioFile) mediaFiles.add(audioFile)
      if (imageFile) mediaFiles.add(imageFile)

      const passageCells: (string | null)[] =
        part === 6 || part === 7 ? [`Passage của ${key}`, null, null] : [null, null, null]

      groups.push({
        excelRow: groupsRow++,
        groupKey: key,
        part,
        order: orderIndex++,
        audioFile,
        imageFile,
        passageCells,
        transcript: spec.needsAudio ? `Transcript của ${key}` : null,
      })

      for (let i = 0; i < size; i++) {
        const answer = ['A', 'B', 'C'][questionNo % 3]
        const hasText = part >= 3
        questions.push({
          excelRow: questionsRow++,
          groupKey: key,
          questionNo,
          questionText: hasText ? `Câu ${questionNo}?` : null,
          optA: hasText ? 'A' : null,
          optB: hasText ? 'B' : null,
          optC: hasText ? 'C' : null,
          optD: hasText && spec.options === 4 ? 'D' : null,
          answer,
          answerCheck: answer,
          explanation: `Giải thích câu ${questionNo}`,
          })
        questionNo++
      }
    }
  }

  return { groups, questions, mediaFiles: [...mediaFiles] }
}
