/**
 * Đọc/ghi đáp án vào localStorage. HÀM THUẦN — không import React.
 *
 * CLAUDE.md §7: localStorage là NƠI LÀM VIỆC, server chỉ nhận snapshot thưa.
 * Nghĩa là code ở đây nằm trên đường đi của mọi lần học sinh bấm chọn đáp án, và
 * nó là thứ quyết định bài làm có sống qua F5 hay không. Tách thành hàm thuần để
 * test được bằng `tsx` từ Node — cùng lý do như `attempt-state.ts`.
 *
 * `localStorage`, KHÔNG `sessionStorage`: sessionStorage chết khi đóng tab, đúng
 * cái tình huống ta đang phòng.
 *
 * KHÔNG chứa `correct_answer` — chỉ lựa chọn của chính học sinh. Không vi phạm
 * NEVER #1.
 */

export type AnswerOption = 'A' | 'B' | 'C' | 'D'
export type AnswerMap = Record<string, AnswerOption>

const VALID_OPTIONS = new Set<string>(['A', 'B', 'C', 'D'])

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Chỉ phần `Storage` mà module này dùng. Hẹp có chủ đích: test truyền được một
 * store giả, và một store *ném lỗi* để dựng lại chế độ riêng tư của Safari.
 */
export type AnswerStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const answerStorageKey = (attemptId: string) => `examinate:answers:${attemptId}`

/**
 * Lọc dữ liệu lạ ra khỏi map đáp án.
 *
 * localStorage là vùng NGƯỜI DÙNG SỬA ĐƯỢC. Học sinh mở DevTools ghi
 * `{"__proto__": ...}` hay `{"abc": "Z"}` vào là chuyện có thể xảy ra. Server đã
 * validate lại trong `sync-answers` nên đây không phải lớp bảo mật — nó chỉ để
 * UI không vỡ vì dữ liệu rác.
 */
export function sanitizeAnswerMap(raw: unknown): AnswerMap {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}

  const out: AnswerMap = {}
  // `Object.entries` bỏ qua prototype chain, nên `__proto__` bơm vào JSON không
  // trở thành prototype pollution. Vẫn chặn tường minh cho rõ ý.
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor') continue
    // question_id là UUID. Khoá nào không phải UUID thì không thể là câu hỏi thật.
    if (!UUID_RE.test(key)) continue
    if (typeof value !== 'string' || !VALID_OPTIONS.has(value)) continue
    out[key] = value as AnswerOption
  }
  return out
}

/** Đọc đáp án đã lưu. Trả `{}` khi trống, JSON hỏng, hoặc storage bị chặn. */
export function readStoredAnswers(store: AnswerStore, attemptId: string): AnswerMap {
  let raw: string | null
  try {
    raw = store.getItem(answerStorageKey(attemptId))
  } catch {
    // Chế độ riêng tư / storage bị policy chặn → coi như trống, không nổ.
    return {}
  }
  if (raw === null) return {}

  try {
    return sanitizeAnswerMap(JSON.parse(raw))
  } catch (err) {
    // JSON hỏng (quota đầy lúc ghi dở, hoặc bị sửa tay). Thà mất snapshot local
    // và rơi về bản server còn hơn crash màn hình làm bài.
    //
    // NHƯNG phải để lại dấu vết: đây là đường duy nhất mà đáp án đã lưu bị bỏ đi
    // trong im lặng. Không log thì khi học sinh nói "F5 xong mất bài", không có gì
    // để phân biệt "JSON hỏng" với "chưa từng ghi được".
    console.warn(
      `[examinate] snapshot đáp án trên máy bị hỏng, bỏ qua và dùng bản server: ` +
        `${err instanceof Error ? err.message : String(err)}`,
    )
    return {}
  }
}

/**
 * Ghi đáp án. Trả `false` nếu storage không dùng được.
 *
 * Caller PHẢI nhìn giá trị trả về: ghi thất bại âm thầm nghĩa là học sinh làm bài
 * hai tiếng rồi F5 mất sạch. Khi `false`, `use-answer-store` tăng nhịp sync và
 * cảnh báo học sinh.
 */
export function writeStoredAnswers(
  store: AnswerStore,
  attemptId: string,
  answers: AnswerMap,
): boolean {
  try {
    store.setItem(answerStorageKey(attemptId), JSON.stringify(answers))
    return true
  } catch {
    return false
  }
}

/** Dọn sau khi nộp thành công — đừng để bài cũ nằm lại trên máy học sinh. */
export function clearStoredAnswers(store: AnswerStore, attemptId: string): void {
  try {
    store.removeItem(answerStorageKey(attemptId))
  } catch {
    // Không dọn được thì cũng không có gì làm thêm.
  }
}

/**
 * Gộp bản local với bản server. **LOCAL THẮNG.**
 *
 * Vì sao local thắng: localStorage luôn mới hơn hoặc bằng server — mọi lựa chọn
 * đi vào localStorage trước, server chỉ thấy nó ở snapshot kế tiếp. Ưu tiên
 * server là ghi đè bài mới bằng bài cũ, mất tối đa 2 phút làm bài.
 *
 * Mở trên máy khác thì local rỗng → hoàn toàn dùng server. Đó là lý do vẫn phải
 * gộp chứ không chỉ đọc local.
 */
export function mergeAnswers(local: AnswerMap, server: AnswerMap): AnswerMap {
  return { ...server, ...local }
}

/**
 * Hai map có khác nhau không — để không đẩy snapshot khi chẳng có gì đổi.
 *
 * So sánh nội dung chứ không so sánh tham chiếu: `dirty` theo tham chiếu sẽ bật
 * mỗi lần re-render và biến nhịp 120s thành nhịp bắn liên tục.
 */
export function answersEqual(a: AnswerMap, b: AnswerMap): boolean {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => a[k] === b[k])
}
