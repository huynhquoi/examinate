/**
 * Đục lỗ transcript thành cloze test — LIB THUẦN: không React, không DOM, không
 * `@supabase/*`, không `@/features/**`. Test bằng Node thuần
 * (`scripts/verify-dictation-blanks.ts`), không cần trình duyệt hay backend.
 *
 * Thuật toán (phase-03.md, Requirements), theo đúng thứ tự:
 *   1. Cắt CÂU theo `.`/`?`/`!`, giữ dấu kết trong câu — TRỪ khi dấu `.` thuộc
 *      viết tắt (`ABBREVIATIONS`, VD "Mr.", "a.m.") hoặc nằm giữa hai chữ số
 *      (VD "3.5 million") — [Red Team #3]. Tách câu ngây thơ nhân giả số câu,
 *      kéo theo nhân giả số ô trống bắt buộc tối thiểu/câu (bước 4).
 *   2. Tách token bằng `/[A-Za-z][A-Za-z'’-]*|[^A-Za-z]+/g` — nhánh sau nuốt
 *      trọn phần còn lại thành `gap`, NGUYÊN VĂN. Hai nhánh phủ kín MỌI ký tự
 *      nên phép nối ngược luôn đúng bất kể tách câu đúng/sai — vì vậy phép nối
 *      ngược một mình không bắt được lỗi tách câu, phải kiểm bằng tỉ lệ đục lỗ
 *      trên fixture khó (xem verify script).
 *   3. Từ ĐỦ ĐIỀU KIỆN: độ dài >= 3, không phải `STOPWORDS`, không đứng ngay
 *      trước một `gap` bắt đầu bằng `:` ([Red Team #13], cho dạng "Man:"), và
 *      không khớp `SPEAKER_TAG_RE` (tag giọng đọc THẬT trong transcript ETS —
 *      "M-Au"/"W-Br"/"M-Cn"..., KHÔNG có dấu `:`, phát hiện từ dùng thử thật).
 *   4. Số ô/câu = `clamp(round(eligible * rate), 1, eligible)`; 0 từ đủ điều
 *      kiện → 0 ô (KHÔNG hạ chuẩn xuống stopword để đạt tối thiểu).
 *   5. Chọn không lặp bằng `rng` (mặc định `Math.random`, tiêm được để tái lập).
 *      `index` đánh số LIÊN TỤC toàn transcript, theo thứ tự xuất hiện.
 *   6. `blank.word` giữ NGUYÊN DẠNG gốc — so khớp là việc của `normalizeAnswer`
 *      (bỏ dấu câu, không phân biệt hoa/thường — xem doc-comment của hàm đó).
 */

export type ClozeToken =
  | { kind: 'gap'; text: string } // khoảng trắng + dấu câu, giữ NGUYÊN VĂN
  | { kind: 'word'; word: string } // từ không bị đục
  | { kind: 'blank'; word: string; index: number } // từ bị đục; `word` = đáp án

export type Cloze = { tokens: ClozeToken[]; blankCount: number }

export const DEFAULT_BLANK_RATE = 0.18

const ABBREVIATIONS = ['mr', 'mrs', 'ms', 'dr', 'st', 'vs', 'etc', 'a.m', 'p.m']

// Danh sách ngắn có chủ đích — bộ lọc >= 3 ký tự đã dọn phần lớn hư từ.
const STOPWORDS = new Set([
  'the', 'and', 'but', 'for', 'with', 'from', 'that', 'this', 'these', 'those',
  'they', 'them', 'their', 'there', 'here', 'you', 'your', 'our', 'his', 'her',
  'its', 'was', 'were', 'are', 'has', 'have', 'had', 'been', 'will', 'would',
  'can', 'could', 'should', 'not', 'all', 'any', 'one', 'two', 'out', 'get',
  'got', 'just', 'about', 'into', 'than', 'then', 'when', 'what', 'who', 'how',
  'why', 'now', 'some', 'more', 'very', 'also', 'too', 'yes', 'okay',
])

const TOKEN_RE = /[A-Za-z][A-Za-z'’-]*|[^A-Za-z]+/g

/**
 * Tag giọng đọc thật trong transcript ETS: "M-Au", "W-Br", "M-Cn", "W-Am"... —
 * KHÔNG có dấu `:` theo sau (khác giả định ban đầu "Man:"/"Woman:"), chỉ cách
 * lời thoại bằng khoảng trắng. Token hoá bắt trọn thành MỘT từ do `-` nằm trong
 * lớp ký tự tiếp diễn của `TOKEN_RE` → lọt qua luật >= 3 ký tự + không stopword,
 * và bị đục nhầm thành ô trống (phát hiện thật từ ảnh chụp học sinh dùng thử).
 */
const SPEAKER_TAG_RE = /^[MW]-[A-Za-z]{2,4}$/

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ABBREV_RE = new RegExp(
  `(^|[^A-Za-z])(${ABBREVIATIONS.map(escapeRegex).join('|')})\\.`,
  'gi',
)

/**
 * Vị trí (index trong `text`) của mọi dấu `.` KHÔNG được coi là kết câu.
 *
 * Viết tắt như "a.m"/"p.m" đã có SẴN một dấu `.` bên trong — quét từng ký tự một
 * (chỉ nhìn lùi) sẽ bắt sai dấu `.` ĐẦU của "a.m." (giữa "a" và "m") vì tại đó
 * chưa đọc tới "m." để nhận ra cả cụm. Vì vậy hàm này match nguyên cụm
 * "<viết tắt>." bằng regex TRƯỚC, rồi đánh dấu MỌI dấu `.` trong khoảng match đó
 * (kể cả dấu `.` nội bộ của "a.m"/"p.m") là được bảo vệ.
 */
function findProtectedPeriods(text: string): Set<number> {
  const protectedIdx = new Set<number>()

  for (const m of text.matchAll(ABBREV_RE)) {
    const leadLen = m[1]?.length ?? 0
    const abbrStart = (m.index ?? 0) + leadLen
    const abbrText = m[2]
    // abbrText + dấu `.` kết liền sau nó — mọi dấu `.` trong khoảng này đều bảo vệ.
    const span = text.slice(abbrStart, abbrStart + abbrText.length + 1)
    for (let k = 0; k < span.length; k++) {
      if (span[k] === '.') protectedIdx.add(abbrStart + k)
    }
  }

  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '.') continue
    const prev = text[i - 1]
    const next = text[i + 1]
    if (prev !== undefined && next !== undefined && /\d/.test(prev) && /\d/.test(next)) {
      protectedIdx.add(i)
    }
  }

  return protectedIdx
}

function splitSentences(text: string): string[] {
  if (text.length === 0) return []
  const protectedIdx = findProtectedPeriods(text)
  const sentences: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch !== '.' && ch !== '?' && ch !== '!') continue
    if (ch === '.' && protectedIdx.has(i)) continue
    sentences.push(text.slice(start, i + 1))
    start = i + 1
  }
  if (start < text.length) sentences.push(text.slice(start))
  return sentences
}

type RawToken = { type: 'word' | 'gap'; text: string; sentenceIndex: number }

function tokenizeSentences(sentences: string[]): RawToken[] {
  const tokens: RawToken[] = []
  sentences.forEach((sentence, sentenceIndex) => {
    for (const m of sentence.matchAll(TOKEN_RE)) {
      const text = m[0]
      const isWord = /[A-Za-z]/.test(text[0])
      tokens.push({ type: isWord ? 'word' : 'gap', text, sentenceIndex })
    }
  })
  return tokens
}

function isEligible(token: RawToken, next: RawToken | undefined): boolean {
  if (token.type !== 'word') return false
  if (token.text.length < 3) return false
  if (STOPWORDS.has(token.text.toLowerCase())) return false
  // [Red Team #13] Nhãn người nói dạng "Man:"/"Woman:"/"Narrator:" — từ ngay
  // trước một gap bắt đầu bằng ':' không đủ điều kiện đục, bất kể độ dài.
  if (next && next.type === 'gap' && next.text.startsWith(':')) return false
  // Tag giọng đọc thật ("M-Au", "W-Br"...) — không có dấu `:`, loại bằng pattern.
  if (SPEAKER_TAG_RE.test(token.text)) return false
  return true
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max)
}

function quotaFor(eligibleCount: number, rate: number): number {
  if (eligibleCount === 0) return 0
  return clamp(Math.round(eligibleCount * rate), 1, eligibleCount)
}

/** Fisher-Yates đầy đủ, dùng `rng` tiêm vào — cùng seed cho cùng kết quả. */
function pickIndices(pool: number[], k: number, rng: () => number): Set<number> {
  const arr = pool.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return new Set(arr.slice(0, k))
}

export function buildCloze(
  transcript: string,
  opts?: { rate?: number; rng?: () => number },
): Cloze {
  const rate = opts?.rate ?? DEFAULT_BLANK_RATE
  const rng = opts?.rng ?? Math.random

  const sentences = splitSentences(transcript)
  const rawTokens = tokenizeSentences(sentences)
  const eligible = rawTokens.map((t, i) => isEligible(t, rawTokens[i + 1]))

  const bySentence = new Map<number, number[]>()
  rawTokens.forEach((t, i) => {
    if (!eligible[i]) return
    const list = bySentence.get(t.sentenceIndex)
    if (list) list.push(i)
    else bySentence.set(t.sentenceIndex, [i])
  })

  const blankFlatIndices = new Set<number>()
  for (const indices of bySentence.values()) {
    const quota = quotaFor(indices.length, rate)
    if (quota === 0) continue
    for (const idx of pickIndices(indices, quota, rng)) blankFlatIndices.add(idx)
  }

  const tokens: ClozeToken[] = []
  let blankCount = 0
  rawTokens.forEach((t, i) => {
    if (t.type === 'gap') {
      tokens.push({ kind: 'gap', text: t.text })
      return
    }
    if (blankFlatIndices.has(i)) {
      tokens.push({ kind: 'blank', word: t.text, index: blankCount })
      blankCount++
      return
    }
    tokens.push({ kind: 'word', word: t.text })
  })

  return { tokens, blankCount }
}

/**
 * Chuẩn hoá đáp án để so khớp (phase-04.md KI6, C2 — đổi có chủ đích so với bản
 * phase 03): NFC → hạ chữ thường → bỏ MỌI ký tự không phải chữ/số/khoảng trắng
 * (`\p{L}`/`\p{N}` — Unicode, ăn cả tiếng Việt có dấu) → gộp khoảng trắng → trim.
 *
 * "don't" ≡ "dont", "U.S." ≡ "us" — học sinh gõ thiếu dấu câu/viết tắt khác cách
 * không bị tính sai. Bản trước GIỮ dấu nháy/gạch nối (cố ý); C2 đổi ngược lại vì
 * bàn phím thường không gõ được dấu nháy cong (’) mà transcript ETS hay dùng.
 */
export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}
