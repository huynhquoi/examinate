import { PART_SPEC, type PartNumber } from '../../../src/lib/toeic-constants.ts'

const SAMPLE_RATE = 8000

export type FakeTapeSpec = {
  questionSpeech: number
  passageSpeech: number
  answerPause: number
  leadInSpeech: number
  leadInPause: number
  leadInGap: number
  announcement: number
}

export const DEFAULT_TAPE: FakeTapeSpec = {
  questionSpeech: 3,
  passageSpeech: 6,
  answerPause: 5,
  leadInSpeech: 0,
  leadInPause: 0,
  leadInGap: 0,
  announcement: 0,
}

export const REALISTIC_TAPE: FakeTapeSpec = {
  ...DEFAULT_TAPE,
  leadInSpeech: 20,
  leadInPause: 4,
  leadInGap: 1.3,
  announcement: 1.6,
}

export type FakeTape = {
  wav: Uint8Array
  boundaries: number[]
  totalSeconds: number
  firstQuestionAt: number
}

export function buildFakeTape(spec: FakeTapeSpec = DEFAULT_TAPE): FakeTape {
  const pieces: { speech: boolean; seconds: number }[] = []
  const boundaries: number[] = []
  let t = 0
  const push = (speech: boolean, seconds: number) => {
    pieces.push({ speech, seconds })
    t += seconds
  }

  if (spec.leadInSpeech > 0) {
    push(true, spec.leadInSpeech)
    push(false, spec.leadInPause)
    push(true, spec.leadInSpeech)
    push(false, spec.leadInGap)
  }
  const firstQuestionAt = t

  for (const part of [1, 2, 3, 4] as PartNumber[]) {
    const s = PART_SPEC[part]
    const perGroup = s.perGroup ?? 1
    for (let g = 0; g < (s.groups ?? 0); g++) {
      if (perGroup > 1) push(true, spec.passageSpeech)
      for (let q = 0; q < perGroup; q++) {
        push(true, spec.questionSpeech)
        if (spec.announcement > 0 && perGroup === 1) {
          push(false, spec.answerPause)
          push(true, spec.announcement)
          push(false, spec.answerPause)
        } else {
          push(false, spec.answerPause)
        }
        if (q === perGroup - 1) boundaries.push(t)
      }
    }
  }
  push(true, 2)
  boundaries.pop()

  return { wav: renderWav(pieces), boundaries, totalSeconds: t, firstQuestionAt }
}

function renderWav(pieces: { speech: boolean; seconds: number }[]): Uint8Array {
  const total = pieces.reduce((n, p) => n + Math.round(p.seconds * SAMPLE_RATE), 0)
  const bytes = new Uint8Array(44 + total * 2)
  const view = new DataView(bytes.buffer)

  const ascii = (off: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[off + i] = text.charCodeAt(i)
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + total * 2, true)
  ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, total * 2, true)

  let i = 0
  for (const piece of pieces) {
    const n = Math.round(piece.seconds * SAMPLE_RATE)
    for (let k = 0; k < n; k++, i++) {
      const v = piece.speech ? Math.round(12000 * Math.sin((2 * Math.PI * 440 * k) / SAMPLE_RATE)) : 0
      view.setInt16(44 + i * 2, v, true)
    }
  }
  return bytes
}
