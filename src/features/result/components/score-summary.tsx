/**
 * Điểm quy đổi. Thang TOEIC: mỗi section 5–495, tổng 10–990.
 *
 * Hiển thị theo TỪNG SECTION có điểm, KHÔNG khoá vào `total`. Đề Reading-only cố ý
 * để `total = NULL` (cộng điểm sàn Listening vào là nói dối, và CHECK
 * `total_score between 10 and 990` cũng vỡ khi reading = 5) — khoá vào `total` thì
 * một bài đã chấm xong vẫn hiện "đang chờ chấm". Xem `grade_attempt`.
 */
import type { ResultScore } from '../result-types'

function SectionScore({
  label,
  scaled,
  raw,
}: {
  label: string
  scaled: number
  raw: number | null
}) {
  return (
    <div className="border-border bg-card flex-1 rounded-xl border p-4 text-center">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{scaled}</p>
      {raw !== null && <p className="text-muted-foreground mt-0.5 text-xs">{raw} câu đúng</p>}
    </div>
  )
}

export function ScoreSummary({ score }: { score: ResultScore }) {
  const hasAny = score.scaledListening !== null || score.scaledReading !== null

  if (!hasAny) {
    return (
      <div className="border-border bg-card rounded-xl border p-6 text-center">
        <p className="text-sm font-medium">Bài đang chờ chấm</p>
        <p className="text-muted-foreground mt-1 text-xs">
          Bài làm đã được lưu an toàn. Giáo viên sẽ thông báo điểm sau.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {score.total !== null && (
        <div className="border-border bg-card rounded-xl border p-6 text-center">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Tổng điểm TOEIC
          </p>
          <p className="mt-1 text-5xl font-bold tabular-nums">{score.total}</p>
          <p className="text-muted-foreground mt-1 text-xs">trên 990</p>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {score.scaledListening !== null && (
          <SectionScore label="Listening" scaled={score.scaledListening} raw={score.rawListening} />
        )}
        {score.scaledReading !== null && (
          <SectionScore label="Reading" scaled={score.scaledReading} raw={score.rawReading} />
        )}
      </div>

      {score.total === null && (
        <p className="text-muted-foreground text-center text-xs">
          Đề này chỉ có phần Reading nên không có điểm tổng TOEIC.
        </p>
      )}
    </div>
  )
}
