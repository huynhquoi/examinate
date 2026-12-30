import { Headphones } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { AnswerMap, AnswerOption } from '@/features/exam/answer-storage'
import { QuestionGroup } from '@/features/exam/components/question-group'
import type { PracticeGroup, PracticeQuestion } from '../practice-types'
import type { useListeningPlayback } from '../use-listening-playback'

type Playback = ReturnType<typeof useListeningPlayback>

type Props = {
  playback: Playback
  waitingTitle: string
  group: PracticeGroup | null
  questions: PracticeQuestion[]
  answers: AnswerMap
  onSelect: (questionId: string, option: AnswerOption) => void
}

export function ListeningPlaybackView({
  playback,
  waitingTitle,
  group,
  questions,
  answers,
  onSelect,
}: Props) {
  return (
    <>
      <audio ref={playback.refs[0]} preload="auto" controlsList="nodownload" hidden />
      <audio ref={playback.refs[1]} preload="auto" controlsList="nodownload" hidden />

      {!playback.started && (
        <Card className="items-center gap-4 p-6 text-center">
          <Headphones className="text-muted-foreground size-6" />
          <p className="text-sm font-medium">{waitingTitle}</p>
          <p className="text-muted-foreground text-sm">
            Băng phát liền mạch, không tua được — giống lúc thi thật.
          </p>
          {!playback.preload.ready && (
            <p className="text-muted-foreground text-sm">Đang tải audio…</p>
          )}
          {playback.preload.failed && (
            <p className="text-destructive text-sm">
              Không tải được audio ngay bây giờ. Vẫn có thể bấm Bắt đầu — máy sẽ tự thử lại.
            </p>
          )}
          <Button type="button" onClick={playback.start} disabled={!playback.preload.ready}>
            Bắt đầu
          </Button>
        </Card>
      )}

      {playback.interrupted && (
        <div className="bg-destructive/10 text-destructive space-y-2 rounded-lg p-3 text-center text-sm">
          <p>Audio đang dừng. Nếu bấm Phát tiếp mà chưa nghe được, kiểm tra mạng rồi bấm lại.</p>
          <button type="button" onClick={playback.resume} className="font-semibold underline">
            Phát tiếp
          </button>
        </div>
      )}

      {playback.started && group !== null && (
        <>
          <Badge variant="listening" className="gap-1">
            <Headphones />
            {playback.interrupted ? 'Đang dừng ở' : 'Đang phát'} Part {playback.currentPart ?? '—'}
          </Badge>
          <QuestionGroup group={group} questions={questions} answers={answers} onSelect={onSelect} />
        </>
      )}
    </>
  )
}
