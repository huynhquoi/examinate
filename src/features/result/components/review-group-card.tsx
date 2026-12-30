import { ListeningPlayer } from '@/components/listening-player/listening-player'
import { MediaImage, MediaScrollPanel } from '@/components/media-scroll-panel'
import { mediaUrl } from '@/features/exam/exam-api'
import { vocabZoneProps } from '@/features/vocab/capture/vocab-zone'
import type { ReviewGroup, ReviewQuestion } from '../result-types'
import { mergeGroupVocab, mergePassageTranslations, parseExplanation } from '../explanation-parse'
import { TranslationBlock } from './explanation-blocks'
import { GroupVocabBox } from './group-vocab-box'
import { QuestionCard } from './review-question-card'

type Props = {
  group: ReviewGroup
  items: ReviewQuestion[]
  registerRef: (questionNo: number, el: HTMLElement | null) => void
  mode?: 'review' | 'answer-key'
  examId?: string
  // One column at every width, for narrow containers such as a side sheet.
  stacked?: boolean
}

export function ReviewGroupCard({ group, items, registerRef, mode = 'review', examId, stacked = false }: Props) {
  const hasContext = group.image_path !== null || group.passages.length > 0
  const parsed = items.map((q) => parseExplanation(q.explanation))
  const passageTranslations = mergePassageTranslations(parsed.map((p) => p.passageTranslations))
  const vocab = mergeGroupVocab(items.map((q, i) => ({ questionId: q.id, vocab: parsed[i].vocab })))
  const canSave = examId !== undefined
  const zone = vocabZoneProps(examId ? { kind: 'practice', examId, groupId: group.id } : null)

  const material = (
    <>
      {group.image_path !== null && (
        <MediaImage src={mediaUrl(group.image_path)} alt={`Hình Part ${group.part}`} loading="lazy" />
      )}

      {group.audio_path !== null && (
        <ListeningPlayer
          src={mediaUrl(group.audio_path)}
          preload="none"
          durationHint={group.audio_duration_seconds ?? undefined}
        />
      )}

      {group.passages.map((text, i) => (
        <p
          key={i}
          className="bg-muted/40 border-border rounded-lg border p-3 text-sm leading-relaxed whitespace-pre-wrap"
        >
          {text}
        </p>
      ))}

      {group.transcript !== null && (
        <details className="border-border rounded-lg border">
          <summary className="hover:bg-accent/50 cursor-pointer p-3 text-sm font-medium">
            Lời thoại (transcript)
          </summary>
          <p className="bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre-wrap">
            {group.transcript}
          </p>
        </details>
      )}

      <TranslationBlock items={passageTranslations.map((t) => ({ label: t.label, text: t.text }))} />
    </>
  )

  const vocabBox = <GroupVocabBox entries={vocab} examId={examId ?? ''} groupId={group.id} canSave={canSave} />

  const questionList = items.map((q, i) => (
    <div
      key={q.id}
      ref={(el) => registerRef(q.question_no, el)}
      className="scroll-mt-24"
    >
      <QuestionCard q={q} mode={mode} parsed={parsed[i]} />
    </div>
  ))

  if (!hasContext || stacked) {
    return (
      <div {...zone} className="border-border bg-card space-y-2 rounded-xl border p-3">
        {material}
        {questionList}
        {vocabBox}
      </div>
    )
  }

  return (
    <div {...zone} className="border-border bg-card grid gap-4 rounded-xl border p-3 lg:grid-cols-2">
      <MediaScrollPanel className="space-y-2 lg:sticky lg:top-4 lg:self-start">{material}</MediaScrollPanel>
      <div className="min-w-0 space-y-2">
        {questionList}
        {vocabBox}
      </div>
    </div>
  )
}
