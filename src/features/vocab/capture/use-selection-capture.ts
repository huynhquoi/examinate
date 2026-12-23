import { useCallback, useEffect, useState } from 'react'
import { normalizeContextSentence } from '@/lib/vocab/vocab-text'
import type { VocabSource } from '../vocab-types'
import { capturableWord, sentenceAround } from './selection-sentence'
import { BLOCK_SELECTOR, elementOf, readVocabSource } from './vocab-zone'

const DEBOUNCE_MS = 200

export type CapturedSelection = {
  word: string
  sentence: string | null
  source: VocabSource
  host: HTMLElement
}

function contextSentence(range: Range, zone: HTMLElement): string | null {
  const block = elementOf(range.startContainer)?.closest(BLOCK_SELECTOR)
  if (!block || !zone.contains(block)) return null
  const before = document.createRange()
  before.selectNodeContents(block)
  before.setEnd(range.startContainer, range.startOffset)
  const start = before.toString().length
  return normalizeContextSentence(sentenceAround(block.textContent ?? '', start, start + range.toString().length))
}

function readSelection(): CapturedSelection | null {
  const sel = document.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  const found = readVocabSource(range.startContainer)
  if (!found || !found.zone.contains(range.endContainer)) return null
  const word = capturableWord(sel.toString())
  if (word === null) return null
  return {
    word,
    sentence: contextSentence(range, found.zone),
    source: found.source,
    // Radix modal sheets block pointer events outside their content, so the bar must live inside the dialog.
    host: found.zone.closest<HTMLElement>('[role="dialog"]') ?? document.body,
  }
}

const sameCapture = (a: CapturedSelection | null, b: CapturedSelection | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.word === b.word &&
    a.sentence === b.sentence &&
    a.host === b.host &&
    JSON.stringify(a.source) === JSON.stringify(b.source))

// Caches word + sentence on selectionchange: tapping the save button collapses the selection on iOS.
export function useSelectionCapture(): [CapturedSelection | null, () => void] {
  const [captured, setCaptured] = useState<CapturedSelection | null>(null)

  useEffect(() => {
    let timer: number | undefined
    const onChange = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const next = readSelection()
        setCaptured((prev) => (sameCapture(prev, next) ? prev : next))
      }, DEBOUNCE_MS)
    }
    document.addEventListener('selectionchange', onChange)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('selectionchange', onChange)
    }
  }, [])

  const clear = useCallback(() => setCaptured(null), [])
  return [captured, clear]
}
