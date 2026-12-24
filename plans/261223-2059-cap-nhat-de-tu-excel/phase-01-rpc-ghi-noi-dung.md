# Phase 01 — RPC ghi nội dung + test SQL

## Context Links
- [plan.md](plan.md) (trục chung, D6)
- Khuôn mẫu: `supabase/migrations/20260927090000_dictation_attempts.sql` (bản sống mới nhất của `edit_exam_group`: cổng 1–3,
  đếm lại thứ vừa ghi, mã lỗi ASCII `EDIT_*`), `supabase/tests/edit-exam-group.sql` (`pg_temp.want` / `want_error`, kiểm
  message ASCII), `supabase/tests/schema-invariants.sql` (anon không EXECUTE hàm nào; authenticated chỉ có whitelist 8 hàm →
  hàm mới tự động bị kiểm)

## Overview
- Priority: P2. Status: done (test:xlsx-update 29/29, test:schema xanh sau fix review). Effort: 2h. Phụ thuộc: —.
- Một hàm Postgres `public.apply_exam_content_update(payload jsonb) returns jsonb`. Ghi đè nội dung của những câu/nhóm
  được liệt kê, trong MỘT transaction. Chỉ `service_role` gọi được. Kèm test SQL và npm scripts.
- Hàm chưa được ai gọi cho tới phase 02 → deploy migration sớm là vô hại.

## Key Insights
- Edge Function đã tính diff. RPC chỉ nhận **hàng thay đổi**, mỗi hàng mang TOÀN BỘ trường nội dung (giá trị từ file) — cùng
  ngữ nghĩa ghi-đè-cả-hàng của `edit_exam_group`. RPC không so sánh nội dung, không biết gì về Excel.
- Cấu trúc đề khoá cứng (CLAUDE.md §5): `question_no`, `part`, `group_id`, `order_index` không đổi được → RPC chỉ cần kiểm
  "mọi id thuộc đúng đề này". Kiểm bằng `UPDATE … FROM jsonb_to_recordset(…) WHERE q.id = x.id AND q.exam_id = v_exam`,
  rồi so `row_count` với độ dài mảng. Id lạ, id của đề khác, id trùng (UPDATE FROM chỉ cập nhật một hàng một lần) đều làm
  thiếu số đếm → raise → rollback cả lệnh.
- `questions` đã có `exam_id` (FK kép về `question_groups`) → không cần join qua group.
- Ghi set-based (2 lệnh UPDATE), không cần vòng lặp: payload ~200 hàng, mỗi giải thích ~2,5K ký tự.
- Không khoá hàng `exams`: hai lần apply đồng thời ghi cùng giá trị (cùng `diffHash`), còn lần đến sau bị 409 ở function
  (phase 02). Một GV duy nhất → KISS.
- `raise` ASCII thuần (PostgREST nuốt non-ASCII thành 500): `EDIT_BAD_PAYLOAD`, `EDIT_NOT_OWNER` (dùng lại mã cũ, map sẵn
  ở function) + mã mới `XLSX_TARGET_MISMATCH`.
- DEFAULT PRIVILEGES đã thu hồi quyền mặc định → phải `revoke all … from public, anon, authenticated` và `grant execute …
  to service_role` tường minh. Hàm `security invoker` (mặc định) như `edit_exam_group`: service_role bypass RLS.
- Không trigger nào trên `questions`/`question_groups` (chỉ có ở `practice_attempts`, `vocab_*`) → UPDATE nội dung không
  lan sang bảng lượt làm. `practice_answers.is_correct` là giá trị đã LƯU → đổi `correct_answer` không chấm lại.

## Requirements
**Hợp đồng RPC**

```text
apply_exam_content_update(payload jsonb) returns jsonb
payload = {
  teacher_id: uuid, exam_id: uuid,
  groups:    [{ id, passages: text[] (jsonb array), transcript: text|null }],
  questions: [{ id, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation }]
}
→ { ok: true, groups_updated: int, questions_updated: int }
```

| Điều kiện | Lỗi (SQLSTATE) |
|---|---|
| thiếu `teacher_id`/`exam_id`, `groups`/`questions` không phải array | `EDIT_BAD_PAYLOAD: …` (22023) |
| đề không tồn tại hoặc `created_by <> teacher_id` | `EDIT_NOT_OWNER: …` (42501) |
| số hàng UPDATE ≠ độ dài mảng (id lạ / đề khác / trùng) | `XLSX_TARGET_MISMATCH: …` (22023) |
| `correct_answer` ngoài A–D, Part 2 có `option_d` | CHECK sẵn có (23514) — cả lệnh rollback |

- Cột được ghi, và CHỈ những cột này: `question_groups.passages`, `question_groups.transcript`; `questions.question_text`,
  `option_a..d`, `correct_answer`, `explanation`.
- KHÔNG ghi: `audio_url`, `audio_duration_seconds`, `image_url`, `dictation_template`, `part`, `order_index`,
  `question_no`, `group_id`, `exams.*`.
- `passages` null/thiếu → `'[]'::jsonb` (cùng quy ước `edit_exam_group`). Hai mảng rỗng → `ok`, 0/0.

**Phi chức năng:** comment SQL tiếng Anh, một dòng, chỉ ở chỗ quan trọng (vì sao so `row_count`). `comment on function`
ASCII.

## Architecture
```
edit-exam (service_role) ── rpc apply_exam_content_update(payload) ─────────────── 1 transaction
   gate payload shape ─✗─▶ EDIT_BAD_PAYLOAD
   gate exams.created_by = teacher_id ─✗─▶ EDIT_NOT_OWNER
   UPDATE question_groups g SET passages, transcript FROM jsonb_to_recordset(groups) x
     WHERE g.id = x.id AND g.exam_id = v_exam          ── row_count ≠ len ─▶ XLSX_TARGET_MISMATCH
   UPDATE questions q SET 7 content cols FROM jsonb_to_recordset(questions) x
     WHERE q.id = x.id AND q.exam_id = v_exam          ── row_count ≠ len ─▶ XLSX_TARGET_MISMATCH
   return {ok, groups_updated, questions_updated}
practice_attempts / practice_answers / dictation_attempts / vocab_cards: KHÔNG chạm
```

## Related Code Files
**Tạo**
- `supabase/migrations/20261223090000_apply_exam_content_update.sql` — hàm + comment + revoke/grant. Timestamp phải lớn
  hơn `20261216090000` (migration mới nhất). Đổi ngày nếu code muộn hơn.
- `supabase/tests/apply-exam-content-update.sql` — theo khung `edit-exam-group.sql`

**Sửa**
- `package.json` — `test:xlsx-update` (`bash scripts/run-sql-tests.sh local supabase/tests/apply-exam-content-update.sql`),
  `test:xlsx-update:remote`. Nối `test:xlsx-update` vào `verify:all` (ngay sau `test:edit-exam-group`), nối
  `test:xlsx-update:remote` vào `verify:all:remote`.

## Implementation Steps
1. Viết migration theo hợp đồng. Dùng `jsonb_to_recordset(payload -> 'questions') as x(id uuid, question_text text,
   option_a text, option_b text, option_c text, option_d text, correct_answer text, explanation text)`. Với groups:
   `x(id uuid, passages jsonb, transcript text)` và `coalesce(x.passages, '[]'::jsonb)`. Sau mỗi UPDATE: `get diagnostics
   v_rows = row_count`.
2. Áp local KHÔNG reset: `npx supabase migration up`. CLI đòi reset hoặc báo lỗi lạ → DỪNG, hỏi user.
3. Viết test SQL. Dựng fixture trong transaction (`begin … rollback`): 2 GV (UUID cố định, email `*@test.local`), đề A của
   GV-A có 1 nhóm Part 3 (3 câu, có `audio_url`, `dictation_template`), đề B của GV-B có 1 nhóm. Thêm 1 học sinh, 1
   `practice_attempts` đã nộp + 3 `practice_answers` (`is_correct` cố định), 1 `dictation_attempts`, 1 `vocab_cards` trỏ
   tới câu của đề A. Các case:
   - happy path: payload 1 nhóm + 3 câu → trả `{ok, 1, 3}`; đúng 2 + 7 cột nội dung đổi
   - cột cấm KHÔNG đổi: `audio_url`, `audio_duration_seconds`, `image_url`, `dictation_template`, `part`, `order_index`,
     `question_no`, `group_id`
   - đổi `correct_answer` → `practice_answers.is_correct` y nguyên
   - checksum `md5(string_agg(t::text, ',' order by id))` của `practice_attempts`, `practice_answers`,
     `dictation_attempts`, `vocab_cards` trước = sau
   - GV-B gọi trên đề A → 42501 `EDIT_NOT_OWNER`, nội dung đề A không đổi
   - id câu của đề B lẫn trong payload đề A → 22023 `XLSX_TARGET_MISMATCH`; các câu HỢP LỆ đi cùng payload KHÔNG được ghi
     (all-or-nothing)
   - id nhóm của đề B → mismatch; UUID ngẫu nhiên → mismatch; id câu lặp 2 lần → mismatch
   - `questions` không phải array / thiếu `exam_id` → 22023 `EDIT_BAD_PAYLOAD`
   - `correct_answer = 'E'` → 23514, cả lệnh rollback (nhóm cùng payload không đổi)
   - hai mảng rỗng → `{ok, 0, 0}`
   - quyền: `has_function_privilege('anon' | 'authenticated', 'public.apply_exam_content_update(jsonb)', 'execute')` =
     false; `service_role` = true
   - `want_error` sẵn có đã kiểm mọi message là ASCII
4. Thêm npm scripts. Chạy `npm run test:xlsx-update`, `npm run test:schema` (bắt grant thừa) và
   `npm run test:edit-exam-group` (không đụng gì, nhưng cùng vùng).
5. Commit `feat: hàm ghi nội dung đề từ excel trong một transaction` + `test: kiểm hàm ghi nội dung đề`. KHÔNG trailer
   `Co-Authored-By`.

## Todo List
- [x] Migration `apply_exam_content_update` + `npx supabase migration up`
- [x] `supabase/tests/apply-exam-content-update.sql` (12 case gốc, nay 29 check sau fix review)
- [x] `package.json`: `test:xlsx-update`, `:remote`, nối `verify:all` / `verify:all:remote`
- [x] `test:xlsx-update` xanh (29/29, sau fix review)
- [x] `test:schema` xanh sau fix review

## Success Criteria
- `npm run test:xlsx-update` xanh, kể cả các case checksum lượt làm và all-or-nothing. (Đạt, 29/29.)
- `npm run test:schema` xanh: hàm mới không lọt whitelist authenticated, anon không EXECUTE. (Đạt sau fix.)
- `grep -n "dictation_template\|audio_url\|image_url" supabase/migrations/20261223090000_*.sql` chỉ khớp ở comment, không
  ở mệnh đề SET.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| UPDATE FROM với id trùng chọn ngẫu nhiên một bản | Thấp / TB | So `row_count` với độ dài mảng → trùng là thiếu số đếm → raise; có test |
| Grant thừa cho `authenticated` → GV gọi thẳng qua PostgREST, bỏ qua kiểm cấu trúc/chặn nhầm đề | Thấp / Cao | revoke + grant tường minh; `test:schema` và test riêng kiểm `has_function_privilege` |
| Message non-ASCII → PostgREST trả 500 mù | Thấp / Thấp | `want_error` kiểm ASCII |
| `migration up` local đòi reset | Thấp / TB | Dừng, hỏi user |

## Security Considerations
- Cổng sở hữu đề (`created_by = teacher_id`) nằm trong hàm, là lớp thứ hai sau `ownsExam` ở function (D6).
- Chỉ `service_role` EXECUTE. Không mở bề mặt đọc `questions` nào cho client (NEVER #2).
- Không ghi cột media → không có đường trỏ `audio_url`/`image_url` ra ngoài thư mục đề.

## Rollback
- Trước khi push remote: xoá file migration; local `drop function public.apply_exam_content_update(jsonb);`.
- Sau khi push: migration MỚI `drop function …` (không sửa migration đã push). Không gì khác phụ thuộc → không lan.

## Next Steps
- Phase 02 gọi hàm này từ action `xlsx-apply`, map `EDIT_NOT_OWNER` → 403, `XLSX_TARGET_MISMATCH` → 409,
  `EDIT_BAD_PAYLOAD` → 400.

## Kết quả
- Migration `20261223090000_apply_exam_content_update.sql` và `supabase/tests/apply-exam-content-update.sql` xong. `test:xlsx-update` 29/29 sau fix review.
- Tester đo trên đề local: apply 103 giải thích 0,31 s; checksum lượt làm không đổi; revert khớp checksum gốc.
- Lệch so với phase (scope drift, do reviewer yêu cầu chống TOCTOU): UPDATE thêm WHERE so giá trị cũ (`is not distinct from`),
  payload kèm giá trị cũ. Lệch → từ chối cả lệnh, 409 ở function. Chi phí: thêm một phép so sánh mỗi hàng, hợp đồng gọi từ phase 02 giữ nguyên.
- Đã đóng: `test:schema` xanh sau fix review.
