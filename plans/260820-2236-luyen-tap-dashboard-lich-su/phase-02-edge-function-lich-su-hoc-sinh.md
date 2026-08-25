# Phase 02 — Edge Function lịch sử cho học sinh

## Context Links

- [plan.md](./plan.md) · [brainstorm](../reports/brainstorm-260820-2226-practice-dashboard-history.md)
- Identity helper dùng chung (BẮT BUỘC tái dùng): `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/_shared/practice-identity.ts`
- Nguồn để trích xuất payload xem lại: `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-submit/index.ts` (dòng 131-194)
- Comment cần cập nhật: `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-hub/index.ts` (dòng 7-10)
- Khuôn function nhiều action: `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/edit-exam/` (`index.ts` + `*-action.ts`)
- Khuôn verify script: `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-practice-functions.ts`, `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-dictation-fn.ts`
- CLAUDE.md §2 (NEVER #1/#2/#8), §4, §8

## Overview

- **Priority:** P1 trong plan (P4 phụ thuộc trực tiếp)
- **Status:** Pending
- **Effort:** 3h
- **Mô tả:** Edge Function MỚI `practice-history` với 2 action (`list` / `detail`), gác bằng
  `identityToken`. Kèm một bước trích xuất DRY có chủ đích: tách logic dựng payload xem lại từ
  `practice-submit` ra `_shared/practice-review-payload.ts` để cả hai đường dùng chung.

## Key Insights

- **Function MỚI, KHÔNG thêm action vào `practice-hub`.** Ba lý do, theo thứ tự sức nặng:
  1. `PracticeShell` gọi `practiceHub` **mỗi lần mount shell**, chỉ để lấy tên hiển thị
     (`useShellStudentName`, `practice-shell.tsx` dòng 80-100). Đó là đường nóng nhất của khu học
     sinh. Nhồi lịch sử + payload xem lại vào cùng file là làm nặng đúng chỗ không được nặng.
  2. Comment đầu `practice-hub/index.ts` (dòng 7-10) **tuyên bố dứt khoát** nó không trả lịch sử
     chi tiết. Thêm vào đó nghĩa là xoá một quyết định đã ghi — nếu quyết định đó sai thì phải nói
     rõ sai ở đâu, mà nó không sai: nó chỉ chưa lường tới nhu cầu của HS.
  3. Action `detail` cần `fetchExamForReview` + `filterToParts` + `signMediaPaths` — bộ máy hoàn
     toàn khác `practice-hub`. Ghép vào là một file làm hai việc không liên quan.
  → Đổi lại: **phải sửa comment dòng 7-10 của `practice-hub`** để trỏ sang function mới, bằng
  không phiên sau đọc thấy "không có lịch sử ở đây" và tưởng tính năng chưa tồn tại.
- **`buildPracticeReviewPayload` là trích xuất CÓ CHỦ ĐÍCH, không phải refactor tiện tay.** Logic
  ở `practice-submit` dòng 135-188 là **chỗ DUY NHẤT** trong chế độ luyện tập biết join sang
  `questions` để lấy `correct_answer`/`explanation` rồi lọc theo scope. Viết bản thứ hai cho action
  `detail` là tạo bản sao của **cổng bảo mật** — hai bản sẽ lệch nhau, và bản lệch là bản không ai
  test. **Hành vi và hình dạng response của `practice-submit` PHẢI không đổi một byte** sau khi
  trích xuất (P5 chứng minh bằng `verify:practice-fn` cũ vẫn xanh).
- **Helper tự chịu trách nhiệm kiểm chủ sở hữu + `submitted_at` + tự đọc hàng `practice_attempts`
  — KHÔNG nhận `attempt`/`score` đã dựng sẵn từ caller.** Bản đầu của thiết kế này để 2 kiểm đó ở
  `detail-action.ts`, còn helper tin nguyên hàng caller đưa vào — an toàn theo KỶ LUẬT của caller,
  không phải theo CẤU TRÚC. Một caller thứ ba sau này (endpoint debug, tool export...) gọi thẳng
  helper mà quên 2 kiểm đó là lộ đáp án ngay. Sửa: `buildPracticeReviewPayload(admin, studentId,
  attemptId)` tự `select` hàng `practice_attempts`, tự kiểm `student_id === studentId` và
  `submitted_at is not null`, throw lỗi tương ứng nếu sai — **an toàn theo cấu trúc, không theo
  caller**. Xem "Dòng dữ liệu" bên dưới, đã đổi theo thiết kế này.
- **Cùng một hàm giải quyết luôn Finding "score bị dựng 2 lần".** Vì helper tự đọc lại hàng
  `practice_attempts` (đã được `grade_practice_attempt`/RPC ghi đè TRƯỚC khi helper được gọi ở cả
  hai caller), nó có thể tự dựng `score` từ CHÍNH hàng đó bằng một hàm con `mapAttemptRowToScore`
  — không còn "hai nguồn số, một hình dạng payload" (một từ RPC camelCase, một hand-roll snake_case)
  như thiết kế trước. `practice-submit` không cần tự dựng `score` nữa — gọi RPC chấm điểm xong,
  gọi thẳng helper, nhận về `score` đã đúng hình dạng.
- **`filterToParts` được ép kiểu qua `unknown`** ở `practice-submit` dòng 144 kèm comment giải
  thích. Chuyển nguyên vẹn cả phép ép lẫn comment vào helper — đừng "dọn" nó.
- **KHÔNG gọi `assertNoSecretsInPayload`** ở action `detail`, cùng lý do `practice-submit`
  (dòng 190-193): nhánh này CỐ Ý chứa `correct_answer`/`explanation`. Gọi vào là 500 toàn bộ.
  Ghi comment y khuôn ở helper để phiên sau không "sửa".
- **Payload rows dùng snake_case, envelope dùng camelCase** — đó là quy ước ĐANG CÓ, không phải
  thứ mới: `practice-start` trả `practiceAttemptId`/`audioSegments` (envelope, camel) cạnh
  `question_text`/`option_a`/`order_index` (row, snake). Action `list` vì vậy trả
  `{ attempts: [{ attempt_id, exam_id, exam_title, scope, parts, started_at, submitted_at,
  raw_correct, raw_total, total_score }] }` — **khớp Y NGUYÊN `PracticeAttemptRow`** để P4 dùng
  lại bảng đã có, không cần hàm map.
- Action `list` **có** trả lượt chưa nộp (bỏ dở) — giống `practice_history` phía GV. Đó là thông
  tin thật (em ấy đã mở rồi bỏ), bảng đã có cột mờ + nhãn "bỏ dở" xử lý sẵn.

## Requirements

**Functional**
- `POST practice-history` body `{ identityToken, action: 'list', examId?: string|null }`
  → `{ attempts: PracticeAttemptRow[] }`, sắp `started_at desc`, **chỉ của em resolve từ token**.
- `POST practice-history` body `{ identityToken, action: 'detail', practiceAttemptId }`
  → payload **cùng hình dạng `PracticeResult`** mà `practice-submit` trả (`scope`, `parts`,
  `score`, `submittedAt`, `groups`, `questions`) → P4 dùng lại `AnswerReview` + `ScoreLine`.
- Từ chối: token rác / lượt của em khác / lượt không tồn tại → **cùng một** 403 `invalid_identity`
  (`rejectIdentity()`), không phân biệt.
- Lượt **chưa nộp** (`submitted_at is null`) gọi `detail` → 403 cùng thông điệp (không có gì để
  xem lại, và §8 đòi `submitted_at`).

**Non-functional**
- Mỗi file `.ts` dưới 200 dòng (`development-rules.md`) → tách theo khuôn `edit-exam/`.
- `verify_jwt` = false (HS không có tài khoản) — khai trong `supabase/config.toml` y như 4 function
  luyện tập hiện có.
- Không log tên HS ở bất kỳ đâu (tên là credential, §4).

## Architecture

```
Client HS (fetch thuần, KHÔNG TanStack Query — §7)
   │  POST /functions/v1/practice-history  { identityToken, action, ... }
   ▼
practice-history/index.ts
   │  ① handlePreflight
   │  ② resolveIdentity(admin, identityToken) → studentId | reject 403
   │  ③ switch(action): 'list' | 'detail' | khác → 400 bad_request
   ├──► list-action.ts
   │      practice_attempts join exams
   │      where student_id = <TỪ TOKEN>  [and exam_id = examId]
   │      order by started_at desc limit 200   → rows snake_case
   └──► detail-action.ts
          validate practiceAttemptId khớp UUID_RE → reject 403
          try { buildPracticeReviewPayload(admin, studentId, attemptId) }
          catch (lỗi từ chối)   → reject 403 (cùng thông điệp, xem Requirements)
          catch (lỗi bất ngờ)   → 500 server_error (KHÔNG để lộ ra Deno.serve chưa bắt)
          → PracticeResult (CÓ correct_answer/explanation, ĐÚNG phạm vi đã luyện)
```

**`buildPracticeReviewPayload(admin, studentId, attemptId)` — an toàn theo CẤU TRÚC, không theo
caller (dùng chung 2 caller, cả hai đều KHÔNG tự kiểm quyền/tự dựng `score` nữa):**

```
1. select practice_attempts (id, student_id, exam_id, scope, parts, submitted_at,
   raw_correct, raw_total, scaled_listening, scaled_reading, total_score) where id = attemptId
   → không có hàng                        → throw PracticeReviewDenied('not_found')
2. row.student_id !== studentId           → throw PracticeReviewDenied('forbidden')
3. row.submitted_at is null               → throw PracticeReviewDenied('not_submitted')
4. score = mapAttemptRowToScore(row)      — MỘT hàm, MỘT nguồn số (xem Key Insights)
5. fetchExamForReview → filterToParts(scope/parts) → signMediaPaths
   → merge practice_answers theo question_id
6. return { scope, parts, score, submittedAt: row.submitted_at, groups[], questions[] }
   groups[].image_path/audio_path = signed URL (từ image_url/audio_url)
   questions[].selected/isCorrect  = từ practice_answers
```

Bước 5 (join `fetchExamForReview` + ký media) là chỗ có thể throw ngoài ý muốn (đề bị xoá, object
storage lỗi tạm thời) — **toàn bộ hàm helper nằm trong 1 try/catch**, lỗi ở bước 1-3 throw
`PracticeReviewDenied` (caller bắt riêng → 403), lỗi khác rethrow nguyên vẹn (caller bắt chung →
500). Không được để bất kỳ throw nào lọt ra ngoài `Deno.serve` chưa bắt (Finding: `practice-submit`
gốc CÓ try/catch quanh đúng khối này — bản trích xuất phải giữ nguyên, không chỉ giữ phần thân).

`practice-submit` gọi RPC `grade_practice_attempt` (ghi `raw_correct`/.../`total_score` vào hàng)
xong thì gọi thẳng `buildPracticeReviewPayload(admin, studentId, attemptId)` — không tự dựng
`score` nữa, không cần đọc lại RPC result để map field. **Một hàm, một chỗ dựng `score`, dùng ở cả
hai caller** — xoá luôn rủi ro "hai nguồn số lệch nhau khi đổi tên field".

## Related Code Files

**Create**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/_shared/practice-review-payload.ts`
  — export `buildPracticeReviewPayload(admin, studentId, attemptId)` (tự đọc hàng, tự kiểm chủ sở
  hữu/`submitted_at`, tự dựng `score` qua `mapAttemptRowToScore`, toàn thân trong 1 try/catch, throw
  `PracticeReviewDenied('not_found'|'forbidden'|'not_submitted')` cho ca từ chối). Mang theo NGUYÊN
  VĂN comment về phép ép `filterToParts` và comment "KHÔNG gọi `assertNoSecretsInPayload`".
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-history/index.ts`
  — preflight, parse body, `resolveIdentity`, dispatch action.
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-history/list-action.ts`
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-history/detail-action.ts`
- `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-practice-history-fn.ts`
  — E2E trên đường dây thật, khuôn `scripts/verify-practice-functions.ts`.

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-submit/index.ts`
  — thay khối dòng 135-188 bằng lời gọi `buildPracticeReviewPayload(admin, studentId, attemptId)`
  SAU khi RPC `grade_practice_attempt` chạy xong (không tự dựng `score` nữa). Giữ nguyên try/catch
  đã có ở file gốc quanh khối này. **Response không đổi.**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/functions/practice-hub/index.ts`
  — sửa comment dòng 7-10: trỏ sang `practice-history` thay vì "đó là việc của trang GV".
- `/Users/huynh.van.quoi/Documents/examinate/supabase/config.toml`
  — thêm `[functions.practice-history] verify_jwt = false` (đối chiếu khuôn của
  `practice-hub`/`dictation-start` trong cùng file).

**KHÔNG chạm**
- `start-attempt`, `sync-answers`, `submit-attempt`, `start-listening`, `report-stall`,
  `grade_attempt`, cron auto-grade. Thấy mình đang sửa một trong số đó vì lý do lịch sử luyện tập
  → **đã đi chệch, dừng lại** (CLAUDE.md §10).
- `package.json` — Phase 5 sở hữu. Trong phase này chạy verify bằng
  `npx tsx scripts/verify-practice-history-fn.ts`.

## Implementation Steps

1. Đọc `practice-submit/index.ts` dòng **125-194** hết một lượt (rộng hơn bản trước 6 dòng —
   biên THẬT bắt đầu từ khối `try {` bọc ngoài, không phải từ `const scope = ...`). Xác định rõ:
   `try { ... const scope = ... ... return json(payload) } catch (err) { ... return json({error:
   'server_error'},500) }`. Biên trích xuất phải LẤY CẢ try/catch, không chỉ phần thân — bỏ sót
   catch là để exception (media ký lỗi, đọc đề lỗi) lọt ra ngoài `Deno.serve` chưa bắt.
2. Tạo `_shared/practice-review-payload.ts`. Viết `mapAttemptRowToScore(row)` trước (hàm con nhỏ,
   map `raw_correct/raw_total/scaled_listening/scaled_reading/total_score` → hình dạng `score`
   camelCase mà `PracticeResult` cần — MỘT hàm, dùng nội bộ). Viết `buildPracticeReviewPayload(admin,
   studentId, attemptId)`: tự `select` hàng `practice_attempts`, 3 kiểm (not_found/forbidden/
   not_submitted) throw `PracticeReviewDenied`, gọi `mapAttemptRowToScore`, rồi mới tới khối cũ
   (`fetchExamForReview` → `filterToParts` → `signMediaPaths` → merge `practice_answers`). **Toàn
   bộ hàm nằm trong 1 try/catch**: bắt lỗi bất ngờ ở bước join/ký media, rethrow nguyên vẹn (không
   nuốt lỗi) để caller quyết định mã trạng thái. Giữ nguyên mọi comment giải thích cũ (phép ép
   `unknown`, `ALL_PARTS`, lý do không gọi `assertNoSecretsInPayload`).
3. Sửa `practice-submit/index.ts`: sau khi RPC `grade_practice_attempt` trả về, gọi
   `buildPracticeReviewPayload(admin, studentId, attemptId)` trong đúng khối try/catch đã có ở
   file gốc (không tạo try/catch mới, không xoá try/catch cũ). Không tự dựng `score` nữa — xoá
   đoạn map field cũ. Diff phải là **giảm dòng**, không thêm hành vi mới.
4. Chạy `npx tsx scripts/verify-practice-functions.ts` + `npx tsx scripts/verify-practice-scope.ts`
   → phải XANH **trước khi viết function mới**. Đây là cửa an toàn của bước trích xuất; đi tiếp
   khi nó đỏ là trộn hai loại lỗi vào nhau. Thêm 1 ca thủ công ở bước này: sửa tạm `exam_id` của 1
   `question_group` thành UUID không tồn tại → nộp bài → xác nhận response là 500 `server_error`
   có kiểm soát, không phải lỗi network/timeout do exception lọt ra ngoài. Trả lại `exam_id` đúng
   sau khi kiểm.
5. Tạo `practice-history/index.ts`: preflight → parse JSON (lỗi → 400) → `createClient` service_role
   → `resolveIdentity` → `switch (action)`; action lạ → 400 `bad_request`.
6. `list-action.ts`: validate `examId` (nếu có) khớp `UUID_RE`, sai → 400. Query
   `practice_attempts` select `id, exam_id, scope, parts, started_at, submitted_at, raw_correct,
   raw_total, total_score` + join `exams(title)`, `eq('student_id', studentId)`,
   optional `eq('exam_id', examId)`, `order('started_at', { ascending: false })`,
   **`.limit(200)`** (luyện tập làm lại vô hạn — không cap thì 1 em luyện nhiều năm kéo về một
   mảng không giới hạn). Map sang snake_case đúng tên `PracticeAttemptRow` (`attempt_id` ← `id`,
   `exam_title` ← `exams.title`).
7. `detail-action.ts`: validate `practiceAttemptId` khớp `UUID_RE` (sai → `rejectIdentity()`, cùng
   khuôn `practice-submit` dòng 89-91). Gọi `buildPracticeReviewPayload(admin, studentId,
   practiceAttemptId)` trong try/catch: bắt `PracticeReviewDenied` → `rejectIdentity()` (403, cùng
   thông điệp bất kể lý do); bắt lỗi khác → `json({error:'server_error'},500)`. File này KHÔNG tự
   kiểm chủ sở hữu/`submitted_at` nữa — helper đã tự kiểm (xem Architecture). **Không kiểm
   `practice_enabled`** — xem "Quyết định đã chốt" dưới Security Considerations: tắt cờ chỉ ẩn đề
   khỏi `practice-hub` (không luyện mới được), không ẩn lịch sử hay chi tiết các lượt đã nộp.
8. Thêm mục `[functions.practice-history]` vào `supabase/config.toml`.
9. **Trước khi dựng fixture:** xác nhận Phase 1 đã chạy xong `db:reset` của nó (bước 9 phase-01),
   hoặc tự chạy `npm run db:reset` một lần ở đây trước khi seed — không seed rồi để Phase 1 chạy
   `db:reset` xoá mất giữa chừng (xem `plan.md` § Dependencies). Restart edge runtime local, thử
   tay bằng `curl` 6 ca: list không examId, list có examId, detail hợp lệ, detail của lượt em
   khác, detail lượt chưa nộp, detail sau khi tắt `practice_enabled`.
10. Viết `scripts/verify-practice-history-fn.ts`: dựng 2 HS + 1 đề `practice_enabled`, mỗi em nộp
    1 lượt; assert (a) list của em A không chứa `attempt_id` của em B, (b) detail lượt em B bằng
    token em A → 403, (c) payload detail **CÓ** `correct_answer` và **CHỈ** câu trong scope
    (đếm số câu = đúng số câu của part đã luyện — cùng phép đếm `verify:practice-scope`),
    (d) list có `examId` chỉ trả lượt của đề đó, (e) token rác → 403, (f) sau khi tắt
    `exams.practice_enabled = false`, `detail` của lượt đã nộp trước đó **vẫn trả 200** (không bị
    chặn) — chứng minh đúng quyết định đã chốt, không phải chỉ "chưa kịp cài kiểm tra", (g)
    `detail.score` của lượt vừa nộp qua `/practice` (đường `practice-submit`) và `detail.score`
    đọc lại qua `practice-history?action=detail` cho **CÙNG** attempt phải **giống nhau từng
    field** — chứng minh `mapAttemptRowToScore` là một nguồn duy nhất, không lệch giữa 2 caller,
    (h) `list` trả về đúng thứ tự `started_at desc` và không vượt 200 dòng khi seed > 200 lượt
    (seed nhanh bằng insert thẳng `practice_attempts` cho ca này, không cần qua flow thật).

## Todo List

- [x] Trích `buildPracticeReviewPayload(admin, studentId, attemptId)` — tự đọc hàng, tự kiểm chủ
      sở hữu/`submitted_at`, tự dựng `score` qua `mapAttemptRowToScore`, toàn thân trong try/catch
      (LẤY CẢ catch gốc của `practice-submit`, không chỉ phần thân)
- [x] `practice-submit` gọi helper SAU khi grade — không tự dựng `score` nữa — response KHÔNG đổi
- [x] `verify:practice-fn` + `verify:practice-scope` XANH trước khi đi tiếp (cửa an toàn) + ca
      thủ công "exam_id sai → 500 có kiểm soát, không phải exception lọt ra"
- [x] `practice-history/index.ts` — resolveIdentity + dispatch
- [x] `list-action.ts` — rows snake_case khớp `PracticeAttemptRow`, `.limit(200)`
- [x] `detail-action.ts` — chỉ validate UUID + gọi helper trong try/catch; KHÔNG tự kiểm chủ sở
      hữu/`submitted_at`/`practice_enabled` (helper đã làm 2 việc đầu, việc thứ 3 chủ đích bỏ qua)
- [x] `config.toml`: `verify_jwt = false`
- [x] Sửa comment dòng 7-10 của `practice-hub/index.ts`
- [x] `scripts/verify-practice-history-fn.ts` — 8 assert (a-h)
- [x] Thử tay 6 ca bằng `curl`

## Success Criteria

- `practice-submit` giữ nguyên hành vi: `verify:practice-fn`, `verify:practice-scope`,
  `verify:no-answer-leak` đều XANH sau khi trích xuất.
- `list` chỉ trả lượt của em resolve từ token; truyền `examId` của đề khác chỉ lọc, không lộ gì.
- `detail` của lượt em khác / lượt chưa nộp / token rác → **cùng một** 403.
- Payload `detail` chỉ chứa câu trong đúng `scope`/`parts` — luyện Part 5 nhận 30 câu, không 200.
- `verify-practice-history-fn.ts` XANH (8 assert, kể cả (g) score khớp nhau giữa 2 caller).
- Không có `student_id` nào đọc từ body request (grep file mới: không xuất hiện `body.studentId`).
- Lỗi bất ngờ trong `buildPracticeReviewPayload` (vd. media ký lỗi) trả `500 server_error` có kiểm
  soát ở CẢ HAI caller — không có exception nào lọt ra ngoài `Deno.serve` chưa bắt.
- `list` không bao giờ trả quá 200 dòng.

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Trích xuất làm lệch response `practice-submit` | Trung bình | **Cao** — vỡ đường nộp bài đang chạy | Bước 4 là cửa chặn: 2 verify suite cũ phải xanh trước khi viết function mới |
| Nhận `studentId` từ client cho tiện | Thấp | **Nghiêm trọng** — em A xem được bài em B | `resolveIdentity` là nguồn DUY NHẤT; assert (a)(b) trong verify script |
| Quên kiểm `submitted_at` ở `detail` | Thấp (nay nằm TRONG helper, không phải kỷ luật caller) | Lộ đáp án của lượt đang làm dở | Helper tự kiểm, an toàn theo cấu trúc; ca test riêng vẫn giữ |
| Trích xuất bỏ sót `catch` gốc của `practice-submit` | Trung bình | Exception lọt ra ngoài `Deno.serve`, HS nhận lỗi network thay vì 500 có kiểm soát | Bước 1 nêu rõ biên ĐÚNG (125-194, có catch); bước 4 thêm ca thử "exam_id sai" |
| Thêm `assertNoSecretsInPayload` "cho an toàn" | Trung bình | 500 toàn bộ action detail | Comment nguyên văn trong helper, cùng khuôn `dictation-payload.ts` |
| Quên `verify_jwt = false` | Thấp | HS nhận 401, tính năng chết | Thử tay bằng `curl` không kèm JWT (bước 9) |
| File vượt 200 dòng | Trung bình | Vi phạm dev-rules | Tách 3 file ngay từ đầu theo khuôn `edit-exam/` |
| `db:reset` của Phase 1 chạy giữa lúc đang seed fixture ở đây | Trung bình | Fixture biến mất, tưởng nhầm là bug của phase này | Bước 9 kiểm tra/điều phối trước khi seed |
| `list` không giới hạn số dòng | Thấp | Egress phình khi 1 em luyện nhiều năm | `.limit(200)` ở bước 6 |

**Rollback:** xoá thư mục `practice-history/` + mục `config.toml`; `practice-submit` giữ helper
(vô hại, vẫn đúng hành vi) hoặc revert 1 commit. Không có dữ liệu nào bị ghi → không cascade.

## Security Considerations

- **NEVER #2:** `practice_answers` không có cột nội dung câu hỏi; nội dung chỉ có qua join
  `questions`/`question_groups` — deny-all với `anon`/`authenticated`. Nên **mọi** nội dung câu hỏi
  bắt buộc đi qua `service_role` trong Edge Function, không bao giờ query từ client.
- **`student_id` LUÔN lấy từ `resolveIdentity(identityToken)`**, không bao giờ từ body.
- **Kiểm chủ sở hữu + `submitted_at` nằm TRONG `buildPracticeReviewPayload`, không phải trong
  `detail-action.ts`.** Bất kỳ caller tương lai nào (endpoint debug, tool export...) gọi thẳng
  helper cũng không thể bỏ qua 2 kiểm này — an toàn theo cấu trúc hàm, không phụ thuộc kỷ luật của
  người viết caller mới.
- **Đề bị GV sửa đáp án SAU KHI học sinh đã luyện (được phép khi `is_published=false`, trạng thái
  bình thường của đề `practice_enabled` theo §9) có thể làm `/history` cũ hiện `is_correct` CŨ
  (đông cứng lúc nộp, trong `practice_answers`) kề `correct_answer` MỚI (join tươi lúc xem lại) —
  màn xem lại tự mâu thuẫn với chính nó. Đây là RỦI RO ĐÃ BIẾT, CHẤP NHẬN, không xây cơ chế chấm
  lại cho luyện tập (khác `regrade_exam_answers` của thi thật) — tần suất thấp, và xây thêm là
  over-engineering cho một tính năng chỉ để học sinh tự ôn. Nếu về sau GV báo gặp thật, mới cân
  nhắc gắn cờ "đề đã sửa sau khi lượt này nộp" vào payload `detail`.
- **Gate §8 cho luyện tập lúc NỘP BÀI (`practice-submit`):** đủ ba điều kiện `practice_enabled` +
  `submitted_at` + lọc theo scope (`filterToParts`). **Gate cho việc XEM LẠI sau đó (`detail-action`)
  chỉ còn hai điều kiện: chủ sở hữu + `submitted_at`** — `practice_enabled` không tái kiểm, xem
  "Quyết định đã chốt" ngay dưới. Lọc theo scope (`filterToParts`) vẫn giữ nguyên ở cả hai — thiếu
  nó là hỏng nặng nhất có thể: luyện Part 5 mà nhận đáp án cả 200 câu.
- **NEVER #1 KHÔNG bị nới ở đây.** `detail` không phải lối ra mới: nó tái dùng đúng cổng
  `fetchExamForReview` + `filterToParts` mà `practice-submit` đã dùng, với cùng bộ điều kiện.
- Ba lý do từ chối gộp làm một 403 — phân biệt được là cho người dò biết họ đang dò đúng hướng.
- Không log tên HS, không log `identityToken`, chỉ log `error.code`.

### Quyết định đã chốt

**`detail` và `list` đều KHÔNG kiểm `practice_enabled`** — chỉ dựa `submitted_at` + chủ sở hữu,
nhất quán với hành vi đã có của `practice-submit` (§10 mục 10: tắt cờ giữa lúc đang làm dở vẫn nộp
được). Lý do người dùng chốt: **tắt `practice_enabled` chỉ ẩn đề khỏi `practice-hub` (không luyện
mới được nữa), KHÔNG xoá quyền xem lại lịch sử/chi tiết các lượt đã nộp trước đó.** Học sinh giữ
nguyên quyền xem điểm + đáp án + giải thích của mọi lượt mình đã hoàn thành, vĩnh viễn, bất kể GV
sau đó có tắt cờ hay xoá đề khỏi danh sách luyện tập hiện hành.

Hệ quả: `practice_enabled` không phải là công tắc "ẩn đáp án" cho các lượt đã nộp — nó chỉ kiểm
soát được việc BẮT ĐẦU lượt mới (`practice-start`) và hiển thị trong `practice-hub`. Ghi quyết định
này nguyên văn vào comment đầu `detail-action.ts` và cập nhật CLAUDE.md §8/§9 ở Phase 4 (mục đang
nói "practice_enabled giờ mang thêm một hệ quả..." cần thêm câu: tắt cờ không ảnh hưởng các lượt đã
nộp, chỉ chặn luyện mới).

## Next Steps

- **Song song:** Phase 01 — không phụ thuộc phase này.
- **Mở khoá:** Phase 04 (UI học sinh) cần hình dạng payload của 2 action này.
- **Bàn giao cho P5:** tên script verify để đăng ký `verify:practice-history` trong `package.json`.
- **Bàn giao cho P4:** hình dạng `PracticeAttemptRow` (snake_case) + payload `detail` khớp
  `PracticeResult`.
</content>
