import { highlightWord } from '../highlight-word'
import type { VocabCard } from '../vocab-types'
import { VocabCardSource } from './vocab-card-source'

export function VocabMeaningCell({ card, deckName }: { card: VocabCard; deckName: string | null }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className={card.meaning ? 'text-sm' : 'text-muted-foreground text-sm italic'}>{card.meaning ?? 'Chưa có nghĩa'}</p>
      {card.contextSentence && (
        <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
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
        <VocabCardSource card={card} />
      </p>
    </div>
  )
}
