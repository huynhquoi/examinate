import { Link } from 'react-router-dom'
import { sourceLink } from '../vocab-format'
import type { VocabCard } from '../vocab-types'

export function VocabCardSource({ card }: { card: VocabCard }) {
  if (card.sourceKind === 'manual') return <span>Thêm tay</span>
  if (card.sourceKind === 'book') return <span>Từ sổ có sẵn</span>
  if (card.examId === null) return <span>(đề đã xoá)</span>
  const label = card.sourceKind === 'dictation' ? 'Nghe điền từ' : 'Luyện đề'
  const to = sourceLink(card)
  // Hidden exams keep the snapshot but lose the link: practice routes refuse them anyway.
  if (to === null) {
    return (
      <span>
        {label} · {card.examTitle} (đề đã ẩn)
      </span>
    )
  }
  return (
    <span>
      {label} ·{' '}
      <Link to={to} className="hover:text-foreground underline">
        {card.examTitle ?? 'Mở đề'}
      </Link>
    </span>
  )
}
