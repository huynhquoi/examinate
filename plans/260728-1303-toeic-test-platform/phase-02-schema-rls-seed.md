# Phase 02 — Schema + RLS + seed `score_conversion`

## Context Links
- [plan.md](plan.md) · [Phase 01](phase-01-bootstrap-and-config.md)
- [CLAUDE.md §4 — Schema](../../CLAUDE.md), §2 NEVER #1/#2/#7

## Overview
- **Priority:** Sống còn
- **Status:** ⬜ pending
- **Effort:** M
- Dựng toàn bộ schema, khoá RLS deny-all trên `questions`, seed bảng quy đổi điểm.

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

- [ ] Migration 0001 chạy sạch trên local + remote
- [ ] Migration 0002: RLS bật trên cả 7 bảng
- [ ] `verify-rls.ts` chạy pass
- [ ] `score_conversion` seed (chờ dữ liệu)
- [ ] `dev-fixtures.sql` tạo được attempt test
- [ ] `supabase db reset` chạy lại từ đầu không lỗi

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
