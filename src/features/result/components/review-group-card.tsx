/**
 * Một group trong trang xem lại: tư liệu (ảnh / audio / đoạn văn / lời thoại) + các câu.
 *
 * ─── CHIA ĐÔI KHI CÓ ẢNH HOẶC ĐOẠN VĂN ────────────────────────────────────
 *
 * Cùng nguyên tắc với trang thi (`question-group.tsx`): xếp dọc thì đọc tới câu 3 là
 * ảnh/đoạn văn đã trôi khỏi màn hình, và xem lại mất đúng công dụng của nó — đối chiếu
 * câu mình sai với chỗ trong bài.
 *
 * `hasContext` KHÔNG tính audio: thanh phát chỉ cao vài chục pixel, chia đôi vì nó thì
 * cột trái gần như trống. Audio và lời thoại nằm trong cột tư liệu khi CÓ chia đôi, còn
 * không thì trải ngang phía trên — chúng đều là dải mỏng, xếp dọc không sao.
 */
import { mediaUrl } from '@/features/exam/exam-api'
import type { ReviewGroup, ReviewQuestion } from '../result-types'
import { QuestionCard } from './review-question-card'

type Props = {
  group: ReviewGroup
  items: ReviewQuestion[]
  registerRef: (questionNo: number, el: HTMLElement | null) => void
  /** `'answer-key'` (phase 02) — tab "Đáp án/transcript" ở trang đề, KHÔNG gắn với
   * một lượt làm cụ thể. Truyền xuống nguyên vẹn cho `QuestionCard`; audio/transcript
   * đã luôn hiện `controls`/mở sẵn ở cả hai mode, không cần rẽ nhánh ở component này. */
  mode?: 'review' | 'answer-key'
}

export function ReviewGroupCard({ group, items, registerRef, mode = 'review' }: Props) {
  const hasContext = group.image_path !== null || group.passages.length > 0

  const material = (
    <>
      {group.image_path !== null && (
        <img
          src={mediaUrl(group.image_path)}
          alt={`Hình Part ${group.part}`}
          className="border-border w-full rounded-lg border"
          loading="lazy"
        />
      )}

      {/*
        Xem lại thì CHO PHÉP tua và phát lại — ngược hẳn với lúc thi. Bài đã chốt, điểm
        đã có; giữ `controls` tắt ở đây chỉ làm mất công dụng duy nhất của việc xem lại
        phần Nghe.
      */}
      {group.audio_path !== null && (
        <audio src={mediaUrl(group.audio_path)} controls preload="none" className="w-full" />
      )}

      {group.passages.map((text, i) => (
        <p
          key={i}
          className="bg-muted/40 border-border rounded-lg border p-3 text-sm leading-relaxed whitespace-pre-wrap"
        >
          {text}
        </p>
      ))}

      {/* Lời thoại: chỉ có trong payload khi review đã mở. Đây là thứ đáng giá nhất của
          phần Nghe — nghe không ra thì đọc lại. */}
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
    </>
  )

  const questionList = items.map((q) => (
    <div
      key={q.id}
      ref={(el) => registerRef(q.question_no, el)}
      // `scroll-mt` để header dính không che mất câu vừa nhảy tới.
      className="scroll-mt-24"
    >
      <QuestionCard q={q} mode={mode} />
    </div>
  ))

  if (!hasContext) {
    return (
      <div className="border-border bg-card space-y-2 rounded-xl border p-3">
        {material}
        {questionList}
      </div>
    )
  }

  return (
    <div className="border-border bg-card grid gap-4 rounded-xl border p-3 lg:grid-cols-2">
      {/*
        Tư liệu DÍNH và tự cuộn: đoạn văn Part 7 dài hơn màn hình, để nó cuộn theo trang
        thì xem tới câu cuối là đoạn văn đã trôi mất.
      */}
      <div className="space-y-2 lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto lg:pr-2">
        {material}
      </div>
      <div className="space-y-2">{questionList}</div>
    </div>
  )
}
