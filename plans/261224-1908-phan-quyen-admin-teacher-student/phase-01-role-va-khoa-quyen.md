---
phase: 1
title: "Role và khoá quyền"
status: in-progress
effort: "6h"
---

# Phase 1: Role và khoá quyền

## Context Links

- [plan.md](./plan.md) · [báo cáo brainstorm](../reports/brainstorm-261224-1908-phan-quyen-admin-teacher-student.md)
- RLS hiện tại: `supabase/migrations/20260728120100_rls_policies.sql`, `20260925090000_exam_tags_and_hub_page.sql` (dòng 60–79)
- Function chỉ kiểm "đã đăng nhập": `supabase/functions/import-exam/index.ts:25`, `score-conversion/index.ts:27`

## Overview

- Priority: P1 (chặn mọi phase sau). Status: code xong, chờ deploy.
- Thêm khái niệm role và đóng mọi chỗ đang coi "có tài khoản Auth = giáo viên". Sau phase này người dùng không thấy gì thay đổi: mọi tài khoản hiện có thành admin.

## Key Insights

- Hôm nay tài khoản Auth nào cũng: gọi được `import-exam`, `score-conversion?action=save`; INSERT được `exams`/`students` (policy chỉ đòi `created_by = auth.uid()`); INSERT được `tags` (`using (true)`). Đề do người lạ INSERT sẽ hiện ở hub vì `is_disabled` mặc định `false`.
- Đã kiểm trên DB local (migration `20261224150000`): `authenticated` chỉ có quyền bảng trên `exams`, `students`, `tags`, `exam_tags`; không có policy nào ở schema `storage`.
- 8 RPC cấp cho `authenticated` (4 hàm dashboard gate `exams.created_by`, 4 hàm lịch sử gate `students.created_by`) đều lọc theo `auth.uid()` trong truy vấn: người không sở hữu gì nhận rỗng. Không phải lỗ, không sửa ở phase này.
- `supabase/seed.sql` tự chèn 2 hàng `auth.users` SAU khi migration chạy → backfill không thấy chúng. Không thêm `profiles` vào seed thì `db reset` xong tài khoản GV local mất quyền.
- Role đặt ở `user_metadata` thì user tự sửa được → phải là bảng riêng, chỉ service_role ghi.

## Requirements

- Functional: 3 role `admin | teacher | student`; cờ vô hiệu hoá; mọi tài khoản hiện có → admin.
- Non-functional: fail closed (không có hàng `profiles`, hoặc bị vô hiệu → không quyền gì); một nguồn kiểm role cho SQL, một cho Edge.

## Architecture

```
profiles(user_id PK → auth.users ON DELETE CASCADE,
         role text CHECK in ('admin','teacher','student'),
         is_disabled boolean NOT NULL DEFAULT false, created_at)
RLS: SELECT hàng của mình, hoặc is_admin(). KHÔNG grant insert/update/delete cho authenticated.

app_role() → text   security definer, stable, search_path ''
                    role của auth.uid(); NULL nếu không có hàng hoặc is_disabled
is_admin() → bool   app_role() = 'admin'
```

- Edge: `_shared/require-role.ts` → `requireRole(req, allowed)` trả `{ ok, userId, role, admin }` hoặc `{ ok:false, response }`. `getUser()` bằng JWT của request, rồi đọc `profiles` bằng service_role. 401 khi chưa đăng nhập, 403 gộp khi sai role/bị vô hiệu.
- RLS `exams`, `students`, `tags`, `exam_tags`: thêm `public.is_admin()` vào cả `using` lẫn `with check`, giữ điều kiện `created_by` đang có.

## Related Code Files

- Create: `supabase/migrations/20261225090000_user_roles.sql`, `supabase/functions/_shared/require-role.ts`, `supabase/tests/user-roles.sql`, `scripts/verify-role-matrix.ts`, `scripts/lib/role-fixtures.ts`, `src/features/teacher/use-account-role.ts` (đọc role; tách khỏi `use-teacher-session.ts` để không truy vấn lặp)
- Modify: `supabase/functions/{import-exam,edit-exam,delete-exam,score-conversion,teacher-attempt-detail}/index.ts`; `src/features/teacher/require-auth.tsx`; `supabase/seed.sql`; `scripts/verify-rls.ts`, `scripts/verify-teacher-attempt-detail.ts`; 6 SQL test chạy dưới quyền `authenticated` (`exam-detail-stats`, `exam-tags-and-hub-page`, `practice-dashboard-stats`, `practice-mode`, `rls-teacher-policies`, `teacher-student-activity`); 11 SQL test còn lại chỉ dùng `auth.users` làm khoá ngoại, không cần sửa; `package.json` (`test:user-roles`, `verify:role-matrix`, nối vào `verify:all`); `CLAUDE.md` §2, §4
- Delete: không

## Implementation Steps

1. Migration: tạo `profiles` + RLS + grant (select cho authenticated; đủ 4 quyền cho service_role, liệt kê tường minh, không `grant all`).
2. Backfill trong cùng migration: `insert into profiles select id, 'admin' from auth.users`. Thêm `do $$` kiểm: `auth.users` có hàng thì phải có ít nhất 1 admin.
3. Tạo `app_role()`, `is_admin()`; `revoke all ... from public, anon`; `grant execute` cho `authenticated`, `service_role`.
4. Drop + tạo lại policy của `exams`, `students`, `tags`, `exam_tags` kèm `is_admin()`.
5. Viết `requireRole()`. Thay khối `asTeacher.auth.getUser()` ở 5 function bằng `requireRole(req, ['admin'])`. Giữ nguyên `ownsExam()` phía sau.
6. Frontend: `useAccountRole` đọc `profiles.role` (select hàng của mình). `RequireAuth` chỉ cho `admin`; role khác → màn "Tài khoản không có quyền vào khu quản lý" + nút đăng xuất.
7. `seed.sql`: chèn `profiles(admin)` cho 2 user seed. `role-fixtures.ts`: `createUserWithRole(admin, role)` (tạo user + hàng `profiles`, trả hàm dọn); 2 script dùng helper này. 6 SQL test: thêm một dòng `insert into profiles` ngay sau chỗ chèn `auth.users`.
8. `verify-role-matrix.ts`: với 4 loại người gọi (admin, teacher, student, tài khoản không có profile) kiểm INSERT `exams`/`students`/`tags`/`exam_tags`, UPDATE `profiles.role` của chính mình, gọi 5 function.
9. Cập nhật `CLAUDE.md`: thêm NEVER "không đọc role từ body/`user_metadata`; mọi function quản lý gọi `requireRole`"; thêm `profiles` vào §4.
10. `npm run build`, `verify:all`, rồi giao `reviewer`.

## Todo List

- [x] Migration `profiles` + helper + policy mới
- [x] `requireRole()` + 5 function
- [x] Guard role ở `/teacher`
- [x] `role-fixtures.ts` + sửa script cũ
- [x] `user-roles.sql` + `verify-role-matrix.ts`
- [x] CLAUDE.md §2, §4
- [ ] Deploy (chủ dự án): `db push` → kiểm đăng nhập `/teacher` → 5 function → Vercel

## Success Criteria

- Student, teacher, tài khoản không profile: mọi INSERT/UPDATE ở bước 8 bị từ chối; 5 function trả 403.
- Admin: toàn bộ luồng GV hiện có chạy như cũ (`verify:all` xanh).
- Không ai tự đổi được `profiles.role` qua PostgREST.
- Sau `db push` lên prod: `select count(*) from profiles where role = 'admin'` ≥ 1 và đăng nhập `/teacher` vẫn vào được.

## Risk Assessment

- Khoá nhầm admin → backfill + assert trong migration; kiểm đăng nhập ngay sau `db push`, trước khi deploy function.
- Policy dùng `is_admin()` đọc `profiles` → hàm phải `security definer`, nếu không policy của `profiles` tự gọi lại chính nó.
- Test cũ tạo user không có profile sẽ đỏ → danh sách 2 script + 6 SQL test ở trên; chạy `verify:all` trước khi merge.
- Giữa `db push` và deploy function: không có gì gãy (function cũ không đọc `profiles`; policy mới vẫn cho admin).

## Security Considerations

- `profiles` không có đường ghi nào cho client. `app_role()` không nhận tham số (không hỏi role của người khác).
- Thông báo 403 gộp, không nói "thiếu role nào".

## Next Steps

- Phase 2 dùng `profiles` + `requireRole()` để cấp tài khoản học viên.
