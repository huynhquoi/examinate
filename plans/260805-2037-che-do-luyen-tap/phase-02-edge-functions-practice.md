# Phase 02 — 4 Edge Function luyện tập

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 01

`practice-join` (tên → token) · `practice-hub` (đề nào đang mở) · `practice-start` (đề, KHÔNG đáp án) · `practice-submit` (chấm + TRẢ đáp án/giải thích/transcript của ĐÚNG phạm vi đã làm).

## Context

- [plan.md](plan.md) · [phase 01](phase-01-migration-practice-tables-and-rpc.md) (mã lỗi ASCII, hợp đồng RPC)
- Mẫu để bắt chước: `supabase/functions/join-exam/index.ts` (dịch mã lỗi ASCII → tiếng Việt bằng một `const` map) · `supabase/functions/start-attempt/index.ts` (`verify_jwt = false`, service_role) · `supabase/functions/get-result/index.ts` (rẽ nhánh lộ/không lộ bí mật)
- Dùng lại NGUYÊN VẸN: `_shared/http.ts` (`handlePreflight`, `json`, `UUID_RE`) · `_shared/exam-payload.ts` (`fetchExamForClient`, `fetchExamForReview`) · `_shared/exam-sections.ts` (`filterToParts`) · `_shared/signed-urls.ts` (`signMediaPaths`) · `_shared/assert-no-secrets.ts`
- Khuôn payload phải soi: `_shared/session-payload.ts` (nhánh đang làm) · `_shared/result-payload.ts` (nhánh đã nộp — chú ý sự BẤT ĐỐI XỨNG của `assertNoSecretsInPayload`)
- `supabase/config.toml:475-482` — khuôn khai `verify_jwt = false` kèm lý do

## Key Insights

**Bốn function, KHÔNG một function `action=...`.**
`edit-exam` dùng `?action=` vì bốn action đó chia chung một gate duy nhất (quyền sở hữu đề). Ở đây thì không: `practice-join` chưa có định danh, ba cái còn lại đã có; và `practice-submit` là function DUY NHẤT được phép trả `correct_answer`. Gộp lại là đặt lối ra của bí mật vào cùng file với ba đường không có bí mật — mất đúng cái tính chất làm `get-result` soi được.

**`practice-submit` là LỐI RA THỨ BA của `correct_answer`**, sau `get-result` và `edit-exam?action=read`. Nó phải được soi kỹ hơn code khác. Ba điều kiện, thiếu một là hỏng:

1. token định danh hợp lệ → bằng không: 403 chung chung
2. lượt luyện thuộc **chính em ấy** → bằng không: 403, **cùng một câu** với token sai
3. `submitted_at` đã được đóng dấu **trong lời gọi này** → mới đọc `fetchExamForReview`

Và điều kiện thứ tư, không suy ra được từ ba cái trên: **lọc theo `scope`**. Xem dưới.

**Lọc review theo `scope` là chỗ dễ sai nhất của cả plan.**
`fetchExamForReview(examId)` trả **cả 200 câu kèm đáp án** — nó không biết gì về part. Luyện Part 5 rồi trả nguyên payload đó nghĩa là em ấy nhận trọn đáp án 200 câu từ một lượt luyện 30 câu. Đúng hàm phải dùng là `filterToParts(review, [attempt.part])` — hàm sẵn có, cùng hàm `session-payload.ts` dùng để chặn đọc Reading sớm. `scope = 'full'` thì không lọc.

`filterToParts` nhận `ExamForClient`; `ExamForReview` là cùng hình dạng cộng thêm cột, nên nó dùng được không cần sửa. **Đừng viết một hàm lọc thứ hai.**

**Comment đầu `fetchExamForReview` đang nói SAI sau phase này.**
Nó viết "CHỈ gọi khi `review_unlocked_at` KHÁC NULL". Từ giờ có caller thứ hai với gate khác hẳn (`practice_enabled` + `submitted_at` + scope). Không sửa comment đó thì file nói dối về chính hàng rào của nó — mà đây là file duy nhất trong dự án nơi `correct_answer` đi ra client. Sửa comment là **một phần của phase**, không phải việc dọn dẹp.

**`practice-start` KHÔNG được tự kiểm `practice_enabled`.**
Kiểm rồi thì hai nơi kiểm, và hai nơi sẽ lệch — bản lệch sẽ là bản không ai test. Cờ đó nằm trong `practice_start_attempt` (phase 01). Function chỉ dịch mã lỗi. Cùng nguyên tắc `join-exam` với `max_uses`.

**Hub trả ĐỀ, không trả lịch sử chi tiết.**
Commission chỉ yêu cầu "thẻ các đề đang mở luyện tập". Số lượt đã luyện mỗi đề là một con số đếm, rẻ và có giá trị (em ấy biết mình đã làm rồi). Điểm từng lần / câu hay sai là việc của **trang GV** (phase 05) — dựng thêm ở đây là hai bản của cùng một báo cáo.

**`practice-hub` KHÔNG lọc theo `is_published`.** Ca dùng chính là đề CŨ đã đóng (phase 01, Key Insights). Lọc theo `is_published` là chặn đúng thứ tính năng này ra đời để làm.

**Không log tên học sinh.** `console.error` chỉ nhận mã lỗi. Tên là credential (nhập lại đúng tên = nhận lại token cũ) — ghi vào log Supabase là ghi credential.

**Ghi chú từ review phase 01 (M1):** `grade_practice_attempt` không tự validate dạng `p_answers` — `jsonb_each_text` lỗi thô nếu không phải object, `j.key::uuid` lỗi cast thô nếu key không phải UUID. Lỗi thô đó KHÔNG theo khuôn `TOKEN: mo ta` nên phase 02 tách sai ở dấu `:` đầu / hoặc rơi xuống nhánh 500 chung. `practice-submit` PHẢI tự lọc `answers` (bỏ key không khớp `UUID_RE`, ép giá trị về string) TRƯỚC khi gọi RPC — coi đây là validate-dạng-dữ-liệu (được phép ở Edge Function, khác validate-nghiệp-vụ bị cấm).

**Signed URL TTL 3 giờ dùng luôn, không hạ.** `signMediaPaths` đã cố định 3 giờ và đó là dư cho full test 2 tiếng. Thêm một tham số TTL để "luyện part chỉ cần 30 phút" là thêm một thứ cấu hình sai được, đổi lấy đúng số không.

## Requirements

### `POST /functions/v1/practice-join` · `verify_jwt = false`

```jsonc
// body
{ "name": "Nguyễn Văn A" }
// 200
{ "identityToken": "<uuid>", "studentName": "Nguyễn Văn A" }
// 4xx
{ "error": "name_not_in_roster" | "name_ambiguous", "message": "<tiếng Việt>" }
```

Luồng: preflight → parse → `name` là string, `btrim` dài 1–120 (sai dạng → `name_not_in_roster`, không nói rõ vì sao) → `rpc('practice_identify')` → dịch mã lỗi.

### `POST /functions/v1/practice-hub` · `verify_jwt = false`

```jsonc
{ "identityToken": "<uuid>" }
// 200
{ "studentName": "…",
  "exams": [ { "id": "…", "title": "…",
               "parts": [1,2,5,6,7],        // part có câu trong đề này
               "hasListening": true,        // có group nào audio_url != null
               "practiceCount": 3 } ] }     // số lượt ĐÃ NỘP của em này, mọi scope
```

`parts` suy từ `questions` (distinct part) — client cần nó để không hiện nút luyện một part rỗng. `exams` sắp theo `created_at desc`.

### `POST /functions/v1/practice-start` · `verify_jwt = false`

```jsonc
{ "identityToken": "<uuid>", "examId": "<uuid>",
  "scope": "part" | "full", "part": 5, "selfTimerSeconds": 1800 }
// 200
{ "practiceAttemptId": "<uuid>",
  "exam": { "id", "title", "duration_listening", "duration_reading" },
  "groups": [ { id, part, order_index, image_path, passages } ],
  "questions": [ … KHÔNG correct_answer, KHÔNG explanation … ],
  "audioSegments": [ { groupId, part, orderIndex, path, durationSeconds } ],
  "selfTimerSeconds": 1800 | null,
  "startedAt": "<iso>" }
```

Luồng:

```
1. tra identityToken → student_id  (select trên practice_identity_tokens)
2. rpc('practice_start_attempt', { p_student_id, p_exam_id, p_scope, p_part, p_self_timer })
3. fetchExamForClient(examId)              ← CỔNG DUY NHẤT, không nhận tham số cột
4. filterToParts(examData, scope === 'full' ? [1..7] : [part])
5. signMediaPaths: ảnh của group đã lọc + audio của group đã lọc CÓ audio_url
   MỘT lời gọi, như session-payload.ts
6. assertNoSecretsInPayload(payload)  ← ném là 500, thà lỗi hơn lộ đáp án
```

**KHÔNG có `intro` (volume/directions), KHÔNG có `timing`, KHÔNG có `savedAnswers`, KHÔNG có `stallCreditSeconds`.** Ba thứ sau thuộc bộ máy deadline server; luyện tập không có deadline server (quyết định #7). Thêm chúng vào đây là mở đường cho một phiên sau nối luyện tập vào `attempt_deadlines`.

`audioSegments` chỉ chứa group **đã lọc** — khác `session-payload.ts` (nó gửi cả timeline ở mọi phase vì màn hình Bắt đầu phải preload trước khi đồng hồ chạy). Luyện tập không có đồng hồ server nên không có lý do gửi audio của part không luyện.

### `POST /functions/v1/practice-submit` · `verify_jwt = false`

```jsonc
{ "identityToken": "<uuid>", "practiceAttemptId": "<uuid>",
  "answers": { "<questionId>": "A", … } }
// 200
{ "scope": "part", "part": 5,
  "score": { "rawCorrect": 24, "rawTotal": 30,
             "scaledListening": null, "scaledReading": null, "total": null },
  "submittedAt": "<iso>",
  "groups":    [ { …, image_path, audio_path, transcript } ],
  "questions": [ { …, correct_answer, explanation, selected, isCorrect } ] }
```

Luồng:

```
1. tra identityToken → student_id
2. đọc practice_attempts theo id; student_id KHÔNG khớp → 403 CHUNG CHUNG (cùng câu token sai)
3. rpc('grade_practice_attempt', { p_attempt_id, p_answers })  → số điểm
4. fetchExamForReview(exam_id)
5. filterToParts(review, scope === 'full' ? [1..7] : [part])     ← ĐIỀU KIỆN THỨ TƯ
6. signMediaPaths ảnh + audio của group đã lọc
7. ghép selected/isCorrect từ practice_answers của lượt này
8. KHÔNG gọi assertNoSecretsInPayload — nhánh này CỐ Ý chứa bí mật
```

Bước 8 là sự bất đối xứng của `result-payload.ts`, lặp lại y nguyên. Ghi comment nói rõ, bằng không phiên sau sẽ "sửa" nó thành gọi và function chết.

Hình dạng `groups`/`questions` **khớp 1:1 nhánh MỞ của `buildResultPayload`** — đó là điều kiện để phase 03 dùng lại `AnswerReview` không sửa một dòng. Đây là ràng buộc hợp đồng, không phải trùng hợp.

### `_shared/practice-identity.ts`

```ts
resolveIdentity(supabase, token: unknown): Promise<{ ok: true; studentId: string; fullName: string }
                                                 | { ok: false }>
```

Ba function dùng nó. Kiểm `UUID_RE` trước khi query. `update last_seen_at` ở đây, một chỗ — để `practice-hub` không phải nhớ làm.

### `supabase/config.toml`

```toml
# Luyện tập. Học sinh vẫn không có tài khoản (§4); định danh là (họ tên) rồi là token
# uuid trong body — cùng lý do như `start-attempt`.
#
# `practice-join` là ENDPOINT GHI THỨ HAI mở cho `anon` (sau `join-exam`). Phanh KHÔNG
# nằm ở `verify_jwt`: nó nằm ở `unique (student_id)` trên `practice_identity_tokens` và
# ở partial unique trên lượt chưa nộp của `practice_attempts` — hai index, không phải
# hai đoạn code. Xem phase 01.
#
# `practice-submit` là LỐI RA THỨ BA của `correct_answer` (sau `get-result` và
# `edit-exam?action=read`). Gate của nó KHÔNG phải `review_unlocked_at` mà là
# `practice_enabled` + `submitted_at` + LỌC THEO SCOPE. Đọc phase 02 trước khi sửa.
[functions.practice-join]
verify_jwt = false
[functions.practice-hub]
verify_jwt = false
[functions.practice-start]
verify_jwt = false
[functions.practice-submit]
verify_jwt = false
```

## Related Code Files

**Tạo:**
- `supabase/functions/practice-join/index.ts`
- `supabase/functions/practice-hub/index.ts`
- `supabase/functions/practice-start/index.ts`
- `supabase/functions/practice-submit/index.ts`
- `supabase/functions/_shared/practice-identity.ts`
- `supabase/functions/_shared/practice-errors.ts` — map mã ASCII → tiếng Việt, dùng chung 4 function
- `scripts/verify-practice-functions.ts`

**Sửa:**
- `supabase/functions/_shared/exam-payload.ts` — **CHỈ comment** đầu `fetchExamForReview`: thêm caller thứ hai và gate của nó. Không đổi một dòng code
- `supabase/config.toml` — 4 khối
- `package.json` — `verify:practice-fn`, nối `verify:all`

## Implementation Steps

1. `_shared/practice-errors.ts` — map 6 mã, một `const`, không chuỗi `if`
2. `_shared/practice-identity.ts` — `resolveIdentity` + `last_seen_at`
3. `practice-join/index.ts` (dưới 90 dòng)
4. `practice-hub/index.ts` (dưới 110 dòng)
5. `practice-start/index.ts` — 6 bước ở trên, có `assertNoSecretsInPayload`
6. `practice-submit/index.ts` — 8 bước ở trên, **KHÔNG** `assertNoSecretsInPayload`, có comment giải thích
7. Sửa comment `fetchExamForReview`
8. 4 khối `config.toml` kèm lý do
9. `scripts/verify-practice-functions.ts` cùng khuôn `verify-join-exam.ts`
10. Restart edge runtime (HANDOFF) rồi `npm run verify:practice-fn`

## Todo List

- [ ] `practice-errors.ts` — 6 mã + fallback 500
- [ ] `practice-identity.ts` — `resolveIdentity`, kiểm UUID trước query, `last_seen_at`
- [ ] `practice-join` — validate dạng, RPC, dịch lỗi, KHÔNG log tên
- [ ] `practice-hub` — danh sách đề + `parts` + `hasListening` + `practiceCount`, KHÔNG lọc `is_published`
- [ ] `practice-start` — `fetchExamForClient` + `filterToParts` + `signMediaPaths` + assert
- [ ] `practice-start` KHÔNG có `intro` / `timing` / `savedAnswers`
- [ ] `practice-submit` — 403 chung chung khi lượt không thuộc em ấy
- [ ] `practice-submit` — **`filterToParts` theo scope** (điều kiện thứ tư)
- [ ] `practice-submit` — hình dạng khớp nhánh MỞ của `buildResultPayload`
- [ ] Comment `fetchExamForReview` nói đúng về caller thứ hai
- [ ] 4 khối `config.toml` + lý do
- [ ] `verify-practice-functions.ts` + npm script + nối `verify:all`

## Success Criteria

- [ ] Tên khớp → 200, có `identityToken`; gọi lại → **cùng token**
- [ ] Tên không khớp → `name_not_in_roster`, message **không chứa** tên nào trong roster
- [ ] `practice-hub` với token rác → 403, KHÔNG 500
- [ ] Đề `practice_enabled = false` → **không xuất hiện** trong hub
- [ ] Đề `is_published = false` + `practice_enabled = true` → **CÓ** trong hub, luyện được
- [ ] `practice-start` scope=part part=5 → **đúng 30 câu**, `groups` toàn part 5
- [ ] `grep` response `practice-start` → **không có** `correct_answer`, `explanation`, `transcript`
- [ ] `practice-submit` cùng lượt đó → **đúng 30 câu** kèm `correct_answer`; **KHÔNG có câu nào của part khác** (đếm, không chỉ grep)
- [ ] `practice-submit` scope=full → 200 câu, `total` là số tra bảng
- [ ] `practice-submit` scope=full trên đề Reading-only → `total: null`, `scaledReading` có số
- [ ] `practice-submit` bằng identityToken của em KHÁC → 403, **cùng message** với token rác
- [ ] `practice-submit` 2 lần → cùng số, `submittedAt` không đổi
- [ ] Body rác (`answers` không phải object, `examId` không phải UUID, body không JSON) → 4xx, không 500
- [ ] Gọi cả 4 function không JWT → chạy được (đúng thiết kế)
- [ ] `name` dài 5000 ký tự → từ chối trước khi tới DB
- [ ] Log của 4 function → không có tên học sinh nào

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Trả đáp án cả đề khi chỉ luyện 1 part | `filterToParts` theo scope + test **đếm số câu**, không chỉ grep |
| `assertNoSecretsInPayload` bị thêm vào `practice-submit` | Comment giải thích tại chỗ; `verify:practice-fn` sẽ đỏ ngay |
| Kiểm `practice_enabled` lặp ở EF rồi lệch với RPC | EF **không** kiểm nghiệp vụ. Chỉ kiểm dạng dữ liệu |
| Lượt của em khác bị chấm/xem | Kiểm `student_id` ở bước 2, 403 chung chung, có test |
| Hình dạng review lệch `buildResultPayload` → phải viết UI mới | Là ràng buộc hợp đồng, có ở Success Criteria phase 03 |
| Ghi tên HS vào log | `console.error` chỉ nhận mã lỗi |
| Bơm request tạo lượt rác | Partial unique ở phase 01. Không thêm rate-limit (YAGNI, lớp 30 em) |

## Security Considerations

- `service_role` key chỉ đọc từ `Deno.env` (NEVER #7)
- `practice-start` đi qua **đúng cổng** `fetchExamForClient` như `start-attempt` → NEVER #1 không có bề mặt mới ở đường đang làm bài
- `practice-submit` là ngoại lệ có chủ đích cho §8, phạm vi hẹp: chỉ đề `practice_enabled`, chỉ sau `submitted_at`, chỉ phần đã làm
- Ba câu từ chối gộp làm một: token rác / lượt của em khác / lượt không tồn tại → cùng 403, cùng message
- `PRACTICE_CLOSED` gộp "đề không tồn tại" với "chưa bật" (phase 01)

## Next Steps

Phase 03 gọi 3 function đầu + `practice-submit` cho part Đọc. Phase 04 thêm part Nghe + full test — **không** thêm function nào, cùng hợp đồng.
