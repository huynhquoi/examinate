import type { Excerpts, GroupWrite, QuestionWrite } from './xlsx-update-types.ts'

export const EXCERPT_WIDTH = 240

// Diff compare is exact apart from trim and CRLF: a curly-quote edit is a real change.
export const normalizeText = (s: string | null | undefined): string =>
  (s ?? '').replace(/\r\n/g, '\n').trim()

export const sameText = (a: string | null | undefined, b: string | null | undefined): boolean =>
  normalizeText(a) === normalizeText(b)

export function excerpt(before: string | null, after: string | null, width = EXCERPT_WIDTH): Excerpts {
  const a = normalizeText(before)
  const b = normalizeText(after)
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++

  const inner = width - 2
  const start = Math.max(0, i - Math.floor(inner / 3))
  const cut = (s: string) => {
    const part = s.slice(start, start + inner)
    return `${start > 0 ? '…' : ''}${part}${start + inner < s.length ? '…' : ''}`
  }
  return { before: cut(a), after: cut(b) }
}

type HashRow = { id: string }

const byId = <T extends HashRow>(rows: T[]): T[] => [...rows].sort((x, y) => x.id.localeCompare(y.id))

// Covers the rows to write plus their current DB values, so any drift since preview changes the hash.
export async function hashUpdatePlan(
  examId: string,
  plan: {
    groups: GroupWrite[]
    questions: QuestionWrite[]
    oldGroups: GroupWrite[]
    oldQuestions: QuestionWrite[]
  },
): Promise<string> {
  const canonical = JSON.stringify({
    examId,
    groups: byId(plan.groups),
    questions: byId(plan.questions),
    oldGroups: byId(plan.oldGroups),
    oldQuestions: byId(plan.oldQuestions),
  })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
