import { useState } from 'react'
import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { buildPracticeDoSearch } from '../practice-step-params'
import type { PracticeExamCard } from '../practice-types'
import { ExamTestModeTab } from './exam-test-mode-tab'
import { StudyModeTab } from './study-mode-tab'

export type ModeTab = 'test' | 'study'

const TABS: { id: ModeTab; label: string }[] = [
  { id: 'test', label: 'Luyện thi' },
  { id: 'study', label: 'Luyện tập' },
]

type Props = {
  exam: PracticeExamCard
  initialTab: ModeTab
  onClose: () => void
}

// Mounted only while open (keyed by the caller), so selection/tab state resets per opening.
export function ExamModeDialog({ exam, initialTab, onClose }: Props) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<ModeTab>(initialTab)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const base = `/practice/${exam.id}`

  return (
    <Dialog.Root open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content className="border-border bg-background fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-3xl border shadow-lg outline-none">
          <div className="flex items-start justify-between gap-3 p-5 pb-3">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-bold">Chọn chế độ</Dialog.Title>
              <Dialog.Description className="text-muted-foreground line-clamp-2 text-sm wrap-break-word">
                {exam.title}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="text-muted-foreground hover:bg-muted flex size-8 shrink-0 items-center justify-center rounded-full pointer-coarse:size-11"
            >
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          </div>

          <div role="tablist" aria-label="Chế độ" className="bg-muted mx-5 grid grid-cols-2 gap-1 rounded-xl p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors pointer-coarse:min-h-11',
                  tab === t.id ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-5">
            {tab === 'test' ? (
              <ExamTestModeTab
                exam={exam}
                selected={selected}
                onSelectedChange={setSelected}
                onStartFull={() => navigate(`${base}/do${buildPracticeDoSearch(null, null)}`)}
                onStartParts={(parts) => navigate(`${base}/setup?parts=${parts.join(',')}`)}
              />
            ) : (
              <StudyModeTab
                exam={exam}
                selected={selected}
                onSelectedChange={setSelected}
                onStart={(parts) => navigate(`${base}/study?parts=${parts.join(',')}`)}
              />
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
