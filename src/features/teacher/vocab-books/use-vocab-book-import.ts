import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { defaultBookName, importableItems, type ImportItem, type ImportState } from './book-import-queue'
import { VOCAB_BOOKS_KEY } from './use-vocab-books'
import { applyBook, previewBook } from './vocab-books-api'

const failed = (err: unknown): ImportState => ({
  status: 'failed',
  message: err instanceof Error ? err.message : String(err),
})

export function useVocabBookImport() {
  const qc = useQueryClient()
  const [items, setItems] = useState<ImportItem[]>([])
  const guard = useSubmitGuard()
  const nextId = useRef(0)
  const latestCheck = useRef(new Map<number, number>())
  const checks = useRef(Promise.resolve())

  const patch = useCallback((key: number, change: Partial<ImportItem>) => {
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...change } : i)))
  }, [])

  // Checks run one at a time; only the newest check of a card may write its result.
  const check = useCallback(
    (key: number, file: File, name: string) => {
      const id = ++nextId.current
      latestCheck.current.set(key, id)
      const isLatest = () => latestCheck.current.get(key) === id
      checks.current = checks.current.then(async () => {
        if (!isLatest()) return
        let state: ImportState
        try {
          const preview = await previewBook(file, name)
          state = preview.ok ? { status: 'ready', preview } : { status: 'invalid', issues: preview }
        } catch (err) {
          state = failed(err)
        }
        if (isLatest()) patch(key, { state })
      })
    },
    [patch],
  )

  const recheck = useCallback(
    (item: ImportItem, name = item.name) => {
      patch(item.key, { name, removalConfirmed: false, state: { status: 'checking' } })
      check(item.key, item.file, name)
    },
    [check, patch],
  )

  const add = useCallback(
    (files: File[]) => {
      // Picking a corrected file again replaces its rejected card and keeps the name typed there.
      const rejected = items.filter(
        (i) => (i.state.status === 'invalid' || i.state.status === 'failed') && files.some((f) => f.name === i.file.name),
      )
      const added = files.map((file): ImportItem => ({
        key: ++nextId.current,
        file,
        name: rejected.find((i) => i.file.name === file.name)?.name ?? defaultBookName(file.name),
        removalConfirmed: false,
        state: { status: 'checking' },
      }))
      const replaced = new Set(rejected.map((i) => i.key))
      setItems((all) => [...all.filter((i) => !replaced.has(i.key)), ...added])
      for (const item of added) check(item.key, item.file, item.name)
    },
    [check, items],
  )

  const remove = useCallback((key: number) => {
    latestCheck.current.delete(key)
    setItems((all) => all.filter((i) => i.key !== key))
  }, [])

  const importAll = useCallback(
    () =>
      guard.run(async () => {
        // Sequential on purpose: each book is its own transaction and one failure must not stop the rest.
        for (const { key, file, name, state } of importableItems(items)) {
          patch(key, { state: { status: 'importing', preview: state.preview } })
          try {
            patch(key, { state: { status: 'done', result: await applyBook(file, name, state.preview.fileHash) } })
          } catch (err) {
            patch(key, { state: failed(err) })
          }
          void qc.invalidateQueries({ queryKey: VOCAB_BOOKS_KEY })
        }
      }),
    [guard, items, patch, qc],
  )

  return {
    items,
    importing: guard.pending,
    add,
    remove,
    recheck,
    confirmRemoval: (key: number, removalConfirmed: boolean) => patch(key, { removalConfirmed }),
    importAll,
  }
}
