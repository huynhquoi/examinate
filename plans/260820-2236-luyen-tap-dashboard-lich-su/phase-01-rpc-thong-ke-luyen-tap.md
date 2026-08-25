# Phase 01 — RPC thống kê luyện tập cho GV

## Context Links

- [plan.md](./plan.md) · [brainstorm](../reports/brainstorm-260820-2226-practice-dashboard-history.md)
- Khuôn bắt buộc: `/Users/huynh.van.quoi/Documents/examinate/supabase/migrations/20260731150000_exam_question_stats.sql`
- Hàm đang sống, KHÔNG sửa: `/Users/huynh.van.quoi/Documents/examinate/supabase/migrations/20260805180000_practice_mode.sql` (dòng 499-547, `practice_weak_questions`)
- Chữ ký `practice_history` hiện hành: `/Users/huynh.van.quoi/Documents/examinate/supabase/migrations/20260806200000_practice_multi_part.sql` (dòng 345-391)
- Allow-list bắt buộc cập nhật: `/Users/huynh.van.quoi/Documents/examinate/supabase/tests/schema-invariants.sql` (dòng 271-324)
- CLAUDE.md §2 (NEVER #2), §4 (schema 3 bảng luyện tập), §8

## Overview

- **Priority:** P1 trong plan (P3 phụ thuộc trực tiếp)
- **Status:** Pending
- **Effort:** 3h
- **Mô tả:** 4 RPC `security definer` mới, gộp thống kê luyện tập **theo ĐỀ** và **theo GV** —
  hướng gộp trực giao với 2 RPC cũ (gộp theo HỌC SINH). Một file migration mới, không sửa hàm cũ.

## Key Insights

- **KHÔNG sửa `practice_weak_questions`.** Cách "DRY" thoạt trông đúng — cho `p_student_id` nhận
  NULL để gộp mọi HS — đòi `drop + recreate` (đổi chữ ký/gate), và hàm đó đang được
  `src/routes/teacher/student-practice.tsx` gọi thật. Đổi gate từ `students.created_by` sang
  `exams.created_by` cho một tham số NULL nghĩa là **hai luật quyền trong một hàm** — đúng loại
  chỗ mà lần sửa sau sẽ nhìn sai. Hướng gộp khác nhau (per-student vs per-exam-all-students) nên
  không có lợi DRY thật để đánh đổi. → **hàm MỚI `practice_exam_weak_questions(p_exam_id)`**.
- **`schema-invariants.sql` giữ một ALLOW-LIST** tên hàm mà `authenticated` được EXECUTE
  (dòng 284-285: `exam_question_stats`, `practice_history`, `practice_weak_questions`). Thêm RPC
  mà không thêm vào allow-list → `npm run test:schema` **ĐỎ**. Đây là bước dễ quên nhất của phase.
- **Gộp theo `(question_no, part)` là chưa đủ khi xuyên đề.** `question_no` cố định theo cấu trúc
  TOEIC (§3: Part 5 luôn 101-130 ở MỌI đề) — ghi chú M2 trong `use-practice-stats.ts`. Nên
  `practice_top_wrong_questions` phải gộp theo `(exam_id, question_no, part)`, không phải
  `(question_no, part)`.
- **`total_score` chỉ có ở `scope='full'`** (CHECK ở `practice_attempts`). Điểm TB tính trên toàn
  bộ lượt là con số nói dối. Trả **hai** con số: `avg_total_score` (chỉ lượt `full` đã nộp, NULL
  nếu chưa có) và `avg_raw_percent` (mọi lượt đã nộp) — cái sau là thước đo trung thực duy nhất so
  sánh được giữa `full` và `part`.
- **`avg_raw_percent` PHẢI là trung bình CÓ TRỌNG SỐ** (`sum(raw_correct)/sum(raw_total)`), **KHÔNG
  PHẢI** trung bình của các tỷ lệ từng lượt (`avg(raw_correct/raw_total)`). Trung bình-của-tỷ-lệ cho
  1 lượt full-test 40% và 10 lượt Part 1 (6 câu, dễ, 90%) trọng số NGANG NHAU — ra ~85%, một con số
  ảo. Trung bình có trọng số theo tổng số câu mới phản ánh đúng năng lực thật.
- `practice_answers.is_correct` là **NOT NULL** (khác `attempt_answers.is_correct` nullable): luyện
  tập không có clamp. Nên `times_wrong = count(*) filter (where not is_correct)` là đủ, không cần
  nhánh "chưa chấm" như `exam_question_stats`.
- `auth.uid()` là NULL khi gọi bằng `service_role` → 4 hàm này **không** dùng được từ Edge
  Function. Đúng chủ đích: chúng là của trang GV.

## Requirements

**Functional**
- `practice_exam_summary(p_exam_id uuid)` → 1 hàng: `total_attempts`, `submitted_attempts`,
  `distinct_students`, `full_attempts`, `avg_total_score numeric`, `avg_raw_percent numeric`.
- `practice_exam_weak_questions(p_exam_id uuid)` → `question_no smallint, part smallint,
  times_answered integer, times_wrong integer` — **cùng hình dạng output** với
  `practice_weak_questions` (điều kiện để dùng lại `PracticeWeakQuestionsTable` ở P3), gộp mọi HS.
- `practice_dashboard_overview()` → 1 hàng/đề của GV: `exam_id, exam_title, practice_enabled bool,
  total_attempts, submitted_attempts, distinct_students, avg_total_score numeric`.
- `practice_top_wrong_questions(p_limit integer default 10)` → `exam_id, exam_title, question_no,
  part, times_answered, times_wrong`, sắp `times_wrong desc`, giới hạn `p_limit`.

**Non-functional**
- Cả 4: `security definer`, `set search_path = ''`, tên bảng ghi đủ schema `public.`,
  `revoke all ... from public, anon`, `grant execute ... to authenticated`.
- Message `raise` **ASCII thuần** (`'exam not found or not yours'`, errcode `42501`) — PostgREST
  không serialize được tiếng Việt trong `raise`; client dịch.
- Output **KHÔNG** chứa `question_text`, `correct_answer`, `explanation`, `transcript`.
- `p_limit` clamp trong hàm (`least(greatest(p_limit,1), 100)`) — không tin số client gửi.

## Architecture

```
Browser GV (supabase-js, JWT authenticated)
   │  .rpc('practice_exam_summary', { p_exam_id })
   ▼
Postgres  security definer  set search_path=''
   │  ① gate: exists(exams where id=p_exam_id and created_by = auth.uid())
   │         → không: raise 42501 'exam not found or not yours'
   │  ② đọc practice_attempts / practice_answers / questions  (deny-all với authenticated)
   ▼
return table(chỉ số đếm — không nội dung câu hỏi)
```

Với 2 hàm toàn hệ thống (`practice_dashboard_overview`, `practice_top_wrong_questions`) không có
`p_exam_id` để gate: gate là **mệnh đề `where e.created_by = (select auth.uid())` nằm TRONG chính
truy vấn** → GV khác nhận về 0 hàng, không phải 42501. Ghi rõ điều này trong comment đầu hàm:
"không raise, không có gì để raise — đề của người khác đơn giản không nằm trong tập kết quả".

**Thêm một dòng chặn ĐẦU hàm cho cả hai** (trước khi query chạy):
`if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;`
Lý do: gate "0 hàng" chỉ đúng KHI mệnh đề WHERE còn nguyên. Một lần sửa JOIN sau này lỡ làm rơi
mệnh đề đó sẽ không có gì raise — hàm âm thầm trả dữ liệu của GV khác. Assert `auth.uid()` không
null không thay được mệnh đề WHERE (vẫn phải giữ), nhưng chặn được ca `service_role`/JWT rỗng gọi
nhầm, và là tín hiệu đầu tiên nếu bối cảnh gọi hàm sai hẳn.

## Related Code Files

**Create**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/migrations/20260820230000_practice_dashboard_stats.sql`
  — 4 hàm + comment + revoke/grant. **Implementer: `ls supabase/migrations/` để xác nhận timestamp
  này vẫn sắp SAU `20260806200000`; nếu đã có file mới hơn, tăng timestamp cho đúng thứ tự.**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/tests/practice-dashboard-stats.sql`
  — SQL test theo khuôn `supabase/tests/exam-question-stats.sql`.

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/tests/schema-invariants.sql`
  — thêm 4 tên hàm vào allow-list (dòng ~284) + 4 khối "ĐỐI CHỨNG" grant EXECUTE theo đúng khuôn
  dòng 296-324. Cập nhật comment dòng 271-278 nói vì sao allow-list dài thêm.

**KHÔNG chạm**
- `20260805180000_practice_mode.sql`, `20260806200000_practice_multi_part.sql` (migration đã chạy
  — sửa file cũ là làm lệch DB remote khỏi lịch sử migration).
- `package.json` — **Phase 5 sở hữu**. Trong phase này chạy test bằng
  `bash scripts/run-sql-tests.sh local supabase/tests/practice-dashboard-stats.sql`.

## Implementation Steps

1. Xác nhận thứ tự migration: `ls supabase/migrations/ | tail -3`. Chọn timestamp sắp cuối cùng.
2. Tạo file migration. Mở đầu bằng comment khối giải thích **vì sao là 4 hàm MỚI chứ không mở rộng
   `practice_weak_questions`** (Key Insights ở trên) — phiên sau sẽ hỏi đúng câu đó.
3. Viết `practice_exam_summary`. Gate ownership dòng đầu (copy nguyên khuôn
   `exam_question_stats` dòng 45-60). Thân:
   `count(*)`, `count(*) filter (where submitted_at is not null)`,
   `count(distinct student_id)`, `count(*) filter (where scope='full' and submitted_at is not null)`,
   `avg(total_score) filter (where scope='full' and submitted_at is not null)`,
   `(sum(raw_correct) filter (where submitted_at is not null))::numeric / nullif(sum(raw_total)
   filter (where submitted_at is not null), 0)` — **trọng số theo tổng câu, KHÔNG** `avg(tỷ lệ
   từng lượt)` (xem Key Insights — tránh trung bình ảo khi lượt full và lượt part trộn lẫn).
4. Viết `practice_exam_weak_questions(p_exam_id)`. Copy thân `practice_weak_questions`
   (`20260805180000` dòng 526-538), **bỏ** `att.student_id = ...`, **đổi** gate sang
   `exams.created_by = auth.uid()`, giữ `group by q.question_no, q.part` +
   `order by times_wrong desc, q.question_no`. Giữ Y NGUYÊN tên và thứ tự 4 cột output.
5. Viết `practice_dashboard_overview()`. **Dòng đầu thân hàm:** `if auth.uid() is null then raise
   exception 'not authenticated' using errcode = '42501'; end if;`. Sau đó
   `from public.exams e left join public.practice_attempts pa
   on pa.exam_id = e.id where e.created_by = (select auth.uid()) group by e.id, e.title,
   e.practice_enabled order by e.created_at desc`. **Left join** để đề chưa ai luyện vẫn hiện với
   số 0 (GV cần thấy "đã bật mà chưa ai luyện" — thông tin thật, không phải rác).
6. Viết `practice_top_wrong_questions(p_limit integer default 10)`. **Dòng đầu thân hàm:** cùng
   assert `auth.uid() is not null` như bước 5. Clamp `p_limit`. Join
   `practice_answers → practice_attempts → questions → exams`, `where e.created_by = (select
   auth.uid()) and att.submitted_at is not null`, **`group by att.exam_id, e.title, q.question_no,
   q.part`** (ghi comment: gộp thiếu `exam_id` là trộn "câu 101 đề A" với "câu 101 đề B" — ghi chú
   M2), `order by times_wrong desc, e.title, q.question_no limit v_limit`.
7. `comment on function` + `revoke all ... from public, anon` + `grant execute ... to authenticated`
   cho cả 4 (chữ ký đầy đủ kiểu tham số trong tên, ví dụ
   `public.practice_top_wrong_questions(integer)`).
8. Cập nhật `schema-invariants.sql`: allow-list + 4 khối đối chứng grant.
9. `npm run db:reset` → `bash scripts/run-sql-tests.sh local supabase/tests/schema-invariants.sql`
   phải XANH. **Điều phối với Phase 2 trước khi chạy:** `db:reset` xoá sạch mọi fixture đang có
   trên Supabase local — nếu Phase 2 đang chạy song song và đã dựng 2 HS + lượt luyện để test tay/
   `verify-practice-history-fn.ts`, bước này xoá luôn dữ liệu đó giữa chừng. Chạy bước 9 **trước
   khi** Phase 2 bắt đầu dựng fixture, hoặc báo Phase 2 dựng lại fixture ngay sau khi bước này chạy
   xong (xem `plan.md` § Dependencies).
10. Viết `supabase/tests/practice-dashboard-stats.sql`: dựng 1 GV + 1 GV khác + 1 đề + 2 HS + 3 lượt
    luyện đã nộp; assert (a) 4 hàm trả số đúng, (b) GV khác gọi `practice_exam_summary` /
    `practice_exam_weak_questions` của đề không phải của mình → lỗi `42501`, (c) GV khác gọi
    `practice_dashboard_overview` / `practice_top_wrong_questions` → **0 hàng, không lỗi**,
    (d) `anon` gọi cả 4 → permission denied.
11. Chạy test bằng `bash scripts/run-sql-tests.sh local supabase/tests/practice-dashboard-stats.sql`.
12. Xác minh bằng `psql` thủ công: `select * from practice_exam_summary('<exam-uuid>');` dưới role
    `authenticated` giả lập (theo đúng cách `supabase/tests/exam-question-stats.sql` set
    `request.jwt.claims`).

## Todo List

- [x] Xác nhận timestamp migration sắp sau `20260806200000`
- [x] `practice_exam_summary(p_exam_id)` + gate + comment "vì sao hàm mới" — `avg_raw_percent` là
      `sum(raw_correct)/sum(raw_total)` CÓ TRỌNG SỐ, KHÔNG PHẢI `avg()` của tỷ lệ từng lượt
- [x] `practice_exam_weak_questions(p_exam_id)` — output khớp Y NGUYÊN `PracticeWeakQuestion`
- [x] `practice_dashboard_overview()` — left join, đề 0 lượt vẫn hiện
- [x] `practice_top_wrong_questions(p_limit)` — group by CÓ `exam_id`, clamp limit
- [x] `practice_dashboard_overview`/`practice_top_wrong_questions`: assert `auth.uid() is not null`
      raise `42501` nếu null (không chỉ dựa mệnh đề WHERE lọc 0 hàng)
- [x] revoke/grant + `comment on function` cho cả 4
- [x] `schema-invariants.sql`: allow-list + 4 khối đối chứng
- [x] `supabase/tests/practice-dashboard-stats.sql` (4 nhóm assert)
- [x] `db:reset` + chạy 2 suite SQL, cả hai XANH
- [x] Đối chiếu thủ công bằng `psql`

## Success Criteria

- 4 hàm tồn tại, `authenticated` EXECUTE được, `anon` KHÔNG.
- `test:schema` XANH (allow-list đã cập nhật) và `practice-dashboard-stats.sql` XANH.
- GV A gọi hàm theo-đề của GV B → `42501`; gọi 2 hàm toàn-hệ-thống → 0 hàng.
- Không cột nào trong 4 output chứa `question_text` / `correct_answer` / `explanation` /
  `transcript` (grep file migration để chứng minh).
- Số của `practice_exam_summary` khớp đếm tay bằng `psql` trên dữ liệu test.

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Quên cập nhật allow-list `schema-invariants.sql` | **Cao** | `test:schema` đỏ, tưởng do việc khác | Bước 8-9 là bước riêng, chạy suite ngay sau khi viết |
| Ai đó "DRY hoá" bằng cách sửa `practice_weak_questions` | Trung bình | Vỡ `student-practice.tsx` đang chạy | Comment đầu file migration nói rõ lý do; SQL test cũ (`practice-mode.sql`) vẫn phải xanh |
| Điểm TB tính lẫn `scope='part'` (total_score NULL) | Trung bình | GV đọc sai số liệu | Hai cột riêng `avg_total_score` / `avg_raw_percent`, filter trong hàm |
| `top_wrong_questions` gộp thiếu `exam_id` | Trung bình | Trộn câu 101 của 2 đề → số vô nghĩa | Group by có `exam_id`, comment M2, assert trong SQL test bằng 2 đề |
| Timestamp migration sắp trước file đã có | Thấp | `db:reset` chạy sai thứ tự | Bước 1 kiểm tra trước |
| Mệnh đề WHERE lọc quyền bị sửa/mất ở lần refactor sau | Thấp | **Nghiêm trọng** — hàm toàn hệ thống trả dữ liệu GV khác, không lỗi | Assert `auth.uid() is not null` ở đầu hàm; test SQL ca (b)/(c) giữ nguyên qua mọi lần sửa |
| `db:reset` (bước 9) chạy đè lên fixture Phase 2 đang test song song | Trung bình | Phase 2 tưởng nhầm là bug của chính nó, mất thời gian | Điều phối thời điểm — xem bước 9 + `plan.md` § Dependencies |

**Rollback:** phase này chỉ THÊM hàm. Hoàn tác = `drop function` 4 hàm + revert
`schema-invariants.sql`. Không có bảng, cột, dữ liệu nào bị đổi → không cascade.

## Security Considerations

- **NEVER #2 vẫn áp dụng dù đây là luyện tập.** `questions` deny-all với `authenticated`; đó CHÍNH
  là lý do phải là RPC `security definer`, không phải query thẳng từ client.
- Gate ownership là **dòng đầu tiên** của mỗi hàm theo-đề. `auth.uid()` NULL với `service_role` →
  Edge Function không lách qua được (giống `exam_question_stats`).
- Output chỉ là số đếm + `question_no`/`part`. Số lần sai **không nói ra đáp án là gì** → không bị
  §8 chi phối, GV xem ngay không cần mở review.
- `p_limit` clamp phía server. Không có tham số nào khác nhận từ client.
- `set search_path = ''` chặn search_path hijack — bắt buộc với `security definer`.
- 2 hàm toàn hệ thống assert `auth.uid() is not null` (raise `42501`) TRƯỚC khi chạy query — gate
  thật vẫn là mệnh đề WHERE, assert này chỉ là lưới an toàn phụ cho ca gọi sai bối cảnh hoàn toàn.

## Next Steps

- **Song song:** Phase 02 (Edge Function HS) — không phụ thuộc phase này.
- **Mở khoá:** Phase 03 (UI GV) cần đúng tên + hình dạng output của 4 hàm này.
- **Bàn giao cho P5:** tên file test để P5 đăng ký `test:practice-dashboard` trong `package.json`.
</content>
