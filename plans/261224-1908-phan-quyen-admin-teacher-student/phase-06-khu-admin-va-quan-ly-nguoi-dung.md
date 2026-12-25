---
phase: 6
title: "Khu admin và quản lý người dùng"
status: code-done
effort: "11h"
---

# Phase 6: Khu admin và quản lý người dùng

## Context Links

- [plan.md](./plan.md) · [phase 5](./phase-05-lop-hoc-va-tien-do-theo-lop.md)
- `supabase/functions/manage-users/` (phase 2, 5), `profiles.is_disabled` (phase 1)
- `src/routes/teacher/teacher-app.tsx` (nơi đặt `QueryClientProvider`), `src/App.tsx:88`

## Overview

- Priority: P2. Status: code xong, chờ deploy.
- Chuyển các trang chỉ admin sang `/admin/*`, thêm trang Người dùng (tạo giáo viên, đổi teacher ↔ student, vô hiệu hoá, đặt lại mật khẩu, chuyển chủ lớp), và rà lại tài liệu lần cuối.

## Key Insights

- Một admin: không có action nào tạo hay nâng lên admin. Thêm admin = một câu SQL trong runbook. Nhờ vậy các gate `exams.created_by` hiện có không cần sửa.
- Vô hiệu hoá bằng `profiles.is_disabled` có hiệu lực ngay ở mọi gate server, không phụ thuộc token còn hạn.
- Không xoá tài khoản giáo viên: `classes.teacher_id` là `ON DELETE RESTRICT`. Vô hiệu hoá là đủ.
- `/admin` và `/teacher` phải dùng CHUNG một chunk lazy và một `QueryClient`; tách hai chunk là có hai cache.
- Lượt làm bài của chính GV/admin vẫn được đếm trong 4 hàm dashboard luyện tập. Chấp nhận ở kế hoạch này; xử lý khi làm lại thống kê.

## Requirements

- Functional: danh sách người dùng (tìm tên/email, lọc role, 50 dòng/trang); tạo giáo viên; đổi teacher ↔ student; bật/tắt vô hiệu hoá; đặt lại mật khẩu; chuyển chủ lớp. Link `/teacher/exams…` cũ tự chuyển sang `/admin/…`.
- Non-functional: admin không tự vô hiệu hoá hay tự đổi role; teacher không tải được dữ liệu trang admin.

## Architecture

```
src/routes/staff/staff-app.tsx      QueryClientProvider + <Routes>, nhận prop area: 'teacher' | 'admin'
  /teacher/*  classes, classes/:id, students/:id/…            (teacher, admin)
  /admin/*    exams, exams/new, exams/:id/edit, practice, scores, tools/pdf-cutter,
              students, users                                  (chỉ admin)

admin_list_users(p_query, p_role, p_limit, p_offset)   security definer, gate is_admin()
  → user_id, email, full_name, role, is_disabled, class_name, class_count, created_at, total

manage-users (admin)
  create-teacher {email, fullName, password?}  → auth user (email_confirm) + profiles(teacher) + hàng students của họ
  set-role       {userId, role: 'teacher'|'student'}
  set-disabled   {userId, disabled}
  reset-password {userId, password}
  reassign-class {classId, teacherId}
```

- `set-role`: từ chối khi đích là admin hoặc chính mình; hạ teacher còn lớp → 409 `has_classes`; nâng student lên teacher → `students.class_id = NULL`.
- `set-disabled`: từ chối khi đích là admin.
- `reassign-class`: `teacherId` phải là teacher/admin đang hoạt động.
- Migration cùng phase drop cột `students.class_label`.

## Related Code Files

- Create: `supabase/migrations/20261229090000_admin_users.sql`, `supabase/functions/manage-users/staff-actions.ts`, `supabase/tests/admin-list-users.sql`, `src/routes/staff/{staff-app,staff-shell,admin-breadcrumbs}.tsx`, `src/routes/admin/users.tsx`, `src/features/teacher/use-users.ts`, `src/features/teacher/components/{user-table,user-create-dialog,user-role-select,class-reassign-dialog}.tsx`
- Modify: `src/App.tsx` (hai route `/teacher/*`, `/admin/*` cùng lazy `StaffApp`); chuyển `src/routes/teacher/{exams,import-exam,edit-exam,practice-dashboard,scores,tools-pdf-cutter,students}.tsx` sang `src/routes/admin/` và sửa mọi `Link`/`navigate` tới chúng; `src/routes/teacher/teacher-breadcrumbs.ts`; `supabase/functions/manage-users/index.ts`; `src/features/teacher/manage-users-api.ts`; script có đường dẫn `/teacher/` (`grep -rln "/teacher/" scripts`); `scripts/verify-manage-users.ts`, `verify-role-matrix.ts`, `verify-student-bundle.ts`; `package.json`; `CLAUDE.md`; `docs/deployment.md`
- Delete: `src/routes/teacher/{teacher-app,teacher-shell}.tsx` (thay bằng `staff-*`)

## Implementation Steps

1. Migration: `admin_list_users` (grant execute cho `authenticated`, gate `is_admin()` ở dòng đầu, `set search_path = ''`, chỉ trả các cột đã liệt kê); drop `students.class_label`.
2. `staff-actions.ts` với 5 action và các chặn ở Architecture.
3. `StaffApp`: một `QueryClient` ở module scope; `App.tsx` gắn cùng component lazy vào `/teacher/*` và `/admin/*`. Route cũ (`/teacher/exams`, `/teacher/exams/new`, `/teacher/exams/:id/edit`, `/teacher/practice`, `/teacher/scores`, `/teacher/tools/pdf-cutter`, `/teacher/students`) → `<Navigate>` sang `/admin/…`.
4. `staff-shell.tsx`: NAV theo role. Teacher: Lớp học. Admin: Lớp học, Học viên, Người dùng, Đề thi, Luyện tập, Bảng điểm, Công cụ. Mục "Quản lý" ở sidebar học viên trỏ `/teacher/classes` (teacher) hoặc `/admin/exams` (admin).
5. Trang `/admin/users`: bảng + tìm + lọc + phân trang; tạo giáo viên (mật khẩu sinh ngẫu nhiên, hiện một lần); chọn role; công tắc vô hiệu hoá có xác nhận; đặt lại mật khẩu. Trang lớp thêm nút "Chuyển giáo viên" cho admin.
6. Test: teacher/student gọi `admin_list_users` và 5 action → từ chối; tự đổi role/tự vô hiệu → 409; hạ teacher còn lớp → 409; `set-role` với `role: 'admin'` → 400; người bị vô hiệu gọi `practice-hub` và `class_progress` bằng token còn hạn → từ chối.
7. `verify-student-bundle.ts`: xác nhận TanStack Query vẫn không vào bundle tĩnh của `main.tsx` sau khi đổi cấu trúc route.
8. Rà `CLAUDE.md` lần cuối: §1 (3 role, luồng admin/GV/HS), §2 #5 (nhóm route), §4 (`classes`, bỏ `class_label`), §5 (`/admin/exams/new`), §7 (TanStack Query chỉ trong chunk quản lý `/teacher` + `/admin`), §8 (cổng 2, 3), §10 (trỏ tới kế hoạch này).
9. Runbook trong `docs/deployment.md`: tạo giáo viên đầu tiên; câu SQL thêm admin; khôi phục khi vô hiệu nhầm.
10. `npm run build`, `verify:all`, `verify:all:remote`, `reviewer`.

## Todo List

- [x] Trang tài khoản hiện cả tài khoản mồ côi (không có hàng `profiles`/`students`, sinh ra khi hoàn tác lỗi ở `manage-users`) và xoá được
- [x] Migration `admin_list_users` + drop `class_label`
- [x] 5 action admin trong `manage-users`
- [x] `StaffApp` + `/admin/*` + chuyển hướng link cũ
- [x] Trang Người dùng + chuyển chủ lớp
- [x] Test các chặn + vô hiệu hoá tức thì
- [x] Rà CLAUDE.md + runbook
- [ ] Deploy (chủ dự án): `db push` → `manage-users` → Vercel

## Success Criteria

- Admin tạo một giáo viên; người đó đăng nhập, tạo lớp, thêm học viên, xem tiến độ; mở `/admin/exams` thì bị chặn và không có request nào trả dữ liệu đề.
- Link cũ `/teacher/exams/:id/edit` mở đúng trang ở `/admin`.
- Không có action nào tạo ra hoặc gỡ bỏ một admin.
- Tài khoản bị vô hiệu mất quyền ở request kế tiếp.
- `grep -rn "class_label" src supabase/functions scripts` không còn kết quả; `verify:student-bundle` xanh.

## Risk Assessment

- Drop `class_label` khi frontend cũ còn đọc → phase 5 đã ngừng đọc; kiểm grep trước khi viết migration.
- Đổi route làm đỏ script kiểm breadcrumb/trang → chạy `verify:breadcrumbs`, `verify:score-conversion-page`, `verify:import-exam-web` sau bước 3.
- Vô hiệu nhầm giáo viên → học viên của lớp không ảnh hưởng (vẫn làm bài được); bật lại ở cùng trang.

## Security Considerations

- Chỉ action của admin nhận tham số `role`, và chỉ nhận `teacher`/`student`.
- `admin_list_users` đọc `auth.users` bằng `security definer`: không trả cột nào ngoài danh sách, không trả hash mật khẩu.
- Mật khẩu không vào log, không vào response của lần gọi sau.

## Next Steps

- Kế hoạch riêng: từ vựng hệ thống; thống kê cho admin (loại lượt của GV/admin khỏi số liệu); nhiều admin dùng chung kho đề nếu cần.
