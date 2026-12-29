import type { NoteContent, SaveStatus } from './notebook-types'

type Options = {
  // null content means the note was emptied and its row must go.
  write: (questionId: string, content: NoteContent | null) => Promise<void>
  onStatus: (status: SaveStatus) => void
  delayMs?: number
}

export type NoteSaveQueue = {
  change: (questionId: string, content: NoteContent | null) => void
  flush: () => Promise<void>
}

export function createNoteSaveQueue({ write, onStatus, delayMs = 800 }: Options): NoteSaveQueue {
  // Keyed by the question being typed in, so a late timer can never write to another question.
  const pending = new Map<string, NoteContent | null>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> | null = null

  async function drain(): Promise<void> {
    const failed = new Map<string, NoteContent | null>()
    let message = ''
    while (pending.size > 0) {
      const [questionId, content] = pending.entries().next().value!
      pending.delete(questionId)
      failed.delete(questionId)
      try {
        await write(questionId, content)
      } catch (e) {
        message = e instanceof Error ? e.message : 'Không lưu được ghi chú.'
        failed.set(questionId, content)
      }
    }
    for (const [questionId, content] of failed) pending.set(questionId, content)
    onStatus(failed.size > 0 ? { kind: 'error', message } : { kind: 'saved' })
  }

  function flush(): Promise<void> {
    clearTimeout(timer)
    if (running !== null) return running
    if (pending.size === 0) return Promise.resolve()
    onStatus({ kind: 'saving' })
    running = drain().finally(() => {
      running = null
    })
    return running
  }

  return {
    change(questionId, content) {
      pending.set(questionId, content)
      onStatus({ kind: 'saving' })
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), delayMs)
    },
    flush,
  }
}
