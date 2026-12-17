import { Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { highlightWord } from '../highlight-word'
import type { VocabCard } from '../vocab-types'

type Props = {
  card: VocabCard
  deckName: string | null
  onEdit: () => void
  onDelete: () => void
}

function CardSource({ card }: { card: VocabCard }) {
  if (card.sourceKind === 'manual') return <span>Thêm tay</span>
  if (card.examId === null) return <span>(đề đã xoá)</span>
  const label = card.sourceKind === 'dictation' ? 'Nghe điền từ' : 'Luyện đề'
  // Hidden exams keep the snapshot but lose the link: practice routes refuse them anyway.
  if (card.examHidden) {
    return (
      <span>
        {label} · {card.examTitle} (đề đã ẩn)
      </span>
    )
  }
  const to = card.sourceKind === 'dictation' ? `/dictation/${card.examId}` : `/practice/${card.examId}`
  return (
    <span>
      {label} ·{' '}
      <Link to={to} className="hover:text-foreground underline">
        {card.examTitle ?? 'Mở đề'}
      </Link>
    </span>
  )
}

export function VocabCardListItem({ card, deckName, onEdit, onDelete }: Props) {
  return (
    <li className="border-border bg-card space-y-1.5 rounded-xl border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold break-words">{card.word}</p>
          <p className={card.meaning ? 'text-sm' : 'text-muted-foreground text-sm italic'}>
            {card.meaning ?? 'Chưa có nghĩa'}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Sửa thẻ ${card.word}`}>
            <Pencil />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Xoá thẻ ${card.word}`}>
            <Trash2 />
          </Button>
        </div>
      </div>

      {card.contextSentence && (
        <p className="bg-muted/40 rounded-lg p-2 text-sm leading-relaxed">
          {highlightWord(card.contextSentence, card.word).map((part, i) =>
            part.match ? (
              <strong key={i} className="text-foreground">
                {part.text}
              </strong>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
        </p>
      )}

      <p className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
        {deckName !== null && <span>Bộ: {deckName}</span>}
        <CardSource card={card} />
      </p>
    </li>
  )
}
