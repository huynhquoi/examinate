import { templateMatchesTranscript } from '../../../src/lib/dictation/marked-text.ts'
import type {
  DbQuestion,
  GroupPair,
  GroupWrite,
  MatchedPairs,
  QuestionPair,
  QuestionWrite,
  TranscriptEffect,
  UpdatePlan,
} from './xlsx-update-types.ts'
import { excerpt, normalizeText, sameText } from './xlsx-update-text.ts'

export { excerpt, hashUpdatePlan } from './xlsx-update-text.ts'

const OPTION_FIELDS = [
  ['option_a', 'optA'],
  ['option_b', 'optB'],
  ['option_c', 'optC'],
  ['option_d', 'optD'],
] as const

const MAX_EXPLANATION_EXAMPLES = 3

const questionWrite = ({ file }: QuestionPair): QuestionWrite => ({
  id: '',
  question_text: file.questionText,
  option_a: file.optA,
  option_b: file.optB,
  option_c: file.optC,
  option_d: file.optD,
  correct_answer: file.answer as string,
  explanation: file.explanation,
})

const dbQuestionWrite = (q: DbQuestion): QuestionWrite => ({
  id: q.id,
  question_text: q.question_text,
  option_a: q.option_a,
  option_b: q.option_b,
  option_c: q.option_c,
  option_d: q.option_d,
  correct_answer: q.correct_answer,
  explanation: q.explanation,
})

const groupLabel = (g: GroupPair): string =>
  `Part ${g.db.part} · câu ${g.qFrom === g.qTo ? g.qFrom : `${g.qFrom}–${g.qTo}`}`

function transcriptEffect(pair: GroupPair, after: string | null): TranscriptEffect {
  if (normalizeText(after) === '') return 'removed'
  const template = pair.db.dictation_template
  if (template === null || template.trim() === '') return 'auto'
  return templateMatchesTranscript(template, after as string) ? 'template-kept' : 'template-drift'
}

export function planUpdate(pairs: MatchedPairs): UpdatePlan {
  const plan: UpdatePlan = {
    groups: [],
    questions: [],
    oldGroups: [],
    oldQuestions: [],
    counts: {
      questionText: 0,
      options: 0,
      correctAnswer: 0,
      explanation: { changed: 0, cleared: 0 },
      passages: 0,
      transcript: { changed: 0, cleared: 0 },
    },
    explanationExamples: [],
    contentChanges: [],
    answerChanges: [],
    transcriptChanges: [],
  }
  // Sort key keeps questions and passage groups interleaved in exam order.
  const content: { at: number; change: UpdatePlan['contentChanges'][number] }[] = []
  const { counts } = plan

  for (const pair of [...pairs.questions].sort((a, b) => a.db.question_no - b.db.question_no)) {
    const { db, file } = pair
    const no = db.question_no
    let dirty = false

    if (!sameText(db.question_text, file.questionText)) {
      dirty = true
      counts.questionText++
      content.push({
        at: no,
        change: { label: `Câu ${no}`, field: 'question_text', ...excerpt(db.question_text, file.questionText) },
      })
    }

    let optionsChanged = false
    for (const [dbKey, fileKey] of OPTION_FIELDS) {
      if (sameText(db[dbKey], file[fileKey])) continue
      dirty = optionsChanged = true
      content.push({ at: no, change: { label: `Câu ${no}`, field: dbKey, ...excerpt(db[dbKey], file[fileKey]) } })
    }
    if (optionsChanged) counts.options++

    if (db.correct_answer !== file.answer) {
      dirty = true
      counts.correctAnswer++
      plan.answerChanges.push({ questionNo: no, before: db.correct_answer, after: file.answer as string })
    }

    if (!sameText(db.explanation, file.explanation)) {
      dirty = true
      counts.explanation.changed++
      if (normalizeText(file.explanation) === '') counts.explanation.cleared++
      if (plan.explanationExamples.length < MAX_EXPLANATION_EXAMPLES) {
        plan.explanationExamples.push({ questionNo: no, ...excerpt(db.explanation, file.explanation) })
      }
    }

    if (dirty) {
      plan.questions.push({ ...questionWrite(pair), id: db.id })
      plan.oldQuestions.push(dbQuestionWrite(db))
    }
  }

  for (const pair of [...pairs.groups].sort((a, b) => a.qFrom - b.qFrom)) {
    const { db, file } = pair
    const label = groupLabel(pair)
    const filePassages = file.passageCells.filter((p): p is string => p !== null)
    let dirty = false

    const slots = Math.max(db.passages.length, filePassages.length)
    let passagesChanged = false
    for (let i = 0; i < slots; i++) {
      if (sameText(db.passages[i], filePassages[i])) continue
      dirty = passagesChanged = true
      content.push({
        at: pair.qFrom,
        change: { label, field: `passage_${i + 1}`, ...excerpt(db.passages[i] ?? null, filePassages[i] ?? null) },
      })
    }
    if (passagesChanged) counts.passages++

    if (!sameText(db.transcript, file.transcript)) {
      dirty = true
      counts.transcript.changed++
      if (normalizeText(file.transcript) === '') counts.transcript.cleared++
      plan.transcriptChanges.push({
        label,
        effect: transcriptEffect(pair, file.transcript),
        ...excerpt(db.transcript, file.transcript),
      })
    }

    if (dirty) {
      plan.groups.push({ id: db.id, passages: filePassages, transcript: file.transcript } satisfies GroupWrite)
      plan.oldGroups.push({ id: db.id, passages: db.passages, transcript: db.transcript })
    }
  }

  plan.contentChanges = content.sort((a, b) => a.at - b.at).map((c) => c.change)
  return plan
}
