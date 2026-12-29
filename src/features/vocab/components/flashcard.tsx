import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Volume2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { VocabEntry } from '@/features/result/explanation-parse'
import { cn } from '@/lib/utils'
import { highlightWord } from '../highlight-word'
import { canSpeak, speakWord } from '../speak-word'
import type { DueCard } from '../vocab-types'
import { toVocabEntry } from '../vocab-word-detail'
import { VocabEntryBody } from './vocab-entry-body'

export type FlashcardFace = Pick<DueCard, 'id' | 'word' | 'meaning' | 'contextSentence' | 'detail'>

const BADGE = 'max-w-full text-sm whitespace-normal'

type Props = { card: FlashcardFace; flipped: boolean; onFlip: () => void; backExtra?: ReactNode }

function ContextSentence({ text, word }: { text: string; word: string }) {
  return (
    <p lang="en" className="text-muted-foreground text-sm leading-relaxed">
      {highlightWord(text, word).map((part, i) =>
        part.match ? (
          <strong key={i} className="text-foreground">
            {part.text}
          </strong>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  )
}

function SpeakButton({ word }: { word: string }) {
  if (!canSpeak()) return null
  return (
    <button
      type="button"
      aria-label={`Phát âm “${word}”`}
      onClick={() => speakWord(word)}
      className="focus-visible:ring-ring/50 absolute top-3 left-3 flex size-11 cursor-pointer items-center justify-center rounded-xl border-2 border-sky-600 bg-sky-100 text-sky-700 transition-colors outline-none hover:bg-sky-200 focus-visible:ring-3 dark:border-sky-500 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
    >
      <Volume2 className="size-5" aria-hidden />
    </button>
  )
}

function WordHeading({ word, entry }: { word: string; entry: VocabEntry | null }) {
  const { ipaUs, ipaUk, pos, level } = entry ?? {}
  const sameIpa = ipaUs === undefined || ipaUk === undefined || ipaUs === ipaUk
  const ipas = sameIpa ? [ipaUs ?? ipaUk] : [`US /${ipaUs}/`, `UK /${ipaUk}/`]
  return (
    <div className="max-w-full space-y-3">
      <p lang="en" className="text-3xl font-bold break-words">
        {word}
      </p>
      <div className="flex flex-wrap justify-center gap-1.5 empty:hidden">
        {pos && <Badge variant="reading" className={BADGE}>{pos}</Badge>}
        {level && <Badge variant="success" className={BADGE}>{level}</Badge>}
        {ipas.map((ipa) => ipa && <Badge key={ipa} variant="muted" className={BADGE}>{sameIpa ? `/${ipa}/` : ipa}</Badge>)}
      </div>
    </div>
  )
}

type FaceProps = { word: string; shown: boolean; back?: boolean; onFlip: () => void; children: ReactNode }

function Face({ word, shown, back = false, onFlip, children }: FaceProps) {
  // `rotate-y-0` below is not a no-op: Safari may ignore backface-hidden on an untransformed face.
  // React 18 has no typed `inert`; it keeps the hidden face away from Tab, taps and screen readers.
  const hiddenProps = shown ? {} : { inert: '' }
  return (
    <div
      {...hiddenProps}
      className={cn(
        'border-primary-soft-border bg-card from-primary-soft to-card to-60% flex min-h-72 bg-linear-to-b w-full flex-col items-center justify-center gap-5 rounded-2xl border-4 px-5 py-16 text-center backface-hidden',
        'group-focus-visible/card:ring-ring/50 group-focus-visible/card:ring-2',
        'has-[[data-flip]:focus-visible]:ring-ring/50 has-[[data-flip]:focus-visible]:ring-2',
        back ? 'rotate-y-180 pb-6' : 'rotate-y-0',
        // Only the shown face sets the height, so a long back does not stretch the front.
        !shown && 'absolute inset-0 overflow-hidden',
      )}
    >
      <SpeakButton word={word} />
      {children}
      <button type="button" data-flip onClick={onFlip} className="sr-only">
        Lật thẻ
      </button>
    </div>
  )
}

export function Flashcard({ card, flipped, onFlip, backExtra }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  // The hidden face drops focus when it turns away; keep focus on the card so keys and screen readers follow.
  const side = `${card.id}:${flipped}`
  const lastSide = useRef(side)
  useEffect(() => {
    if (lastSide.current === side) return
    lastSide.current = side
    rootRef.current?.focus({ preventScroll: true })
  }, [side])
  const entry = card.detail === null ? null : toVocabEntry(card.word, card.detail)
  // The student's own note stays on top unless it repeats the book.
  const ownMeaning = entry !== null && card.meaning === entry.meaning ? null : card.meaning
  const ownContext = entry !== null && card.contextSentence === entry.example ? null : card.contextSentence

  const onCardClick = (e: MouseEvent) => {
    if ((e.target as Element).closest('button, a') !== null) return
    // Dragging to select text on the card is not a flip.
    if (window.getSelection()?.isCollapsed === false) return
    onFlip()
  }
  const onCardKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.repeat && e.target === e.currentTarget) onFlip()
  }

  // The inner div is keyed per card: the next one starts face up instead of turning back and showing its answer.
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="group"
      aria-label={flipped ? `Mặt sau thẻ “${card.word}”` : `Thẻ “${card.word}”`}
      onClick={onCardClick}
      onKeyDown={onCardKeyDown}
      className="group/card cursor-pointer outline-none perspective-distant"
    >
      <div
        key={card.id}
        className={cn(
          'relative transition-transform duration-500 transform-3d motion-reduce:transition-none',
          flipped && 'rotate-y-180',
        )}
      >
        <Face word={card.word} shown={!flipped} onFlip={onFlip}>
          <WordHeading word={card.word} entry={entry} />
          <p className="text-muted-foreground text-xs" aria-hidden>
            Bấm vào thẻ để lật
          </p>
        </Face>
        <Face word={card.word} back shown={flipped} onFlip={onFlip}>
          <WordHeading word={card.word} entry={entry} />
          <div className="w-full space-y-3">
            {(ownMeaning || entry === null) && (
              <p className={ownMeaning ? 'text-lg' : 'text-muted-foreground text-lg italic'}>{ownMeaning ?? 'Chưa có nghĩa'}</p>
            )}
            {ownContext && <ContextSentence text={ownContext} word={card.word} />}
            {entry !== null && (
              <div className="space-y-2 text-left break-words">
                <VocabEntryBody entry={entry} />
              </div>
            )}
            {backExtra}
          </div>
        </Face>
      </div>
    </div>
  )
}
