import { lazy, Suspense, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import { TeacherToolsToggle } from '@/features/annotate/teacher-tools-toggle'
import { useTeacherToolkitAvailable } from '@/features/annotate/use-teacher-toolkit-available'
import { cn } from '@/lib/utils'
import { progressPercent } from '../study-session-logic'
import type { useStudySession } from '../use-study-session'
import { StudyCompleteView } from './study-complete-view'
import { StudyGroupStep } from './study-group-step'

// Loaded only when a teacher turns the toolkit on, so perfect-freehand and Tiptap stay out of the student bundle.
const AnnotationToolkit = lazy(() => import('@/features/annotate/annotation-toolkit'))
const TeacherNotebook = lazy(() => import('@/features/annotate/notebook/teacher-notebook'))

type Props = {
  examId: string
  parts: number[]
  s: ReturnType<typeof useStudySession>
}

export function StudySessionView({ examId, parts, s }: Props) {
  const { tally, group } = s
  const isTeacher = useTeacherToolkitAvailable()
  const [toolsOpen, setToolsOpen] = useState(false)
  const [toolsLoaded, setToolsLoaded] = useState(false)
  const [notebookOpen, setNotebookOpen] = useState(false)
  const [notebookLoaded, setNotebookLoaded] = useState(false)
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null)
  // Kept after the last group so the notebook, and any unsaved text, outlives the completion screen.
  const [step, setStep] = useState<{ group: NonNullable<typeof group>; questions: typeof s.questions } | null>(null)
  if (group !== null && step?.group !== group) setStep({ group, questions: s.questions })
  const percent = tally ? progressPercent(tally.done, tally.total) : 0

  useEffect(() => {
    // The app shell's <main> is the scroll container; the window itself never scrolls.
    document.querySelector('main')?.scrollTo(0, 0)
  }, [group?.id])

  if (s.load.status === 'loading') {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-40 flex-1 space-y-1">
          <h1 className="font-bold">Luyện tập · Part {parts.join(', ')}</h1>
          {tally && (
            <div className="flex items-center gap-3">
              <div
                role="progressbar"
                aria-label="Tiến độ luyện tập"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="bg-muted h-2 max-w-xs flex-1 overflow-hidden rounded-full"
              >
                <div className="bg-primary-ink h-full" style={{ width: `${percent}%` }} />
              </div>
              <span className="text-muted-foreground text-xs tabular-nums">
                {tally.done}/{tally.total} câu
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isTeacher && (
            <TeacherToolsToggle
              open={toolsOpen}
              onToggle={() => {
                setToolsOpen((v) => !v)
                setToolsLoaded(true)
              }}
            />
          )}
          <Link to={`/practice/${examId}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Về trang đề
          </Link>
        </div>
      </div>

      <div className={cn(notebookOpen && 'xl:grid xl:grid-cols-[minmax(0,1fr)_33.333vw] xl:gap-4')}>
        {s.finished || group === null ? (
          <StudyCompleteView examId={examId} parts={parts} tally={tally} onReset={s.reset} onContinue={s.reload} />
        ) : (
          <div className="relative">
            <StudyGroupStep
              examId={examId}
              group={group}
              questions={s.questions}
              answers={s.answers}
              checked={s.checked}
              checkError={s.checkError}
              checking={s.checking}
              isLast={s.isLast}
              onSelect={s.select}
              onCheck={s.check}
              onSkip={s.advance}
              onNext={s.advance}
              toolbarSlotRef={setToolbarSlot}
            />
            {toolsLoaded && (
              <Suspense fallback={null}>
                <AnnotationToolkit
                  groupId={group.id}
                  toolbarSlot={toolbarSlot}
                  open={toolsOpen}
                  onClose={() => setToolsOpen(false)}
                  notebookOpen={notebookOpen}
                  onToggleNotebook={() => {
                    setNotebookOpen((v) => !v)
                    setNotebookLoaded(true)
                  }}
                />
              </Suspense>
            )}
          </div>
        )}
        {notebookLoaded && step && (
          <Suspense fallback={null}>
            <TeacherNotebook
              examId={examId}
              group={step.group}
              questions={step.questions}
              open={notebookOpen}
              onClose={() => setNotebookOpen(false)}
            />
          </Suspense>
        )}
      </div>
    </div>
  )
}
