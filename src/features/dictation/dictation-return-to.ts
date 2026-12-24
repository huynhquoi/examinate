const PARTS_RETURN_RE = /^\/dictation\/parts(\?[^#]*)?$/

// Only an in-app Theo Part URL is accepted; anything else falls back to the exam's segment list.
export function readReturnTo(state: unknown): string | null {
  const value = (state as { returnTo?: unknown } | null)?.returnTo
  return typeof value === 'string' && PARTS_RETURN_RE.test(value) ? value : null
}
