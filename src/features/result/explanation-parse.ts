export type ExplLine = { kind: 'answer' | 'text'; text: string }

export type VocabEntry = {
  word: string
  pos?: string
  level?: string
  ipaUs?: string
  ipaUk?: string
  meaning: string
  example?: string
  exampleVi?: string
  collocations?: string[]
  synonyms?: string
  antonyms?: string
  family?: string
  tip?: string
  rest?: string[]
}

export type PassageTranslation = { label: string; text: string }

export type ParsedExplanation = {
  lines: ExplLine[]
  evidence: string[]
  questionTranslation: string | null
  passageTranslations: PassageTranslation[]
  vocab: VocabEntry[]
}

type Section = 'lead' | 'explanation' | 'evidence' | 'qtrans' | 'ptrans' | 'vocab'

const LABELS: { re: RegExp; section: Exclude<Section, 'lead'> }[] = [
  { re: /^Dịch\s+câu\s+hỏi\s*:\s*/, section: 'qtrans' },
  { re: /^Dịch\s*:\s*/, section: 'qtrans' },
  { re: /^Dịch\s+(?:bài|hội\s+thoại|đoạn)[^:\n]{0,40}:\s*/, section: 'ptrans' },
  { re: /^Giải\s+thích\s*:\s*/, section: 'explanation' },
  { re: /^Căn\s+cứ\s*:\s*/, section: 'evidence' },
  { re: /^Từ\s+vựng(?:\s*\([^)]*\))?\s*:\s*/, section: 'vocab' },
]

const ANSWER_LINE = /^(?:-\s*)?(?:Đáp\s+án\b|\(?[A-D]\)\s*(?:đúng|sai)\b)/i

const ENTRY_HEAD = /^▪\s*(.+?)\s*\(([^)]*)\)\s*(?:US\s+\/([^/]*)\/\s*,\s*UK\s+\/([^/]*)\/|\/([^/]*)\/)?\s*:\s*(.*)$/
const SUB_LABELS = [
  { re: /^Ví\s+dụ\s*:\s*/, key: 'example' },
  { re: /^Cụm\s+từ\s*:\s*/, key: 'collocations' },
  { re: /^Đồng\s+nghĩa\s*:\s*/, key: 'synonyms' },
  { re: /^Trái\s+nghĩa\s*:\s*/, key: 'antonyms' },
  { re: /^Họ\s+từ\s*:\s*/, key: 'family' },
  { re: /^Mẹo\s+TOEIC\s*:\s*/, key: 'tip' },
] as const

const cleanLine = (s: string) => s.replace(/\s+$/, '')
const isRichVocab = (lines: string[]) => lines.some((l) => l.startsWith('▪'))

function parseRichEntry(block: string[]): VocabEntry | null {
  const head = ENTRY_HEAD.exec(block[0])
  if (!head) return null
  const [, word, tag, us, uk, ipa, meaning] = head
  const [pos, level] = tag.split('·').map((p) => p.trim())
  const entry: VocabEntry = { word: word.trim(), meaning: meaning.trim() }
  if (pos) entry.pos = pos
  if (level) entry.level = level
  if (us !== undefined) {
    entry.ipaUs = us
    entry.ipaUk = uk
  } else if (ipa !== undefined) {
    entry.ipaUs = ipa
    entry.ipaUk = ipa
  }
  for (const line of block.slice(1)) {
    const sub = SUB_LABELS.find((s) => s.re.test(line))
    if (!sub) {
      entry.rest = [...(entry.rest ?? []), line]
      continue
    }
    const value = line.replace(sub.re, '').trim()
    if (sub.key === 'example') {
      // Trailing "(vi)" is the translation; the last balanced group wins.
      const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(value)
      if (m && m[1]) {
        entry.example = m[1]
        entry.exampleVi = m[2]
      } else entry.example = value
    } else if (sub.key === 'collocations') {
      entry.collocations = value.split(/;\s*/).filter(Boolean)
    } else entry[sub.key] = value
  }
  return entry
}

// Malformed entry blocks come back as stray lines so no text is dropped.
function parseRichVocab(lines: string[]): { entries: VocabEntry[]; stray: string[] } {
  const blocks: string[][] = []
  const stray: string[] = []
  for (const line of lines) {
    if (line.startsWith('▪')) blocks.push([line])
    else if (blocks.length > 0) blocks[blocks.length - 1].push(line)
    else stray.push(line)
  }
  const entries: VocabEntry[] = []
  for (const block of blocks) {
    const entry = parseRichEntry(block)
    if (entry) entries.push(entry)
    else stray.push(...block)
  }
  return { entries, stray }
}

function parseSimpleItem(raw: string): VocabEntry | null {
  const item = raw.trim().replace(/[.。]+$/, '').trim()
  const eq = item.indexOf(' = ')
  const cut = eq >= 0 ? eq : item.indexOf(':')
  if (cut <= 0) return null
  const word = item.slice(0, cut).trim()
  const meaning = item.slice(cut + (eq >= 0 ? 3 : 1)).trim()
  return word && meaning ? { word, meaning } : null
}

function parseSimpleVocab(text: string): VocabEntry[] | null {
  const parts = text.includes(' · ') ? text.split(' · ') : text.split(';')
  const items = parts.filter((p) => p.replace(/[.\s…]/g, '') !== '')
  const entries = items.map(parseSimpleItem)
  if (entries.length === 0 || entries.some((e) => e === null)) return null
  return entries as VocabEntry[]
}

const lineOf = (text: string): ExplLine => ({ kind: ANSWER_LINE.test(text) ? 'answer' : 'text', text })

export function parseExplanation(raw: string | null | undefined): ParsedExplanation {
  const out: ParsedExplanation = { lines: [], evidence: [], questionTranslation: null, passageTranslations: [], vocab: [] }
  if (!raw) return out

  let section: Section = 'lead'
  let vocabLabel = ''
  let ptrans: PassageTranslation | null = null
  let qtrans: string[] = []
  let vocabLines: string[] = []

  const flushVocab = () => {
    if (vocabLines.length === 0) return
    if (isRichVocab(vocabLines)) {
      const { entries, stray } = parseRichVocab(vocabLines)
      out.vocab.push(...entries)
      out.lines.push(...stray.map(lineOf))
    } else {
      const parsed = parseSimpleVocab(vocabLines.join(' '))
      if (parsed) out.vocab.push(...parsed)
      else out.lines.push(...vocabLines.map((l, i) => lineOf(i === 0 ? `${vocabLabel}: ${l}` : l)))
    }
    vocabLines = []
  }
  const flushQtrans = () => {
    if (qtrans.length > 0) out.questionTranslation = [out.questionTranslation, qtrans.join('\n')].filter(Boolean).join('\n')
    qtrans = []
  }

  for (const rawLine of raw.split('\n')) {
    const line = cleanLine(rawLine)
    if (line.trim() === '') continue

    const label = LABELS.find((l) => l.re.test(line))
    if (label) {
      flushVocab()
      flushQtrans()
      const rest = line.replace(label.re, '')
      section = label.section
      if (section === 'explanation' && rest) out.lines.push(lineOf(rest))
      else if (section === 'evidence') {
        out.evidence.push(rest)
        // Evidence is one line; anything after it is ordinary explanation text.
        section = 'explanation'
      } else if (section === 'qtrans' && rest) qtrans.push(rest)
      else if (section === 'ptrans') {
        ptrans = { label: line.slice(0, line.length - rest.length).replace(/\s*:\s*$/, ''), text: rest }
        out.passageTranslations.push(ptrans)
      } else if (section === 'vocab') {
        vocabLabel = line.slice(0, line.length - rest.length).replace(/\s*:\s*$/, '')
        if (rest) vocabLines.push(rest)
      }
      continue
    }

    if (section === 'qtrans') qtrans.push(line)
    else if (section === 'ptrans' && ptrans) ptrans.text = ptrans.text ? `${ptrans.text}\n${line}` : line
    else if (section === 'vocab') vocabLines.push(line)
    else out.lines.push(lineOf(line))
  }
  flushVocab()
  flushQtrans()
  return out
}

const richness = (e: VocabEntry) =>
  [e.pos, e.level, e.ipaUs, e.example, e.exampleVi, e.collocations?.length, e.synonyms, e.tip].filter(Boolean).length

export type GroupVocabEntry = VocabEntry & { questionId: string }

const wordKey = (w: string) => w.trim().toLowerCase()

export function mergeGroupVocab(items: { questionId: string; vocab: VocabEntry[] }[]): GroupVocabEntry[] {
  const byWord = new Map<string, GroupVocabEntry>()
  for (const { questionId, vocab } of items) {
    for (const entry of vocab) {
      const key = wordKey(entry.word)
      const prev = byWord.get(key)
      if (!prev || richness(entry) > richness(prev)) byWord.set(key, { ...entry, questionId })
    }
  }
  return [...byWord.values()]
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

export function mergePassageTranslations(lists: PassageTranslation[][]): PassageTranslation[] {
  const seen = new Set<string>()
  const merged: PassageTranslation[] = []
  for (const t of lists.flat()) {
    const key = squash(t.text)
    if (key === '' || seen.has(key)) continue
    seen.add(key)
    merged.push(t)
  }
  return merged
}
