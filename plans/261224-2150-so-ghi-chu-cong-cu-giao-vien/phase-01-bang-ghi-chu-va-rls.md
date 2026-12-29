# Phase 01 — Bảng ghi chú và RLS

Ưu tiên P2 · 3h · completed · [plan](plan.md)

## Tổng quan

Một bảng mới, client của giáo viên/admin đọc ghi thẳng qua PostgREST như bảng `classes`. Mẫu policy: `supabase/migrations/20261228090000_classes.sql` dòng 18–19. Mẫu test: `supabase/tests/classes.sql`, `supabase/tests/rls-teacher-policies.sql`.

## Yêu cầu

- Chỉ role admin/teacher đọc, thêm, sửa, xoá hàng CỦA MÌNH. Học viên, tài khoản bị vô hiệu, không có `profiles`: không quyền nào.
- Không ghi hộ được `user_id` của người khác.
- `exam_id`, `part`, `question_no` do DB điền, client gửi gì cũng bị ghi đè.
- Nội dung ≤ 20 KB.

## File

- Tạo `supabase/migrations/<timestamp sau 20261229090000>_teacher_question_notes.sql`
- Tạo `supabase/tests/teacher-question-notes.sql`
- Sửa `package.json` (script `test:teacher-notes`, `:remote`, thêm vào `verify:all` và `verify:all:remote`)
- Sửa `supabase/tests/schema-invariants.sql` nếu file đó liệt kê bảng/policy

## Thiết kế

```sql
create table public.teacher_question_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  exam_id uuid not null references public.exams (id) on delete cascade,
  part smallint not null,
  question_no smallint not null,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id),
  constraint teacher_question_notes_content_size check (octet_length(content::text) <= 20000),
  constraint teacher_question_notes_content_object check (jsonb_typeof(content) = 'object')
);
create index on public.teacher_question_notes (user_id, exam_id, question_no);
```

- Trigger `before insert or update`, hàm `security definer`, `set search_path = ''`: đọc `questions` nối `question_groups` theo `new.question_id`, gán `exam_id`, `part`, `question_no`, `updated_at = now()`. Không tìm thấy câu → `raise exception`. Trên UPDATE giữ nguyên `user_id` và `question_id` cũ (gán lại từ `old`).
- RLS bật. Một policy `for all to authenticated`:
  `using (user_id = (select auth.uid()) and (select public.app_role()) in ('admin','teacher'))`, `with check` y hệt.
- `grant select, insert, update, delete on ... to authenticated`; `revoke all ... from anon`.
- Kiểu cột `id` của `questions`/`exams` lấy theo schema thật (kiểm trước khi viết).

## Các bước

1. Kiểm kiểu khoá của `questions`, `exams` và cách `app_role()` trả về khi tài khoản bị vô hiệu (phải là NULL).
2. Viết migration; áp vào DB local bằng `supabase migration up` (KHÔNG `db:reset`).
3. Viết test SQL, theo mẫu đổi JWT của `classes.sql`:
   - giáo viên thêm, đọc, sửa, xoá ghi chú của mình
   - trigger ghi đè `exam_id`/`part`/`question_no` sai do client gửi
   - giáo viên B không thấy, không sửa, không xoá hàng của A
   - insert với `user_id` của người khác bị chặn
   - học viên: select rỗng, insert bị chặn; `anon` bị chặn
   - giáo viên bị `is_disabled` hoặc hạ thành student: không đọc được nữa
   - `question_id` không tồn tại → lỗi; nội dung > 20 KB → lỗi
   - xoá câu/đề → ghi chú mất theo
4. Thêm script npm, chạy `npm run test:teacher-notes` và các test RLS cũ.

## Xong khi

Test mới và toàn bộ test SQL cũ xanh trên local.

## Rủi ro

- Policy `for all` sai một vế là lộ ghi chú chéo giáo viên → test B-không-thấy-A là bắt buộc.
- `exams.id` cascade trùng đường với cascade qua `questions`: vô hại, giữ để xoá đề luôn sạch.
