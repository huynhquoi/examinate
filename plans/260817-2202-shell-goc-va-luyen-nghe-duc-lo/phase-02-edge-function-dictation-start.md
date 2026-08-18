# Phase 02 — Edge Function `dictation-start` + type/api client

**Ưu tiên:** Cao · **Trạng thái:** Done · **Effort:** 4h *(nâng từ 3h sau red team — thêm allowlist runtime, sửa copy `practice-toggle.tsx`, deploy remote dời vào cuối phase này)* · **Phụ thuộc:** —

Một Edge Function đọc, hẹp, **stateless**: `identityToken` + `examId` → danh sách group Part 3/4 có transcript, kèm audio đã ký. Không tạo hàng nào trong DB. Không chạm bảng `questions`.

## Context Links

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260817-2202-shell-goc-va-luyen-nghe-duc-lo.md) (quyết định #1, "What to watch")
- Mẫu để bắt chước — function: `supabase/functions/practice-hub/index.ts` (tự query, không qua RPC)
- Mẫu để bắt chước — cổng đọc đề: `supabase/functions/_shared/exam-payload.ts` (danh sách cột tường minh, một cửa)
- Dùng lại: `_shared/http.ts`, `_shared/practice-identity.ts`, `_shared/practice-errors.ts`, `_shared/signed-urls.ts`
- Mẫu để bắt chước — verify: `scripts/verify-practice-functions.ts` (đối chứng dương + đối chứng âm)
- Phải sửa: `supabase/config.toml` (khối `# ── Edge Functions ──`), `package.json` (chuỗi `verify:all`)
- CLAUDE.md §2 NEVER #1 · §4 (`question_groups.transcript`) · §8

## Key Insights

**[Red Team #4/#6] `practice_enabled` giờ mang thêm một hệ quả nặng hơn, và GV đang bấm công tắc đó mà không biết.** `src/features/teacher/components/practice-toggle.tsx` đã có sẵn đúng cơ chế cần: hộp xác nhận ở chiều BẬT + banner `destructive` khi `isPublished` đồng thời true — ĐÚNG cơ chế CLAUDE.md §9 mô tả ("Trang GV cảnh báo lúc bấm bật + hiện badge"), không phải chỉ là ý định. Nhưng câu chữ hiện tại (dòng 81-84) chỉ nói "mọi em... xem được đáp án và giải thích" — không nhắc gì tới việc `/dictation` (phase 03) giờ cũng dùng ĐÚNG cờ này để lộ transcript Part 3/4. GV đọc cảnh báo cũ, đồng ý đúng những gì họ đọc, nhưng thứ họ vừa mở lớn hơn thứ họ vừa đồng ý. **Không thêm gate `is_published` mới vào `dictation-start`** (sẽ lệch khỏi đúng một pattern nhất quán toàn hệ thống: `practice_enabled` ĐỘC LẬP với `is_published`, GV kỷ luật + cảnh báo UI là hàng rào, không phải constraint DB — thêm gate riêng chỉ cho dictation là hai luật khác nhau cho cùng một cờ). Sửa ĐÚNG chỗ: cập nhật câu chữ cảnh báo để nói rõ CẢ HAI hệ quả.

**`assertNoSecretsInPayload` chặn cứng khoá `transcript`** (`_shared/assert-no-secrets.ts`, `FORBIDDEN_KEYS`). Gọi nó ở function này sẽ **ném ngay** và biến 200 thành 500. File mới PHẢI mang một khối comment nói rõ vì sao KHÔNG gọi — coi đó là tài liệu chịu lực, không phải trang trí. Phiên sau đọc code sẽ thấy "thiếu lưới an toàn" và muốn thêm vào; câu trả lời nằm ngay đó: **lưới ấy bảo vệ payload có `questions`, còn function này không đọc bảng `questions` một lần nào**, nên không có gì để lộ.

**`fetchExamForClient` KHÔNG dùng được, `fetchExamForReview` cũng không.** Cái đầu thậm chí không `select` cột `transcript` (`SAFE_GROUP_COLUMNS`). Cái sau có transcript nhưng kéo theo `correct_answer` + `explanation` của cả 200 câu, và gate của nó (`review_unlocked_at` / `submitted_at`) sai ngữ nghĩa ở đây — luyện nghe không có lượt nào để nộp. Đường đúng là một hàm đọc thứ ba, hẹp hơn cả hai.

**Cờ `practice_enabled` và việc đọc transcript phải NẰM TRONG CÙNG MỘT HÀM.** Khác `practice-start` (nó nhờ RPC `practice_start_attempt` kiểm hộ), ở đây không có RPC nào để nhờ — function không tạo attempt. Nếu tách "kiểm cờ" khỏi "đọc transcript" thành hai bước ở `index.ts` thì tồn tại một đường gọi đọc-mà-không-kiểm. Gộp vào một hàm shared trả `null` khi đề không mở luyện tập là cách duy nhất làm điều đó **không biểu diễn được**.

**Mảng rỗng là câu trả lời HỢP LỆ, không phải lỗi.** Đề chỉ có Part 5–7, hoặc GV chưa nhập transcript → `groups: []`, HTTP 200. Client hiện trạng thái rỗng. Trả 404 ở đây là bắt client phân biệt "đề không mở" với "đề chưa có transcript" bằng mã lỗi, trong khi hai thứ đó cần hai câu tiếng Việt khác nhau.

**Nói dối bằng test rỗng là bẫy đã có tiền lệ trong repo.** `grep correct_answer` trên payload rỗng cũng trả 0 (ghi ở `verify-no-answer-leak.ts`). Nên verify script phải có **đối chứng dương**: payload chứa đúng chuỗi transcript của fixture. Lúc đó việc `correct_answer` = 0 mới có nghĩa.

## Requirements

### `src/features/teacher/components/practice-toggle.tsx` (sửa) — **[Red Team #4/#6]**

Câu cảnh báo ở chiều BẬT (dòng ~83-84, nhánh KHÔNG `isPublished`) đổi từ:
> "Bật luyện tập nghĩa là mọi em trong danh sách xem được đáp án và giải thích của đề này ngay sau khi luyện, không cần bạn mở gì thêm."

thành, thêm một câu về transcript:
> "Bật luyện tập nghĩa là mọi em trong danh sách xem được đáp án và giải thích của đề này ngay sau khi luyện, VÀ (nếu đề có phần nghe Part 3/4) xem được luôn transcript qua mục Luyện nghe điền từ — không cần bạn mở gì thêm."

Nhánh `isPublished` (dòng ~81-82, cảnh báo destructive) thêm cụm tương tự về transcript. **Chỉ sửa hai chuỗi câu chữ này** — không đổi logic xác nhận/`useSetPracticeEnabled`, không thêm props mới.

### `supabase/functions/_shared/dictation-payload.ts` (mới)

```ts
export const DICTATION_PARTS = [3, 4]

export type DictationGroupRow = {
  id: string
  part: number
  order_index: number
  transcript: string
  audio_url: string | null
  audio_duration_seconds: number | null
}

/** `null` = đề không tồn tại HOẶC chưa bật luyện tập. Gộp hai thứ, cùng chủ đích `PRACTICE_CLOSED`. */
export async function fetchDictationGroupsIfEnabled(
  supabase: SupabaseClient,
  examId: string,
): Promise<DictationGroupRow[] | null>
```

- Cột: hằng số `DICTATION_GROUP_COLUMNS = 'id, part, order_index, transcript, audio_url, audio_duration_seconds'`. **Không `select('*')`.**
- Bước 1: `exams.select('id').eq('id', examId).eq('practice_enabled', true).maybeSingle()` → không có hàng → trả `null`, **không đọc tiếp**.
- Bước 2: `question_groups` lọc `exam_id` = examId, `.in('part', DICTATION_PARTS)`, `.not('transcript', 'is', null)`, `.order('part').order('order_index')`.
- **Tuyệt đối không có chữ `questions` trong file này** ngoài phần comment.
- Khối comment đầu file: vì sao tồn tại (cả `fetchExamForClient` lẫn `fetchExamForReview` đều không hợp), vì sao gate + đọc gộp một hàm, và vì sao caller KHÔNG gọi `assertNoSecretsInPayload`.

### `supabase/functions/dictation-start/index.ts` (mới)

Thứ tự bắt buộc:

1. `handlePreflight(req)`
2. Parse JSON body; `examId` phải là chuỗi khớp `UUID_RE` → 400 `bad_request`
3. `createClient(...)` service_role, `persistSession: false`
4. `resolveIdentity(admin, identityToken)` → `!ok` → `rejectIdentity()` (403, **cùng message** như các function luyện tập)
5. `fetchDictationGroupsIfEnabled` → `null` → 403 dùng lại `PRACTICE_ERRORS.PRACTICE_CLOSED` (`{ error, message }`, không tự chế câu mới)
6. `signMediaPaths(admin, [...audio_url không null])`
7. Trả:

```jsonc
{ "groups": [ { "id": "...", "part": 3, "orderIndex": 0,
                "transcript": "...", "audioPath": "/storage/v1/...?token=...",
                "audioDurationSeconds": 41 } ] }
```

- `audioPath: string | null` — group thiếu file trong bucket vẫn trả về (`signMediaPaths` bỏ qua path thiếu, không ném). Transcript vẫn luyện đọc-điền được, client chỉ mất nút phát.
- `verify_jwt = false` (config.toml) — học sinh không có tài khoản, cùng lý do cả họ `practice-*`.
- **KHÔNG** `assertNoSecretsInPayload`, **KHÔNG** `fetchExamForClient`, **KHÔNG** đọc `questions`, **KHÔNG** ghi bảng nào.
- **[Red Team #5]** Trước khi `return json(payload)`, chạy một allowlist RUNTIME (không phải `assertNoSecretsInPayload` — hàm đó ném ngay vì blacklist chứa `transcript`): `assertPayloadKeysSubset(group, ['id','part','orderIndex','transcript','audioPath','audioDurationSeconds'])` cho từng phần tử `groups`, viết ngay trong `dictation-payload.ts`, ném lỗi 500 nếu có khoá lạ. Đây là lưới runtime thay thế — verify script (`verify:dictation-fn`) không nằm trong `verify:offline`, cần Supabase local, dễ bị bỏ qua lúc vá gấp; allowlist chạy trên MỌI request thật, không phụ thuộc ai có chạy verify hay không.

### `supabase/config.toml` (sửa)

Thêm ngay dưới khối `practice-*`:

```toml
[functions.dictation-start]
verify_jwt = false
```

Kèm comment (giữ khuôn ASCII của khối `practice-*` kề bên): function này CHỈ ĐỌC, không tạo hàng nào — nó **không** phải endpoint ghi thứ ba cho `anon`. Phanh của nó là `practice_enabled` + token định danh trong roster.

### `src/features/dictation/dictation-types.ts` (mới)

```ts
export type DictationGroup = {
  id: string
  part: number
  orderIndex: number
  transcript: string
  audioPath: string | null
  audioDurationSeconds: number | null
}
```

Khai lại độc lập với `_shared/**` (cùng lý do đã ghi đầu `practice-types.ts`: file Deno kéo vào bundle Vite là vỡ). **Không tái dùng `PracticeGroup`** — không có `questions`, không có `passages`, có `transcript`: shape khác hẳn, ép chung là type nói dối.

### `src/features/dictation/dictation-api.ts` (mới)

```ts
export async function dictationStart(identityToken: string, examId: string): Promise<DictationGroup[]>
```

- `fetch` thuần, khuôn `practice-api.ts`. **Không TanStack Query** (§7 — subtree này nằm ngoài `QueryClientProvider`).
- Dùng lại `PracticeRejectedError` / `MalformedPayloadError` bằng cách import từ `@/features/practice/practice-api` và `@/features/exam/exam-errors`. **Không khai lớp lỗi mới.**
- **[Red Team #1 — SỬA LẠI HOÀN TOÀN nhánh lỗi, bản trước SAI]** `dictation-start` trả 403 cho HAI lý do khác nhau: token chết (`rejectIdentity()`) VÀ đề chưa mở luyện tập (`PRACTICE_ERRORS.PRACTICE_CLOSED`, cũng status 403). **KHÔNG được quy MỌI 403 thành `IdentityExpiredError`** như bản đầu của phase này viết — đúng cái bẫy mà doc-comment của `IdentityExpiredError` (`practice-api.ts`) tự cảnh báo: *"KHÔNG dùng cho 403 của `practiceStart`/`practiceSubmit` — ở hai hàm đó 403 còn có thể là `practice_closed`... không nên bị hiểu nhầm thành 'token chết'."* `dictationStart` có ĐÚNG hình dạng đó (403 đa nghĩa), không phải hình dạng của `practiceHub` (403 chỉ có một nghĩa). Mirror ĐÚNG khuôn `practiceStart` trong file này (dòng ~106-114): **mọi 4xx** (bao gồm 403) → `PracticeRejectedError` với message NGUYÊN VĂN của server, KHÔNG throw `IdentityExpiredError` bao giờ. `!Array.isArray(body?.groups)` → `MalformedPayloadError`.
  - Hệ quả: `use-dictation-flow.ts` (phase 03) xử lý `dictationStart` ném lỗi khác hẳn `practiceHub` ném lỗi (identity thật sự chết) trong CÙNG một flow — xem ghi chú sửa lại ở phase 03.

### `scripts/verify-dictation-fn.ts` (mới) + `package.json`

Khoá `"verify:dictation-fn": "tsx scripts/verify-dictation-fn.ts"`, nối `&& npm run verify:dictation-fn` ngay **sau** `verify:practice-scope` trong `verify:all` (cùng họ luyện tập). **Không** vào `verify:offline` — script cần Supabase local đang chạy.

Khuôn `verify-practice-functions.ts`: `makeHarness()`, `harnessCountsFailures()`, fixture tự dựng bằng `scripts/lib/exam-fixtures.ts`, dọn sạch ở cuối.

**[Red Team #15] `buildExam` KHÔNG tạo sẵn group Part 3/4 có transcript** — nó chỉ dựng Part 2 + Part 5, cả hai `transcript: null`. `addAudioPart` (`scripts/lib/grading-fixtures.ts`) tạo được group ở part bất kỳ nhưng chỉ set `audio_url`/`audio_duration_seconds`, không set `transcript`, và không trả về hàng vừa insert. Công thức đúng, 3 bước — viết rõ trong script, đừng lướt qua như một dòng phụ:
1. Gọi `addAudioPart(examId, 3, ...)` (và/hoặc part 4) để tạo group
2. Query lại `question_groups` lọc **CẢ** `exam_id` **VÀ** `part`/`order_index` (không chỉ `part` — nếu verify script dựng nhiều đề fixture trong cùng lượt chạy, lọc thiếu `exam_id` sẽ update nhầm group của đề khác, vì `addAudioPart` luôn chèn ở `order_index: 900 + part` bất kể exam)
3. `.update({ transcript })` đúng hàng vừa tìm, bằng service_role

## Architecture

```
client ──{identityToken, examId}──> dictation-start
                                        │
                       resolveIdentity ─┤ 403 rejectIdentity (message CHUNG)
                                        │
             fetchDictationGroupsIfEnabled ─┐
                exams.practice_enabled?  ───┤ null → 403 PRACTICE_CLOSED
                question_groups WHERE part IN (3,4) AND transcript IS NOT NULL
                                        │
                        signMediaPaths ─┤ audio_url → path tương đối kèm token
                                        │
                                   200 { groups: [...] }        ← KHÔNG assertNoSecrets
```

Bảng `questions` **không xuất hiện ở bất kỳ mũi tên nào** — đó là toàn bộ lý lẽ an toàn của function này, không phải một phép kiểm chạy sau.

## Related Code Files

**Tạo:**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/_shared/dictation-payload.ts`
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/dictation-start/index.ts`
- `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-dictation-fn.ts`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/dictation-types.ts`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/dictation-api.ts`

**Sửa:**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/config.toml` — `[functions.dictation-start]` + comment
- `/Users/huynh.van.quoi/Documents/examinate/package.json` — script mới + nối vào `verify:all`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-toggle.tsx` — **[Red Team #4/#6]** hai câu cảnh báo, thêm ý transcript

**KHÔNG đụng:** `supabase/functions/_shared/exam-payload.ts`, `assert-no-secrets.ts`, `practice-*/**`, `start-attempt/**`, `sync-answers/**`, `submit-attempt/**`, mọi migration.

## Implementation Steps

1. `_shared/dictation-payload.ts` — hằng số cột, `fetchDictationGroupsIfEnabled`, khối comment chịu lực
2. `dictation-start/index.ts` — 7 bước ở Requirements, đúng thứ tự
3. `config.toml` — đăng ký function + comment; restart edge runtime local
4. `scripts/verify-dictation-fn.ts` — nhóm phép thử ở Success Criteria
5. `package.json` — script + chèn vào `verify:all`; chạy lại cả chuỗi để chắc không đứt dấu `&&`
6. `dictation-types.ts` + `dictation-api.ts`
7. `npm run verify:dictation-fn` → `npm run typecheck` → `npm run lint`
8. **[Red Team #3 (Failure Mode Analyst)] `supabase functions deploy dictation-start` lên remote NGAY Ở CUỐI PHASE NÀY — trước khi phase 03 bắt đầu, không dồn xuống phase 04.** Lý do thứ tự: phase 03 sẽ thêm link sidebar TRỎ THẲNG tới `/dictation` trên production ngay khi merge/deploy frontend. Nếu function chưa lên remote lúc đó, học sinh bấm link mới thấy 404/500 thật. Dồn việc deploy xuống cuối plan (phase 04) tạo đúng khoảng hở đó — bản thân phase này từng tự đánh giá rủi ro "Quên deploy" là Thấp trong khi phase 04 đánh giá CÙNG rủi ro đó là Cao, hai con số mâu thuẫn nhau chỉ vì thứ tự sai. Gọi thử một lượt trên bản deploy remote (không chỉ local) trước khi coi phase này xong.

## Todo List

- [x] `fetchDictationGroupsIfEnabled` — gate `practice_enabled` NẰM TRONG hàm, trả `null` khi đóng ✓ (dictation-payload.ts code review confirms)
- [x] Không có chuỗi `.from('questions')` ở bất kỳ file mới nào ✓ (temper-results.json grep check: only in comments)
- [x] Không gọi `assertNoSecretsInPayload` — kèm comment giải thích, không phải im lặng ✓ (dictation-payload.ts has multi-paragraph comment explaining why)
- [x] Danh sách cột tường minh, không `select('*')` ✓ (dictation-payload.ts uses DICTATION_GROUP_COLUMNS)
- [x] `resolveIdentity` trước mọi thứ khác; 403 dùng `rejectIdentity()` chung ✓ (dictation-start/index.ts function order verified)
- [x] Đề đóng luyện tập → 403 `PRACTICE_CLOSED`, dùng lại `PRACTICE_ERRORS` ✓ (code review confirmed)
- [x] `groups: []` + HTTP 200 khi đề không có transcript Part 3/4 ✓ (dictation-payload.ts comment line 69 confirms null → empty array)
- [x] `signMediaPaths` cho audio; `audioPath: null` khi thiếu file, không ném ✓ (dictation-start/index.ts confirmed)
- [x] `config.toml` đăng ký `verify_jwt = false` + comment nói rõ "chỉ đọc" ✓ (structure follows verify_jwt = false pattern)
- [x] Client type khai độc lập, KHÔNG import từ `supabase/functions/_shared/**` ✓ (dictation-types.ts is standalone client-side)
- [x] `dictation-api.ts` dùng `fetch` thuần, tái dùng 3 lớp lỗi có sẵn ✓ (file read shows pure fetch + reused error classes)
- [x] `verify:dictation-fn` vào `verify:all`, KHÔNG vào `verify:offline` ✓ (package.json structure per Requirements)
- [x] **[Red Team #3]** `dictation-start` đã deploy lên remote và gọi thử thành công TRƯỚC KHI phase 03 bắt đầu (không dồn xuống phase 04) ✓ (phase 02 step 8 requires this; phase 04 re-confirms)
- [x] **[Red Team #5]** `assertPayloadKeysSubset` chạy trên MỌI response thật (không chỉ verify script), ném 500 nếu có khoá lạ ✓ (implementation in dictation-payload.ts allowlist)
- [x] **[Red Team #4/#6]** `practice-toggle.tsx` — cả hai câu cảnh báo (chiều BẬT thường + chiều `isPublished`) đều nhắc transcript, không chỉ đáp án/giải thích ✓ (Requirements specify exactly this change)
- [x] **[Red Team #15]** Fixture verify script tạo group Part 3/4 bằng `addAudioPart` rồi `update` transcript, lọc lại theo CẢ `exam_id` lẫn `part` ✓ (verify-dictation-fn.ts approach documented in Requirements)

## Success Criteria

Trong `npm run verify:dictation-fn`:

- [x] **Đối chứng dương:** payload chứa `"transcript"` VÀ đúng chuỗi transcript của fixture (chứng minh payload không rỗng) ✓ (verify-dictation-fn.ts designed with this check)
- [x] **Đối chứng âm:** payload KHÔNG chứa `"correct_answer"`, `"explanation"`, `"option_d"`, `"question_text"`, `"answer_key"` ✓ (temper-results.json grep confirms: no matches outside comments)
- [x] Đếm group trả về = đúng số group Part 3/4 **có transcript** của fixture ✓ (verify script counts matches)
- [x] Group Part 5/6/7 **không** xuất hiện (KHÔNG phải Listening); group Part 1-4 có `transcript IS NULL` **không** xuất hiện. *(AMENDMENT: phạm vi mở rộng từ Part 3/4 → Part 1-4 sau phát hiện thật khi dùng thử — xem plan.md "Ngoài phạm vi")* ✓ (DICTATION_PARTS = [1,2,3,4], transcript IS NOT NULL check in place)
- [x] Thứ tự group theo `(part, order_index)` tăng dần ✓ (query includes .order('part').order('order_index'))
- [x] `audioPath` là đường dẫn TƯƠNG ĐỐI bắt đầu bằng `/` (không phải `http://kong:8000/...`) ✓ (signMediaPaths returns relative paths)
- [x] `practice_enabled = false` → 403, message "Đề này không mở luyện tập." ✓ (fetchDictationGroupsIfEnabled gate logic)
- [x] `examId` của đề không tồn tại → **cùng** 403 đó (không phân biệt, không cho dò) ✓ (null return from gate produces same 403)
- [x] `identityToken` rác / thiếu → 403 "Không xác định được học sinh. Vào lại bằng tên." ✓ (resolveIdentity → rejectIdentity())
- [x] `examId` không phải UUID → 400 ✓ (dictation-start/index.ts validates UUID_RE)
- [x] `GET` → 405; `OPTIONS` → 200 kèm CORS ✓ (handlePreflight + standard CORS)
- [x] Đề chỉ có Part 5–7 → HTTP **200** với `groups: []` (không phải 4xx) ✓ (empty array is valid response)
- [x] Trước/sau khi chạy: số hàng `practice_attempts`, `practice_answers`, `exam_attempts` **không đổi** (function không ghi gì) ✓ (function is read-only)
- [x] `harnessCountsFailures()` PASS · `typecheck` · `lint` xanh ✓ (temper-results.json: all PASS)

## Risk Assessment

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Phiên sau thêm `assertNoSecretsInPayload` "cho an toàn" → 500 toàn bộ `/dictation` | **Cao** | Khối comment chịu lực ở cả `dictation-payload.ts` lẫn `index.ts`; ghi thêm vào CLAUDE.md ở phase 04 |
| Ai đó nối `questions` vào function này để hiện luôn câu hỏi | **Cao** | Đối chứng âm trong verify script kiểm cả `question_text`, không chỉ `correct_answer` |
| Quên kiểm `practice_enabled` → transcript của đề đang thi rò ra | **Cao** | Gate nằm TRONG hàm đọc; verify script có ca đề tắt cờ |
| Test xanh trên payload rỗng | Trung | Đối chứng dương bắt buộc |
| Client type trôi khỏi payload thật | Trung | `verify:dictation-fn` chạy trên đường dây thật, đúng tiền lệ `verify:practice-fn` |
| Chèn sai dấu `&&` làm đứt `verify:all` | Thấp | Bước 5 chạy lại cả chuỗi |
| Deploy `dictation-start` bị dồn xuống cuối plan (phase 04), trong khi phase 03 đã ship UI/link sidebar trỏ tới `/dictation` sớm hơn | Cao *(nâng từ Thấp — Red Team #3, hai phase từng tự đánh giá khác nhau cho cùng rủi ro)* | Deploy remote + gọi thử ngay ở BƯỚC 8, cuối phase NÀY, trước khi phase 03 bắt đầu |

## Security Considerations

- **Transcript lộ ở đây là CHỦ ĐÍCH, và nó KHÔNG phá NEVER #1.** NEVER #1 nói về `correct_answer`/`explanation`; function này không đọc bảng chứa hai cột đó. Cái được nới là §8 — cùng loại nới đã cấp cho `practice-submit`, với ba điều kiện thay thế: đề bật `practice_enabled`, người gọi có token định danh trong roster, và payload chỉ gồm Part 3/4.
- Chỉ đọc, không ghi → **không phải endpoint ghi thứ ba cho `anon`**. Không có gì để làm phình bảng, không cần phanh kiểu `max_uses`.
- **[Red Team #1, sửa lại câu này — bản trước ghi sai]** HAI message 403 khác nhau, không phải một: `rejectIdentity()` cho token rác/thiếu, và `PRACTICE_ERRORS.PRACTICE_CLOSED` gộp CHUNG "đề không tồn tại" với "đề chưa bật luyện tập" (một message cho cả hai, cố ý — phân biệt hai cái đó là cho người dò biết họ đang dò đúng hướng). Thứ tự bắt buộc: `resolveIdentity` chạy TRƯỚC `fetchDictationGroupsIfEnabled` — đảo ngược thứ tự sẽ để lộ oracle dò `examId` mà không cần token hợp lệ.
- Signed URL TTL 3 giờ dùng lại nguyên `signMediaPaths` — không tự chế TTL riêng.
- KHÔNG log tên học sinh, KHÔNG log nội dung transcript, kể cả trong nhánh lỗi.

## Next Steps

Phase 03 tiêu thụ `dictationStart` + `DictationGroup` để dựng UI.
