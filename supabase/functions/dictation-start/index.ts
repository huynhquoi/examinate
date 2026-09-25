/**
 * `dictation-start` — đọc, HẸP, STATELESS: `identityToken` + `examId` → group
 * Listening (Part 1-4) đã có bộ ô sẵn (`markedText`/`blankSource`), kèm audio +
 * ảnh (nếu có) đã ký. Phase 02 (luyện nghe điền từ), phase 04 (đục lỗ cố định —
 * `resolveMarkedText` là NGUỒN DUY NHẤT quyết định bộ ô, dùng chung với
 * `dictation-submit`).
 *
 * KHÔNG tạo hàng nào trong DB. KHÔNG đọc bảng `questions` — toàn bộ lý lẽ an toàn
 * của function này là bảng đó không xuất hiện ở bất kỳ đâu trong đường đi, không
 * phải một phép kiểm chạy sau. KHÔNG gọi `assertNoSecretsInPayload` — xem khối
 * comment đầu `_shared/dictation-payload.ts` trước khi "sửa cho chắc".
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản, cùng lý do cả họ `practice-*`.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { maskMarkedText } from '../../../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../../../src/lib/dictation/resolve-dictation-cloze.ts'
import {
  assertPayloadKeysSubset,
  fetchDictationGroupsIfEnabled,
} from '../_shared/dictation-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { PRACTICE_ERRORS } from '../_shared/practice-errors.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { identityToken?: unknown; examId?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, examId } = body
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'Thiếu hoặc sai định dạng examId.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // Thứ tự BẮT BUỘC: định danh TRƯỚC khi đọc đề. Đảo ngược thứ tự này sẽ để lộ
  // một oracle dò `examId` (đề có mở luyện tập hay không) mà không cần token hợp
  // lệ nào cả.
  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  try {
    const groups = await fetchDictationGroupsIfEnabled(admin, examId)
    if (groups === null) {
      // Gộp CHUNG "đề không tồn tại" với "đề chưa bật luyện tập" — một message
      // cho cả hai, cố ý (cùng nguyên tắc `rejectIdentity`/`rejectToken`).
      const closed = PRACTICE_ERRORS.PRACTICE_CLOSED
      return json({ error: closed.error, message: closed.message }, closed.status)
    }

    const mediaPaths = [
      ...groups.map((g) => g.audio_url),
      ...groups.map((g) => g.image_url),
    ].filter((u): u is string => u !== null)
    const signed = await signMediaPaths(admin, mediaPaths)

    const payload = {
      groups: groups.map((g) => {
        // Nguồn DUY NHẤT của bộ ô — dùng CHUNG với `dictation-submit` (chấm lại từ
        // DB, không tin markedText client gửi lên). Trả `markedText` ĐÃ CHE từ
        // (`[từ]` → `[]`): client lúc làm bài chỉ cần vị trí/số ô để render, đáp án
        // về cùng response nộp bài. KHÔNG trả `transcript`/`dictation_template` thô.
        const { markedText, blankSource } = resolveMarkedText({
          transcript: g.transcript,
          template: g.dictation_template,
          groupId: g.id,
        })
        const group = {
          id: g.id,
          part: g.part,
          orderIndex: g.order_index,
          markedText: maskMarkedText(markedText),
          blankSource,
          // Group thiếu file trong bucket vẫn trả về — `signMediaPaths` bỏ qua path
          // thiếu, không ném. Transcript vẫn luyện đọc-điền được, client chỉ mất
          // nút phát/ảnh tương ứng.
          imagePath: g.image_url !== null ? (signed.get(g.image_url) ?? null) : null,
          audioPath: g.audio_url !== null ? (signed.get(g.audio_url) ?? null) : null,
          audioDurationSeconds: g.audio_duration_seconds,
        }
        // [Red Team #5] Lưới allowlist RUNTIME — xem `_shared/dictation-payload.ts`.
        assertPayloadKeysSubset(group, [
          'id',
          'part',
          'orderIndex',
          'markedText',
          'blankSource',
          'imagePath',
          'audioPath',
          'audioDurationSeconds',
        ])
        return group
      }),
    }

    return json(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
