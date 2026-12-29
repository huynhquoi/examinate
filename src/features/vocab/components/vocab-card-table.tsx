import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { intervalLabel, nextReviewLabel } from '../vocab-format'
import type { VocabCard } from '../vocab-types'
import { VocabDifficultyDots } from './vocab-difficulty-dots'
import { VocabMeaningCell } from './vocab-meaning-cell'
import { VocabRowMenu } from './vocab-row-menu'
import { VocabStatusPill } from './vocab-status-pill'
import { VocabWordCell } from './vocab-word-cell'

type Props = {
  cards: VocabCard[]
  deckNameOf: (card: VocabCard) => string | null
  onEdit: (card: VocabCard) => void
  onDelete: (card: VocabCard) => void
  onMove: (card: VocabCard) => void
  onUnfile: (card: VocabCard) => void
}

const TH = 'text-foreground h-11 text-sm font-bold whitespace-nowrap'

export function VocabCardTable({ cards, deckNameOf, onEdit, onDelete, onMove, onUnfile }: Props) {
  return (
    <>
      <div className="hidden min-[1360px]:block">
        <Table>
          <TableHeader className="bg-primary-soft/50">
            <TableRow>
              <TableHead className={`${TH} pl-4`}>Từ vựng</TableHead>
              <TableHead className={TH}>Nghĩa</TableHead>
              <TableHead className={TH}>Trạng thái</TableHead>
              <TableHead className={TH}>Lần ôn tới</TableHead>
              <TableHead className={TH}>Khoảng cách</TableHead>
              <TableHead className={TH}>Độ khó</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Thao tác</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cards.map((card) => (
              <TableRow key={card.id} className="align-top">
                <TableCell className="pl-4 whitespace-normal">
                  <div className="w-36 min-w-0">
                    <VocabWordCell word={card.word} />
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="max-w-64 min-w-44">
                    <VocabMeaningCell card={card} deckName={deckNameOf(card)} />
                  </div>
                </TableCell>
                <TableCell>
                  <VocabStatusPill status={card.status} />
                </TableCell>
                <TableCell className={card.status === 'due' ? 'font-semibold text-orange-600 dark:text-orange-400' : ''}>
                  {nextReviewLabel(card)}
                </TableCell>
                <TableCell className="whitespace-nowrap">{intervalLabel(card)}</TableCell>
                <TableCell>
                  <VocabDifficultyDots card={card} />
                </TableCell>
                <TableCell>
                  <VocabRowMenu
                    card={card}
                    onEdit={() => onEdit(card)}
                    onDelete={() => onDelete(card)}
                    onMove={() => onMove(card)}
                    onUnfile={() => onUnfile(card)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="divide-border divide-y min-[1360px]:hidden">
        {cards.map((card) => (
          <li key={card.id} className="space-y-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <VocabWordCell word={card.word} />
              </div>
              <VocabRowMenu
                card={card}
                onEdit={() => onEdit(card)}
                onDelete={() => onDelete(card)}
                onMove={() => onMove(card)}
                onUnfile={() => onUnfile(card)}
              />
            </div>
            <VocabMeaningCell card={card} deckName={deckNameOf(card)} />
            <dl className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <VocabStatusPill status={card.status} />
              <div className="flex gap-1">
                <dt>Ôn tới:</dt>
                <dd className={card.status === 'due' ? 'font-semibold text-orange-600 dark:text-orange-400' : 'text-foreground'}>
                  {nextReviewLabel(card)}
                </dd>
              </div>
              <div className="flex gap-1">
                <dt>Cách:</dt>
                <dd className="text-foreground">{intervalLabel(card)}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt>Độ khó:</dt>
                <dd>
                  <VocabDifficultyDots card={card} />
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
