import { useState } from 'react'
import { daysFromToday, endOfDay, type AssignmentKind } from './assignment-status'
import { useAssignmentTargets, type AssignmentDetail, type NewAssignment } from './use-assignments'

const DEFAULT_WORDS = 20

// `from` prefills everything except the due date, which has to be chosen again.
export function useAssignmentForm(from?: AssignmentDetail) {
  const [kind, setKind] = useState<AssignmentKind>(from?.kind ?? 'exam')
  const [targetId, setTargetId] = useState(from?.target_id ?? '')
  const [parts, setParts] = useState<number[] | null>(from?.parts ?? null)
  const [typedWords, setWords] = useState<string | null>(null)
  const [due, setDue] = useState(() => (from ? '' : daysFromToday(7)))
  const targets = useAssignmentTargets()

  const options = (targets.data ?? []).filter((t) => t.kind === kind)
  // Looked up again: a refetch can drop a target that was hidden meanwhile.
  const target = options.find((t) => t.id === targetId)
  const maxWords = target?.word_count ?? undefined
  // The book may have shrunk since it was assigned.
  const copiedWords = from?.new_words ? String(Math.min(from.new_words, maxWords ?? from.new_words)) : ''
  const words = typedWords ?? copiedWords
  const dueAt = endOfDay(due)
  const newWords = kind === 'vocab_book' ? Number(words) : null
  const wordsValid = newWords === null || (Number.isInteger(newWords) && newWords >= 1 && newWords <= (maxWords ?? 0))
  const partsValid = kind !== 'exam' || parts === null || parts.length > 0

  const chooseKind = (next: AssignmentKind) => {
    setKind(next)
    setTargetId('')
  }
  const chooseTarget = (id: string) => {
    setTargetId(id)
    const count = options.find((t) => t.id === id)?.word_count
    if (count) setWords(String(Math.min(Number(words) || DEFAULT_WORDS, count)))
  }

  const content: Omit<NewAssignment, 'classIds'> | null =
    target !== undefined && dueAt !== null && wordsValid && partsValid
      ? { kind, targetId: target.id, parts: kind === 'exam' ? parts : null, newWords, dueAt }
      : null

  return {
    kind,
    chooseKind,
    targets,
    options,
    targetId,
    chooseTarget,
    // The copied content was hidden or removed since it was assigned.
    sourceGone: from !== undefined && targets.data !== undefined && targetId === from.target_id && target === undefined,
    parts,
    setParts,
    words,
    setWords,
    maxWords,
    hasTarget: target !== undefined,
    due,
    setDue,
    content,
  }
}
