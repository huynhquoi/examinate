import { Volume2 } from 'lucide-react'
import { canSpeak, speakWord } from '../speak-word'

export function VocabWordCell({ word }: { word: string }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className="min-w-0 text-base font-bold break-words">{word}</span>
      {canSpeak() && (
        <button
          type="button"
          onClick={() => speakWord(word)}
          aria-label={`Nghe phát âm “${word}”`}
          className="text-primary hover:bg-primary-soft grid size-8 shrink-0 place-items-center rounded-full pointer-coarse:size-10"
        >
          <Volume2 className="size-4" aria-hidden />
        </button>
      )}
    </div>
  )
}
