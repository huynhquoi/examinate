import { TriangleAlert } from 'lucide-react'
import type { XlsxPreviewOk, TranscriptEffect } from '../xlsx-update-types'

const EFFECT_TEXT: Record<TranscriptEffect, string> = {
  auto: 'ô đục tự động sẽ đổi theo bản mới',
  'template-drift':
    'mẫu đục bạn đã đánh dấu KHÔNG đổi theo — học viên luyện nghe vẫn thấy bản cũ, sửa tay ở thẻ nhóm',
  'template-kept': 'mẫu đục vẫn khớp',
  removed: 'nhóm sẽ biến khỏi luyện nghe điền từ',
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
      {children}
    </div>
  )
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 font-medium">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
      {children}
    </p>
  )
}

export function XlsxUpdateWarnings({ preview }: { preview: XlsxPreviewOk }) {
  const { answerChanges, transcriptChanges, counts, submittedAttempts } = preview
  const cleared = counts.explanation.cleared + counts.transcript.cleared

  return (
    <div className="space-y-2">
      {answerChanges.length > 0 && (
        <Box>
          <Title>Đổi đáp án đúng ({answerChanges.length} câu)</Title>
          <p className="tabular-nums">
            {answerChanges.map((a) => `Câu ${a.questionNo}: ${a.before} → ${a.after}`).join(' · ')}
          </p>
          <p>
            Đề có {submittedAttempts} lượt luyện tập đã nộp: giữ nguyên điểm và Đúng/Sai cũ, KHÔNG chấm
            lại. Màn xem lại của các lượt đó sẽ hiện đáp án MỚI bên cạnh kết quả chấm CŨ.
          </p>
        </Box>
      )}

      {transcriptChanges.length > 0 && (
        <Box>
          <Title>Đổi transcript ({transcriptChanges.length} nhóm)</Title>
          <ul className="list-disc space-y-0.5 pl-5">
            {transcriptChanges.map((t, i) => (
              <li key={i}>
                {t.label}: {EFFECT_TEXT[t.effect]}
              </li>
            ))}
          </ul>
          <p>Lịch sử luyện nghe đã nộp không đổi.</p>
        </Box>
      )}

      {cleared > 0 && (
        <Box>
          <Title>
            {counts.explanation.cleared} giải thích / {counts.transcript.cleared} transcript sẽ bị XOÁ vì
            ô trong Excel để trống.
          </Title>
        </Box>
      )}
    </div>
  )
}
