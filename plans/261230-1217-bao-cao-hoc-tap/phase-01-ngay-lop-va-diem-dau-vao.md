# Đợt 1: Ngày của lớp và điểm đầu vào

## Context Links
- [plan.md](plan.md), [thiết kế](../reports/brainstorm-261230-1210-bao-cao-hoc-tap.md)
- Mẫu RPC ghi: `student_goal_set` trong `supabase/migrations/20270111090000_class_progress_assignment_results.sql`
- Mẫu UI: `src/features/teacher/classes/student-goal-editor.tsx`, `use-student-goal.ts`

## Overview
Priority P2. Status: code xong, đã test và review; chưa merge, chưa lên remote. Thêm dữ liệu mà đợt 2 cần: ngày bắt đầu, ngày kết thúc dự kiến của lớp, và điểm đầu vào của học viên.

## Key Insights
- `authenticated` chỉ có quyền ghi cột `classes.name`; thêm cột mới không tự mở quyền ghi. Giữ vậy, ghi ngày qua RPC như `class_set_ended`.
- `authenticated` chỉ được SELECT bảng `students`, nên điểm đầu vào phải ghi qua RPC.
- RLS của `students` là `can_view_student()`: học viên không đọc được cột mới. Function phía học viên chỉ select `id, full_name`; giữ nguyên.
- `student_profile_header` trả jsonb, thêm khoá không phá web cũ.

## Requirements
**Lớp**
- Hai ngày đều để trống được. Có cả hai thì `ends_on >= starts_on`.
- Độc lập với `ended_at`: qua ngày kết thúc dự kiến, lớp không tự đóng.
- Sửa ở menu bánh răng của lớp, mục "Ngày học". Trang lớp hiện "Từ 05/01/2027 đến 30/03/2027" khi có. Lớp đã kết thúc vẫn sửa được.

**Điểm đầu vào**
- Tổng 10–990. Nghe và Đọc mỗi phần 5–495, có cả hai hoặc bỏ trống cả hai; có thì cộng lại đúng bằng tổng. Tất cả chia hết cho 5.
- Có Nghe và Đọc thì form tự điền tổng, không bắt gõ ba số.
- Hiện và sửa ở đầu trang chi tiết học viên, cạnh "Mục tiêu". Chưa có thì ghi "Chưa có" kèm nút nhập.
- Học viên không thấy điểm này trong app.

## Architecture
Migration `20270114090000_class_dates_entry_scores.sql`:

```sql
alter table public.classes
  add column starts_on date, add column ends_on date,
  add constraint classes_dates_in_order check (ends_on >= starts_on);  -- NULL passes

alter table public.students
  add column entry_total integer, add column entry_listening integer, add column entry_reading integer,
  add constraint students_entry_scores_valid check (...);
```

CHECK của `students` phải viết để NULL không lọt: `(entry_listening is null) = (entry_reading is null)`, và khi có Nghe thì
`entry_total is not null and entry_total = entry_listening + entry_reading`. So sánh trần với NULL ra NULL, tức là qua CHECK.

| RPC | Ghi chú |
|---|---|
| `class_set_dates(p_class_id uuid, p_starts_on date, p_ends_on date) returns void` | `can_manage_class()` + role + lớp có thật. Ngày ngược → `22023 invalid_dates` |
| `student_entry_score_set(p_student_id uuid, p_total int, p_listening int, p_reading int) returns void` | Cổng như `student_goal_set`. Cả ba NULL = xoá. Sai → `22023 invalid_entry_score` |
| `student_profile_header` | `create or replace` từ bản mới nhất (20270111), thêm `entry_total`, `entry_listening`, `entry_reading`, `class_starts_on`, `class_ends_on` |

Cả hai RPC mới: `security definer`, `search_path = ''`, revoke all rồi chỉ grant execute cho `authenticated`.

## Related Code Files
**Tạo**
- `supabase/migrations/20270114090000_class_dates_entry_scores.sql`
- `supabase/tests/class-dates-entry-scores.sql`
- `src/features/teacher/classes/class-dates-dialog.tsx`
- `src/features/teacher/student-detail/entry-score-editor.tsx`, `use-entry-score.ts`, `entry-score.ts` (kiểm hợp lệ, hàm thuần)

**Sửa**
- `src/features/teacher/use-classes.ts`: `ClassRow` thêm `startsOn`, `endsOn`; hook `useSetClassDates`. File đã dài: nếu chạm 200 dòng thì đặt hook ở file riêng.
- `src/features/teacher/classes/class-settings-menu.tsx`, `src/routes/teacher/class-detail.tsx`
- `src/features/teacher/student-detail/student-detail-header.tsx`, `use-student-detail.ts`
- `scripts/verify-role-matrix.ts`: hai RPC mới; dòng cho phép data `null` đang chỉ nhận `student_goal_set`, phải nhận thêm RPC mới
- `package.json`: `test:class-dates`, đưa vào `verify:all`
- `CLAUDE.md` §4, `docs/deployment.md`

## Implementation Steps
1. Viết test SQL trước: hợp lệ, mép, sai, quyền. Chạy thấy đỏ.
2. Viết migration, áp bằng `supabase migration up` (KHÔNG `db:reset`). Test xanh.
3. Thêm RPC vào `verify:role-matrix`.
4. Kiểu dữ liệu và hook, rồi hai form. Ô ngày dùng `<input type="date">`; giữ ngày dạng chuỗi `YYYY-MM-DD`, không qua `new Date()`, để không lệch múi giờ.
5. Kiểm trình duyệt ở `/classes/:id`, `/students/:id` và bản `/admin`, màn 390 px.
6. Cập nhật tài liệu, chạy `verify:all`, rồi review.

## Todo List
- [x] Test SQL và migration (`test:class-dates`, verdict ghi 76/76 phép thử)
- [x] `verify:role-matrix` (có hai RPC mới; verdict ghi đạt)
- [x] Form ngày của lớp (`class-dates-dialog.tsx`, nối ở menu lớp)
- [x] Form điểm đầu vào (`entry-score-editor.tsx`, nối ở đầu trang học viên)
- [x] Kiểm trình duyệt, cả admin và giáo viên, màn 390 px (Playwright, 17/17 đạt)
- [x] CLAUDE.md §4, `docs/deployment.md` (đã sửa, có mục `test:class-dates`)
- [x] `verify:all` xanh trên code cuối: 96/96 bước, thoát 0 (`evidence/temper-results.json`). Review 9/10, không lỗi nghiêm trọng
- [ ] Deploy remote (`db push`, Vercel). CHƯA làm, chưa xác nhận

## Success Criteria
- Giá trị ở mép (10, 990, 5, 495) ghi được. Từ chối: 7, 995, chỉ có Nghe, Nghe + Đọc khác tổng, có Nghe/Đọc mà thiếu tổng.
- Ngày bằng nhau ghi được; ngày ngược bị từ chối ở cả form, RPC và CHECK.
- Giáo viên B, giáo viên bị khoá, học viên và `anon` không ghi được. Admin truyền id không tồn tại nhận `42501`.
- `update` thẳng ba cột điểm hay hai cột ngày qua PostgREST bị từ chối.
- Ngày hiện đúng như đã nhập, không lệch một ngày.

## Risk Assessment
| Rủi ro | Cách tránh |
|---|---|
| Chép nhầm bản cũ của `student_profile_header`, mất `target_total` | Lấy từ migration 20270111; chạy lại `test:student-detail` và `test:class-results` |
| CHECK lọt vì NULL | Test từng tổ hợp thiếu một cột |
| Người đọc nhầm ngày dự kiến với "đã kết thúc" | Ghi rõ "Ngày kết thúc dự kiến" và câu nhắc lớp không tự đóng |

## Security Considerations
- Điểm đầu vào là thông tin riêng của học viên: không log, không đưa vào payload học viên.
- Không cấp thêm quyền ghi cột nào cho `authenticated`.

## Deploy
`db push` trước, Vercel sau. Không có Edge Function. Trạng thái: chưa lên remote.

## Next Steps
Merge xong thì bắt đầu [đợt 2](phase-02-so-lieu-nhap-chot-va-ban-in.md) trên nhánh mới từ `main`.
