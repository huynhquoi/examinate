import { Lightbulb } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { StatsPart, WrongRow } from '../stats/use-practice-stats-filtered'
import { toPercent } from '../stats/stats-schema'
import { mostMissed, weakestParts } from './teaching-hints'

export function ClassTeachingHints({ parts, wrong }: { parts: StatsPart[]; wrong: WrongRow[] }) {
  const weak = weakestParts(parts)
  const missed = mostMissed(wrong)
  if (weak.length === 0 && missed === null) return null

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border-[1.5px] p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Lightbulb className="text-primary size-4" aria-hidden />
        Gợi ý giảng dạy
      </h2>
      <ul className="space-y-2 text-sm">
        {weak.length > 0 && (
          <li>
            Nên ôn thêm {weak.map((w) => `Part ${w.part} (đúng ${w.percent}%)`).join(' và ')}, phần lớp làm đúng ít nhất.
          </li>
        )}
        {missed && (
          <li>
            Câu sai nhiều nhất: câu {missed.question_no}, Part {missed.part}, {missed.exam_title}. Sai{' '}
            {toPercent(missed.wrong, missed.answered)}% trong {missed.answered} lượt trả lời.
          </li>
        )}
      </ul>
      <Link to="?tab=stats" className="text-primary -my-1.5 inline-block py-1.5 text-sm font-medium hover:underline">
        Xem phân tích học tập
      </Link>
    </section>
  )
}
