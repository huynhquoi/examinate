---
phase: 5
title: "Lớp học và tiến độ theo lớp"
status: code-done
effort: "14h"
---

# Phase 5: Lớp học và tiến độ theo lớp

## Context Links

- [plan.md](./plan.md) · [phase 4](./phase-04-go-dang-nhap-bang-ten.md)
- 4 hàm gate theo `students.created_by` (đã kiểm trên DB local): `practice_history_page`, `practice_student_exams`, `dictation_history_page`, `practice_weak_questions`
- `supabase/functions/teacher-attempt-detail/index.ts` (lọc `.eq('created_by', teacherId)`)
- UI: `src/routes/teacher/{students,student-detail,teacher-app,teacher-shell}.tsx`; 6 file đọc `class_label`

## Overview

- Priority: P1. Status: pending.
- Thêm lớp học (mỗi học viên một lớp), đổi quyền xem học viên từ "người tạo" sang "giáo viên của lớp", mở `/teacher` cho role teacher, thêm bảng tiến độ theo lớp.

## Key Insights

- Một hàm SQL `can_view_student()` dùng ở mọi nơi (RLS, RPC, function) để không có hai cách kiểm lệch nhau.
- Hàng `students` của GV/admin có `class_id` NULL nên không bao giờ hiện trong danh sách lớp.
- Index theo `student_id` đã có trên `practice_attempts`, `dictation_attempts`, `study_checks`, `vocab_review_events`, `study_answers` (PK) → bảng tiến độ không cần index mới.
- Trước phase 6 chưa có tài khoản teacher thật; ca teacher chỉ có trong test.

## Requirements

- Functional: GV tạo/đổi tên/xoá lớp; thêm học viên (từng em hoặc dán `Họ tên, email`); chuyển lớp trong các lớp của mình; bảng tiến độ; bấm một em ra trang chi tiết hiện có.
- Lớp còn học viên → không xoá được (409 `class_has_students`), giao diện nói rõ phải chuyển hoặc xoá học viên trước.
- Non-functional: GV A không đọc được gì của lớp GV B; bảng tiến độ là một truy vấn.

## Architecture

```
classes(id, name, teacher_id → auth.users ON DELETE RESTRICT, created_at)
  unique (teacher_id, lower(btrim(name)))
  RLS: is_admin() OR (app_role() = 'teacher' AND teacher_id = auth.uid())
students.class_id → classes ON DELETE RESTRICT   (NULL = chưa có lớp, chỉ admin thấy)

can_view_student(p_student_id) → bool   security definer, stable
  is_admin() OR (app_role() = 'teacher' AND học viên thuộc lớp có teacher_id = auth.uid())

class_progress(p_class_id) → mỗi học viên một dòng
  student_id, full_name, email, has_account, last_activity_at,
  full_tests, best_total, latest_total, part_attempts, dictation_attempts, study_answered
```

- `students` policy SELECT: `can_view_student(id)`.
- 4 hàm lịch sử: thay `s.created_by = auth.uid()` bằng `can_view_student(p_student_id)`.
- 4 hàm dashboard (`practice_dashboard_overview`, `practice_exam_summary`, `practice_exam_weak_questions`, `practice_top_wrong_questions`): thêm `is_admin()` cạnh `e.created_by = auth.uid()`. Lý do: admin bị vô hiệu/hạ quyền vẫn đọc được số liệu đề mình tạo (review phase 1, H1; chủ dự án chốt làm ở phase này).
- `teacher-attempt-detail`: `requireRole(['admin','teacher'])`, rồi gọi `can_view_student` bằng client mang JWT của người dùng (thay cho lọc `created_by`).
- `manage-users` nhận role teacher cho action học viên: `classId` bắt buộc và phải là lớp của mình; học viên đích phải qua `can_view_student`. Thêm `move-student {studentId, classId}`. Tham số `classLabel` bị bỏ.
- Route: `/teacher/classes`, `/teacher/classes/:classId`, giữ `/teacher/students/:studentId/...`. Các trang chỉ admin (đề, luyện tập, bảng điểm, công cụ, danh sách mọi học viên) tạm ở `/teacher/*` sau `RequireRole('admin')`; phase 6 chuyển sang `/admin/*`.

## Related Code Files

- Create: `supabase/migrations/20261228090000_classes.sql`, `supabase/tests/classes.sql`, `src/routes/teacher/{classes,class-detail}.tsx`, `src/features/teacher/{use-classes.ts,use-class-progress.ts,require-role.tsx}`, `src/features/teacher/components/{class-progress-table,class-form-dialog,class-add-students}.tsx`
- Modify: `supabase/functions/teacher-attempt-detail/index.ts`, `manage-users/{index.ts,student-actions.ts}`; `src/routes/teacher/{teacher-app,teacher-shell,teacher-breadcrumbs,student-detail,students}.tsx`; `src/features/teacher/{require-auth.tsx,use-students.ts,parse-student-lines.ts}`, `components/{student-row,student-bulk-import}.tsx`; `scripts/verify-role-matrix.ts`, `verify-manage-users.ts`, `verify-teacher-attempt-detail.ts`, `verify-student-parse.ts`; `supabase/tests/teacher-student-activity.sql`, `practice-mode.sql`; `package.json`; `CLAUDE.md` §4, §8
- Delete: không (cột `students.class_label` ngừng đọc ở đây, drop ở phase 6)

## Implementation Steps

1. Migration: `classes` + RLS + grant (select/insert/update/delete cho `authenticated`, liệt kê tường minh); `students.class_id` + index; backfill: mỗi cặp `(created_by, btrim(class_label))` khác rỗng thành một lớp rồi gán `class_id`.
2. `can_view_student()`; đổi policy SELECT của `students`; tạo lại 4 hàm lịch sử (chép thân hàm từ migration mới nhất của từng hàm, chỉ đổi dòng gate). Tạo lại 4 hàm dashboard kèm `is_admin()`.
3. `class_progress()`: gate ở đầu hàm (admin hoặc chủ lớp), một truy vấn với các subquery tổng hợp theo `student_id`. `explain analyze` với lớp 100 em × 50 lượt.
4. `teacher-attempt-detail` và `manage-users` theo Architecture.
5. Frontend: `require-role.tsx` bọc từng nhóm route; NAV theo role (teacher chỉ thấy "Lớp học"); `/teacher` chuyển về `classes`.
6. Trang lớp: danh sách + tạo/đổi tên/xoá. Xoá lớp còn học viên → hiện thông báo 409, không xoá.
7. Trang chi tiết lớp: bảng tiến độ (sắp theo hoạt động gần nhất), thêm học viên, cấp tài khoản/đặt lại mật khẩu, chuyển lớp, xoá học viên. `/teacher/students` còn cho admin: mọi học viên, lọc "chưa có lớp", nút xếp lớp.
8. Test: `classes.sql` (unique tên, backfill, chặn xoá, `can_view_student`); `verify-role-matrix.ts` với 2 teacher + 2 lớp: RLS `students`/`classes`, 4 hàm lịch sử, `class_progress`, `teacher-attempt-detail`, từng action `manage-users`; teacher gọi 4 hàm dashboard → rỗng; admin bị vô hiệu CÓ đề và học viên gọi đủ 8 hàm → rỗng.
9. `CLAUDE.md` §4 (`classes`, `class_id`), §8 (gate cổng 3 theo `can_view_student`). `npm run build`, `verify:all`, `reviewer`.

## Todo List

- [x] Migration `classes` + backfill từ `class_label`
- [x] `can_view_student` + 4 hàm lịch sử + policy `students`
- [x] `is_admin()` cho 4 hàm dashboard; bỏ ngoại lệ "8 RPC" ở CLAUDE.md NEVER #11
- [x] `class_progress`
- [x] `teacher-attempt-detail`, `manage-users` cho teacher
- [x] Trang lớp, chi tiết lớp, NAV và route theo role
- [x] Ma trận quyền 2 teacher
- [x] CLAUDE.md §4, §8
- [ ] Deploy (chủ dự án): `db push` → 2 function → Vercel

## Success Criteria

- Teacher A: 0 hàng khi đọc `students`/`classes` của teacher B; 4 hàm lịch sử, `class_progress`, `teacher-attempt-detail`, `manage-users` trên học viên lớp B đều bị từ chối.
- Teacher mở URL trang đề/bảng điểm → bị chặn ở route VÀ ở server (403 từ function, 0 hàng từ PostgREST).
- Lượt làm bài của chính GV không xuất hiện trong bảng tiến độ lớp nào.
- Sau migration: học viên cũ nằm đúng lớp theo `class_label`; trang chi tiết học viên vẫn mở được với admin.
- Xoá lớp còn học viên → 409, dữ liệu nguyên vẹn.

## Risk Assessment

- Đổi gate sót một hàm → GV thấy rỗng, hoặc tệ hơn thấy lớp khác. Ma trận ở bước 8 gọi đủ 8 hàm đang cấp cho `authenticated` (danh sách trong báo cáo rà soát).
- Giữa `db push` và Vercel: bản frontend cũ vẫn chạy với admin (admin qua `is_admin()` ở mọi gate mới).
- Học viên cũ không có `class_label` → `class_id` NULL, chỉ admin thấy: đúng ý, ghi trong runbook.

## Security Considerations

- `classes.teacher_id` bị `with check` ép bằng `auth.uid()` với teacher; chỉ admin đổi chủ lớp (phase 6).
- Teacher bị hạ role/vô hiệu mất quyền ngay vì `app_role()` đọc DB mỗi lần.
- `manage-users` kiểm quyền trên `classId` và `studentId` bằng dữ liệu đọc từ DB, không tin cặp giá trị client gửi.
- Email học viên chỉ trả cho GV của lớp và admin.

## Next Steps

- Phase 6: khu `/admin`, tạo tài khoản giáo viên, chuyển chủ lớp.
