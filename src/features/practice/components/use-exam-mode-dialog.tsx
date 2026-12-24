import { useState, type ReactNode } from 'react'
import type { PracticeExamCard } from '../practice-types'
import { ExamModeDialog, type ModeTab } from './exam-mode-dialog'

type Open = { exam: PracticeExamCard; tab: ModeTab }

export function useExamModeDialog(): {
  openMode: (exam: PracticeExamCard, tab: ModeTab) => void
  modeDialog: ReactNode
} {
  const [open, setOpen] = useState<Open | null>(null)

  return {
    openMode: (exam, tab) => setOpen({ exam, tab }),
    modeDialog: open && (
      <ExamModeDialog key={`${open.exam.id}-${open.tab}`} exam={open.exam} initialTab={open.tab} onClose={() => setOpen(null)} />
    ),
  }
}
