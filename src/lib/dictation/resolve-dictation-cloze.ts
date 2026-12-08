import { buildCloze, DEFAULT_BLANK_RATE } from './blank-transcript.ts'
import { clozeToMarkedText, countMarks } from './marked-text.ts'
import { seededRng } from './seeded-rng.ts'

export type DictationBlankSource = 'teacher' | 'auto'

export type ResolvedDictationCloze = {
  markedText: string
  blankSource: DictationBlankSource
}

export function resolveMarkedText(args: {
  transcript: string
  template: string | null
  groupId: string
}): ResolvedDictationCloze {
  if (args.template !== null && countMarks(args.template) > 0) {
    return { markedText: args.template, blankSource: 'teacher' }
  }

  const cloze = buildCloze(args.transcript, {
    rate: DEFAULT_BLANK_RATE,
    rng: seededRng(args.groupId),
  })
  return { markedText: clozeToMarkedText(cloze), blankSource: 'auto' }
}
