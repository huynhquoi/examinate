export type PartNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7

export type PartSpec = {
  from: number
  to: number
  count: number
  options: 3 | 4
  groups: number | null
  perGroup: number | null
  needsAudio: boolean
  needsImage: boolean
}

export const PART_SPEC: Record<PartNumber, PartSpec> = {
  1: { from: 1,   to: 6,   count: 6,  options: 4, groups: 6,    perGroup: 1,    needsAudio: true,  needsImage: true  },
  2: { from: 7,   to: 31,  count: 25, options: 3, groups: 25,   perGroup: 1,    needsAudio: true,  needsImage: false },
  3: { from: 32,  to: 70,  count: 39, options: 4, groups: 13,   perGroup: 3,    needsAudio: true,  needsImage: false },
  4: { from: 71,  to: 100, count: 30, options: 4, groups: 10,   perGroup: 3,    needsAudio: true,  needsImage: false },
  5: { from: 101, to: 130, count: 30, options: 4, groups: 30,   perGroup: 1,    needsAudio: false, needsImage: false },
  6: { from: 131, to: 146, count: 16, options: 4, groups: 4,    perGroup: 4,    needsAudio: false, needsImage: false },
  7: { from: 147, to: 200, count: 54, options: 4, groups: null, perGroup: null, needsAudio: false, needsImage: false },
}

export const PART_NUMBERS: PartNumber[] = [1, 2, 3, 4, 5, 6, 7]

export const TOTAL_QUESTIONS = 200
export const LISTENING_PARTS: PartNumber[] = [1, 2, 3, 4]
export const READING_PARTS: PartNumber[] = [5, 6, 7]

export const LAST_LISTENING_QUESTION_NO = 100

export const DURATION_LISTENING_SECONDS = 2700
export const DURATION_READING_SECONDS = 4500

// One continuous 120-minute clock for the full test, not separate listening/reading deadlines.
export const FULL_TEST_SECONDS = DURATION_LISTENING_SECONDS + DURATION_READING_SECONDS

export function partForQuestionNo(questionNo: number): PartNumber | null {
  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    if (questionNo >= spec.from && questionNo <= spec.to) return part
  }
  return null
}

export function validAnswersForPart(part: PartNumber): readonly string[] {
  return PART_SPEC[part].options === 3 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']
}

export function isPartNumber(value: unknown): value is PartNumber {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7
}
