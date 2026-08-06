/**
 * UI thuần cho MỘT lượt phát audio liền mạch: màn chờ (preload + nút Bắt đầu) →
 * nhóm câu đang phát → banner lỗi phát (kèm nút thử lại).
 *
 * Dùng CHUNG giữa `practice-listening.tsx` (nộp ngay sau khi hết băng, nút Nộp nằm ở
 * header của component cha) và `practice-two-phase-session.tsx` (hết băng tự chuyển sang phần
 * Đọc, không có nút nộp ở đây) — phần khác nhau giữa hai nơi nằm ở component cha,
 * không phải ở đây.
 *
 * DEVIATION so với phase-04.md (chỉ liệt kê 2 file `Tạo`) — cùng lý do với
 * `use-listening-playback.ts`: tránh chép lại ~40 dòng JSX giống hệt nhau ở hai nơi
 * dùng, đúng gợi ý "tái dùng thân practice-listening" ở Risk Assessment.
 */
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
      {/* Hai element luân phiên (§6) — KHÔNG `controls`, không tải về. */}
      <audio ref={playback.refs[0]} preload="auto" controlsList="nodownload" hidden />
      <audio ref={playback.refs[1]} preload="auto" controlsList="nodownload" hidden />

      {!playback.started && (
        <div className="border-border bg-card space-y-4 rounded-xl border p-6 text-center">
          <p className="text-sm font-medium">{waitingTitle}</p>
          <p className="text-muted-foreground text-xs">
            Băng phát liền mạch, không tua được — giống lúc thi thật.
          </p>
          {!playback.preload.ready && (
            <p className="text-muted-foreground text-xs">Đang tải audio…</p>
          )}
          {playback.preload.failed && (
            <p className="text-destructive text-xs">
              Không tải được audio ngay bây giờ. Vẫn có thể bấm Bắt đầu — máy sẽ tự thử lại.
            </p>
          )}
          <button
            type="button"
            onClick={playback.start}
            disabled={!playback.preload.ready}
            className="bg-primary text-primary-foreground rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            Bắt đầu
          </button>
        </div>
      )}

      {playback.started && playback.startError && (
        <div className="bg-destructive/10 text-destructive space-y-2 rounded-lg p-3 text-center text-sm">
          <p>Audio chưa phát được.</p>
          <button type="button" onClick={playback.retry} className="font-semibold underline">
            Thử lại
          </button>
        </div>
      )}

      {playback.started && group !== null && (
        <QuestionGroup group={group} questions={questions} answers={answers} onSelect={onSelect} />
      )}
    </>
  )
}
