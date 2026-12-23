import { createPortal } from 'react-dom'
import { BookmarkPlus, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { vocabUiProps } from '../capture/vocab-zone'

type Props = {
  host: HTMLElement
  word: string
  status: 'ready' | 'saved'
  onSave: () => void
}

export function VocabSaveBar({ host, word, status, onSave }: Props) {
  return createPortal(
    <div
      {...vocabUiProps}
      aria-live="polite"
      // Keeps the selection alive on desktop/Android; iOS may still collapse it, hence the cached word.
      onPointerDown={(e) => e.preventDefault()}
      className={cn(
        'border-border bg-background/95 inset-x-0 bottom-0 z-50 border-t px-3 pt-3 shadow-lg backdrop-blur select-none',
        host === document.body ? 'fixed' : 'absolute',
      )}
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      {status === 'saved' ? (
        <p className="text-success-soft-foreground flex items-center justify-center gap-2 py-2 text-sm font-medium">
          <Check className="size-4" />
          Đã lưu “{word}” vào sổ từ
        </p>
      ) : (
        <Button type="button" className="w-full" onClick={onSave}>
          <BookmarkPlus />
          <span className="truncate">Lưu “{word}”</span>
        </Button>
      )}
    </div>,
    host,
  )
}
