import type { XlsxPreviewOk } from './xlsx-update-types'

export function hasWarnings(p: XlsxPreviewOk): boolean {
  const c = p.counts
  return (
    p.answerChanges.length > 0 ||
    p.transcriptChanges.length > 0 ||
    c.explanation.cleared > 0 ||
    c.transcript.cleared > 0
  )
}
