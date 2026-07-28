# Phase 02 — Schema + RLS + seed `score_conversion`

## Context Links
- [plan.md](plan.md) · [Phase 01](phase-01-bootstrap-and-config.md)
- [CLAUDE.md §4 — Schema](../../CLAUDE.md), §2 NEVER #1/#2/#7

## Overview
- **Priority:** Sống còn
- **Status:** 🟢 XONG (2026-07-28) — trừ dữ liệu `score_conversion` (chờ GV cung cấp)
- **Effort:** M
- Dựng toàn bộ schema, khoá RLS deny-all trên `questions`, công cụ nạp bảng quy đổi điểm.

## Kết quả verify

`npm run verify:all` → exit 0. Ba suite:

| Suite | Kết quả |
|-------|---------|
| `verify:anon-key` | 8/8 case |
| `test:schema` | 17/17 bất biến |
| `verify:rls` | 15/15 phép thử |

**Bất biến tầng DB (17)** — `supabase/tests/schema-invariants.sql`. Harness đã được test-của-test: chèn một kỳ vọng cố tình sai → báo FAIL, exit 3. Không phải suite luôn-xanh.

**Điểm mạnh nhất:** GV **đã đăng nhập** vẫn không đọc được `questions` → `42501`. NEVER #2 đứng vững cả với session hợp lệ, không chỉ với anon. Đường duy nhất tới `correct_answer` là Edge Function.

## Làm mạnh hơn plan: bất biến ở tầng DB

Plan chỉ yêu cầu `UNIQUE (exam_id, question_no)`. Nhưng `questions` không có `exam_id` — chỉ có `group_id`. Cách giải: đưa **`exam_id` và `part` xuống `questions`**, ràng buộc bằng **composite FK** về `question_groups (id, exam_id, part)`.

Không phải để query nhanh — để biến ba sai sót nguy hiểm nhất thành **điều không thể**:

| Bất biến | Cơ chế |
|----------|--------|
| Không trùng số câu trong một đề | `unique (exam_id, question_no)` — cần `exam_id` mới làm được |
| `question_no` phải khớp `part` theo bảng §3 | CHECK 7 nhánh. Bảng §3 bất biến nên viết được thành CHECK, không cần trigger |
| Part 2 chỉ 3 options | CHECK `part <> 2 or (option_d is null and correct_answer in ('A','B','C'))` |
| `exam_id`/`part` không lệch group cha | Composite FK — không thể lệch |

Ba loại lỗi này **không crash, chỉ làm chấm sai**. Validator ở phase 03 cũng kiểm, nhưng DB là lớp cuối: không ai bypass được, kể cả script chạy bằng `service_role`.

## Ba phát hiện thật khi verify

**1. Supabase bản mới KHÔNG tự expose bảng mới ra Data API.**
`auto_expose_new_tables` để trống → không role nào có DML, **kể cả `service_role`**. Nghĩa là mọi Edge Function từ phase 04 sẽ fail hoàn toàn nếu không GRANT tường minh. Phát hiện lúc `verify:rls` báo `service_role → exams: 0 dòng`.

**2. `anon` giữ TRUNCATE — và RLS KHÔNG áp dụng cho TRUNCATE.**
Mặc định Supabase để lại `REFERENCES/TRIGGER/TRUNCATE` cho anon/authenticated. Policy chặt đến đâu cũng không cản nổi TRUNCATE. Đã `revoke all` rồi cấp lại đúng thứ cần.

Lần đầu tôi viết comment "KHÔNG cấp TRUNCATE cho service_role" nhưng **không thực hiện** — `grant select,insert,update,delete` không thu hồi quyền đã có. Chính drift-check trong `test:schema` bắt được. Ý định nằm trong comment không phải là ý định nằm trong code.

**3. `[auth.email] enable_signup` KHÔNG phải cờ signup.**
Nó map tới `GOTRUE_EXTERNAL_EMAIL_ENABLED` — tức "email provider có bật hay không". Tôi đặt `false` tưởng là phòng thủ hai tầng, thực tế **GV không đăng nhập được** (`422 email_provider_disabled`) — mà GV là tài khoản Auth duy nhất. Cờ chặn signup đúng là `[auth] enable_signup` → `GOTRUE_DISABLE_SIGNUP=true`. Một cờ, đúng chỗ.

Bonus: chèn tay vào `auth.users` cần **8 cột token là chuỗi rỗng, không NULL**. Postgres cho phép NULL, nhưng gotrue (Go) scan vào `string` không-nullable → 500 `Database error querying schema` ở mọi lần đăng nhập.

## GRANT cuối cùng

| Role | Quyền |
|------|-------|
`anon` | **không gì cả** (không xuất hiện trong `role_table_grants`) |
`authenticated` | SELECT/INSERT/UPDATE/DELETE chỉ trên `exams`, `students`, `exam_attempts` |
`service_role` | SELECT/INSERT/UPDATE/DELETE mọi bảng, **không TRUNCATE** |

GRANT quyết định "được chạm bảng nào", RLS quyết định "được chạm dòng nào". Hai lớp độc lập.

## `score_conversion` — công cụ xong, dữ liệu chờ

Bảng **cố ý để rỗng**. Không seed số bịa: phiên sau sẽ có người test chấm điểm và tưởng kết quả đúng.

`scripts/import-score-conversion.ts` + `templates/score-conversion-template.csv`. Đã test 3 chiều:

| Phép thử | Kết quả |
|----------|---------|
| CSV hợp lệ 202 dòng | nạp được |
| Một ô phá tính đơn điệu | từ chối, chỉ đúng `raw 49→272 nhưng raw 50→9` |
| Thiếu 1 dòng | từ chối, chỉ đúng `reading: thiếu raw_correct = 77` |

**Vì sao kiểm đơn điệu:** sai một ô làm sai điểm MỌI học sinh có đúng số câu đó, và lỗi đó im lặng. Bảng TOEIC luôn không-giảm theo raw, nên một ô đánh máy lệch gần như chắc chắn phá tính đơn điệu.

## Dev fixtures

`supabase/seed.sql` chạy tự động sau mỗi `db reset`: 1 GV (`gv@examinate.local` / `examinate-dev`), 1 HS, 1 đề 3 câu Part 5, 1 attempt token cố định `00000000-0000-4000-8000-0000000000ff`. Chỉ local — `seed.sql` không chạy trong `supabase db push`.

## Key Insights

- **RLS deny-all không phải là "không viết policy".** Bảng bật RLS mà không có policy nào = deny cho `anon`/`authenticated`, nhưng `service_role` vẫn đọc được vì nó bypass RLS. Đó chính là hành vi mong muốn. Phải `ENABLE ROW LEVEL SECURITY` tường minh trên MỌI bảng — bảng không bật RLS là bảng mở toang.
- `question_groups` dùng cho mọi part, kể cả group 1 câu. Không if-else theo part khi render.
- `review_unlocked_at` nằm ở `exam_attempts`, không phải `exams`. Cờ trên `exams` là bẫy lộ đề khi dùng lại đề cho lớp sau.
- Seed script cần tạo sẵn 1 `student` + 1 `exam_attempt` để phase 04–07 test được mà không phải chờ phase 08.

## Requirements

**Functional**
- 7 bảng theo CLAUDE.md §4 (đã cập nhật)
- Constraint kiểm hằng số TOEIC ở mức DB làm được
- `score_conversion` seed đầy đủ cho cả 2 section
- Seed dev: 1 student + 1 attempt token cố định

**Non-functional**
- Anon key không đọc được bất kỳ dòng nào của `questions`
- Migration idempotent, chạy lại không lỗi

## Architecture

```
anon / authenticated  ──✗──>  questions, question_groups, attempt_answers, exam_attempts
                      ──✓──>  (không gì cả)

service_role (Edge Function)  ──✓──>  tất cả

GV (authenticated, có row trong teachers hoặc claim)  ──✓──>  exams, students, exam_attempts (đọc/ghi)
```

Quyết định: **học sinh không có tài khoản** → mọi đường đi của học sinh qua Edge Function bằng `service_role`. Client học sinh dùng anon key nhưng anon key không mở được gì.

## Related Code Files

**Tạo mới**
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0002_rls_policies.sql`
- `supabase/seed/score-conversion.sql`
- `supabase/seed/dev-fixtures.sql`

## Implementation Steps

1. Migration `0001` — tạo bảng theo CLAUDE.md §4:
   - `exams`, `question_groups`, `questions`, `students`, `exam_attempts`, `attempt_answers`, `score_conversion`
   - `questions.question_no` CHECK BETWEEN 1 AND 200
   - `question_groups.part` CHECK BETWEEN 1 AND 7
   - `exam_attempts.status` CHECK IN ('pending','in_progress','submitted','expired')
   - `exam_attempts.stall_credit_seconds` CHECK BETWEEN 0 AND 180
   - `attempt_answers.selected` CHECK IN ('A','B','C','D')
   - UNIQUE `(exam_id, question_no)` trên `questions` — chặn trùng số câu ngay ở DB
   - Index: `attempt_answers(attempt_id)`, `questions(group_id)`, `exam_attempts(token)`
2. Migration `0002` — RLS:
   - `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` trên **cả 7 bảng**
   - `questions`, `question_groups`: KHÔNG viết policy nào → deny all cho anon/authenticated
   - `exams`, `students`, `exam_attempts`: policy cho GV — `auth.uid() = created_by` (hoặc `auth.role() = 'authenticated'` nếu chỉ có 1 GV; chọn cách đơn giản, ghi rõ giả định)
   - `attempt_answers`: KHÔNG policy — chỉ Edge Function ghi
   - `score_conversion`: KHÔNG policy — chỉ Edge Function đọc
3. Seed `score_conversion`: **chờ dữ liệu từ GV** (xem "Chặn ngoài code"). Cấu trúc: `(section, raw_correct, scaled)`, section ∈ {'listening','reading'}, raw_correct 0–100.
4. Seed `dev-fixtures.sql`: 1 student "Test Student", 1 exam rỗng, 1 attempt với token UUID cố định để dev/test.
5. Viết script verify RLS: `scripts/verify-rls.ts` dùng anon key thử `SELECT * FROM questions` → phải rỗng hoặc lỗi.

## Todo List

- [x] Migration schema chạy sạch trên local (remote: chờ `supabase link`)
- [x] RLS bật trên cả 7 bảng — verify bằng query `pg_tables WHERE NOT rowsecurity`
- [x] GRANT siết đúng 3 role, không ai có TRUNCATE
- [x] `verify:rls` 15/15 · `test:schema` 17/17 · `verify:anon-key` 8/8
- [x] Bất biến DB: trùng số câu / sai dải part / Part 2 có option_d → đều bị chặn
- [x] GV đăng nhập được; GV đã đăng nhập VẪN không đọc được `questions` (42501)
- [x] Công cụ nạp `score_conversion` + template CSV, test 3 chiều
- [ ] Dữ liệu `score_conversion` thật — **CHỜ GV cung cấp CSV**
- [x] `supabase/seed.sql` — attempt token cố định cho dev
- [x] `npm run db:reset` chạy lại từ đầu không lỗi

## Success Criteria

- Script verify: anon key `SELECT` trên `questions` → 0 dòng hoặc lỗi permission. **Kiểm bằng script, không kiểm bằng mắt.**
- Cùng query bằng `service_role` → trả về dữ liệu
- `SELECT tablename FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity` → rỗng
- `INSERT` một question với `question_no = 201` → bị CHECK chặn
- `INSERT` 2 question cùng `(exam_id, question_no)` → bị UNIQUE chặn

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| Quên bật RLS trên một bảng | Query `pg_tables WHERE NOT rowsecurity` đưa vào success criteria |
| Nhầm "không có policy" = "mở" | Viết test tường minh cho cả 2 chiều: anon deny, service_role allow |
| Bảng quy đổi sai → mọi điểm sai | Seed xong đối chiếu vài mốc đã biết (ví dụ raw 100 → scaled 495) |

## Security Considerations

- Không tạo policy nào cho `anon` trên bất kỳ bảng nào. Học sinh đi qua Edge Function, không đi qua PostgREST.
- `correct_answer` và `explanation` nằm cùng bảng `questions` — bảng đó đã deny-all, nhưng Edge Function vẫn phải strip 2 cột khi trả về (phase 04). Hai lớp phòng thủ, không phải một.

## Chặn ngoài code

**`score_conversion` chưa có dữ liệu.** Cần bảng quy đổi raw→scaled từ sách nguồn hoặc một bảng công bố. Migration có thể chạy trước; chỉ phần seed bị chặn.

## Next Steps
→ [Phase 03 — Excel importer + validator](phase-03-excel-importer-validator.md)
→ [Phase 08](phase-08-teacher-students-and-tokens.md) có thể bắt đầu song song sau phase này
