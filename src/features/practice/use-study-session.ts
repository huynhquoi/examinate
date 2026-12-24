import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnswerMap, AnswerOption } from '@/features/exam/answer-storage'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { classifyStudyError, studyCheck, studyReset, studyStart } from './practice-study-api'
import type { StudyCheckResult, StudyLoadError, StudyStart, StudyTally } from './practice-study-types'
import { canCheck, isFinished, nextIndex, orderGroups, questionsOfGroup } from './study-session-logic'

type Load = { status: 'loading' } | { status: 'error'; error: StudyLoadError } | { status: 'ready'; data: StudyStart }

const CHECK_FAILED = 'Không kiểm tra được. Kết quả chọn của bạn vẫn còn, thử lại.'

export function useStudySession(identityToken: string, examId: string, parts: number[]) {
  const partsKey = parts.join(',')
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<AnswerMap>({})
  const [checked, setChecked] = useState<StudyCheckResult | null>(null)
  const [tally, setTally] = useState<StudyTally | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const guard = useSubmitGuard()
  const shownAtRef = useRef(Date.now())

  useEffect(() => {
    let cancelled = false
    setLoad({ status: 'loading' })
    setIndex(0)
    setAnswers({})
    setChecked(null)
    setTally(null)
    setCheckError(null)

    studyStart(identityToken, examId, partsKey.split(',').map(Number))
      .then((data) => {
        if (!cancelled) setLoad({ status: 'ready', data })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ status: 'error', error: classifyStudyError(err, 'Không tải được bài luyện tập. Thử lại.') })
      })

    return () => {
      cancelled = true
    }
  }, [identityToken, examId, partsKey, reloadKey])

  // The group-level timer restarts whenever a new group is shown.
  useEffect(() => {
    shownAtRef.current = Date.now()
  }, [index, load])

  const data = load.status === 'ready' ? load.data : null
  const groups = useMemo(() => orderGroups(data?.groups ?? []), [data])
  const group = groups[index] ?? null
  const questions = useMemo(() => (group && data ? questionsOfGroup(data.questions, group.id) : []), [group, data])
  const session = data?.session ?? null
  const currentTally = tally ?? (session ? { done: session.doneCount, total: session.totalCount, correct: 0 } : null)

  const select = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }, [])

  const check = useCallback(() => {
    if (!session || !group || checked || !canCheck(questions, answers)) return
    setCheckError(null)
    void guard.run(async () => {
      try {
        const elapsedSeconds = Math.max(0, Math.round((Date.now() - shownAtRef.current) / 1000))
        const result = await studyCheck(identityToken, examId, { sessionId: session.id, groupId: group.id, answers, elapsedSeconds })
        setChecked(result)
        setTally(result.session)
      } catch (err) {
        const error = classifyStudyError(err, CHECK_FAILED)
        if (error.kind === 'generic') setCheckError(error.message)
        else setLoad({ status: 'error', error })
      }
    })
  }, [session, group, checked, questions, answers, guard, identityToken, examId])

  const advance = useCallback(() => {
    setIndex((i) => nextIndex(i, groups.length))
    setAnswers({})
    setChecked(null)
    setCheckError(null)
  }, [groups.length])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  // Throws on failure so the confirm dialog can show the error in place.
  const reset = useCallback(async () => {
    await studyReset(identityToken, examId, partsKey.split(',').map(Number))
    reload()
  }, [identityToken, examId, partsKey, reload])

  return {
    load,
    group,
    questions,
    answers,
    checked,
    tally: currentTally,
    checkError,
    checking: guard.pending,
    isLast: index === groups.length - 1,
    finished: data !== null && (data.allDone || isFinished(index, groups.length)),
    select,
    check,
    advance,
    reload,
    reset,
  }
}
