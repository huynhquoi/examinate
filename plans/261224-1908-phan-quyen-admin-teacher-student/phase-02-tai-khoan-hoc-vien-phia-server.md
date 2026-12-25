---
phase: 2
title: "Tài khoản học viên phía server"
status: in-progress
effort: "11h"
---

# Phase 2: Tài khoản học viên phía server

## Context Links

- [plan.md](./plan.md) · [phase 1](./phase-01-role-va-khoa-quyen.md)
- `supabase/functions/_shared/practice-identity.ts` (nguồn duy nhất của `studentId`, 12 function gọi)
- `src/features/teacher/use-students.ts` (đang ghi thẳng bảng `students` qua PostgREST)
- Supabase Auth: OAuth khi tắt đăng ký — `LinkAccount` đi tiếp, `CreateAccount` trả `signup_disabled` (https://github.com/supabase/auth/blob/master/internal/api/external.go)

## Overview

- Priority: P1. Status: code xong, chờ deploy.
- Gắn tài khoản Auth vào hàng `students`, thêm function cấp tài khoản, cho các function học viên nhận JWT song song với `identityToken` cũ. Học viên vẫn gõ tên như cũ cho tới phase 3; admin dùng khoảng này để điền email.

## Key Insights

- User tạo sẵn PHẢI `email_confirm: true`: khi Google gắn vào user có email chưa xác nhận, Auth xoá identity mật khẩu (`RemoveUnconfirmedIdentities` trong `external.go`).
- Prod đồng bộ Auth bằng `supabase config push` từ `config.toml` → provider Google phải khai trong `config.toml`; chỉ bật ở dashboard thì lần push sau sẽ tắt mất.
- Người dùng tự gọi được `auth.updateUser({ email })`. Bật xác nhận email thì đổi email phải qua thư; prod không có SMTP nên không đổi được. Phải kiểm bằng test, không suy đoán.
- Đăng nhập mật khẩu chỉ bị giới hạn 150 lần/5 phút/IP, không khoá theo tài khoản → mật khẩu phải do hệ thống sinh, không để GV tự gõ mật khẩu yếu.
- Email Google phải trùng email GV nhập. GV gõ sai → em đó không vào được → cần action sửa email.
- `students.user_id` mà client ghi được thì GV trỏ được hàng học viên sang tài khoản khác → bỏ mọi quyền ghi trực tiếp, đi qua function.
- `practice_identify` khớp tên trên toàn bảng; hàng `students` của GV/admin không được lọt vào đường gõ tên.

## Requirements

- Functional: cấp/sửa email, đặt/đặt lại mật khẩu, tạo/sửa/xoá học viên qua một function; function học viên nhận JWT; bật provider Google.
- Non-functional: không để lại tài khoản mồ côi khi tạo dở; không log mật khẩu; đường `identityToken` cũ không đổi hành vi.

## Architecture

```
students.user_id uuid UNIQUE NULL → auth.users ON DELETE SET NULL

manage-users (verify_jwt=false, requireRole(['admin']) ở phase này)
  create-student {fullName, email?, password?, studentCode?, classLabel?}
  bulk-create    {rows:[{fullName, email?}]}        (≤ 50 dòng/lần gọi; client chia lô)
  update-student {studentId, fullName?, studentCode?, classLabel?}
  set-account    {studentId, email, password?}      (tạo tài khoản, hoặc đổi email nếu đã có)
  reset-password {studentId, password}
  delete-student {studentId}

resolveIdentity(admin, req, legacyToken)
  1. Bearer là JWT người dùng → getUser → profiles (không is_disabled) → students.user_id
  2. Không có user → dùng legacyToken như hôm nay
```

- `set-account`: `auth.admin.createUser({ email, password?, email_confirm: true })` → insert `profiles(student)` → update `students.user_id`. Bước sau lỗi thì `deleteUser` để hoàn tác.
- Mỗi tài khoản admin/teacher có một hàng `students` (`user_id = created_by = chính họ`), tạo bằng backfill trong migration.
- `practice_identify`: bỏ qua hàng có `user_id` thuộc profile role khác `student`.

## Related Code Files

- Create: `supabase/migrations/20261226090000_student_accounts.sql`, `supabase/functions/manage-users/{index.ts,student-actions.ts,account-helpers.ts}`, `src/features/teacher/manage-users-api.ts`, `src/features/teacher/components/student-account-dialog.tsx`, `scripts/verify-manage-users.ts`, `supabase/tests/student-accounts.sql`
- Modify: `_shared/practice-identity.ts`; 12 function học viên (`practice-hub`, `practice-start`, `practice-submit`, `practice-exam`, `practice-study`, `practice-history`, `dictation-start`, `dictation-submit`, `dictation-segments`, `dictation-history`, `student-home`, `vocab`) — chỉ đổi lời gọi `resolveIdentity`; `supabase/config.toml` (`[functions.manage-users]`, `[auth.external.google]`, `minimum_password_length = 8`); `src/features/teacher/use-students.ts`, `components/student-row.tsx`, `student-bulk-import.tsx`, `parse-student-lines.ts`; `scripts/verify-practice-functions.ts`; `docs/deployment.md`; `CLAUDE.md` §4
- Delete: không

## Implementation Steps

1. **Thử trước (chủ dự án, trên prod, SAU khi phase 1 đã deploy):** tạo OAuth client Google (Web; redirect `https://<project-ref>.supabase.co/auth/v1/callback`; consent screen External, trạng thái "In production", chỉ scope `openid email profile`). Bật provider ở dashboard. Mở `…/auth/v1/authorize?provider=google` với (a) email đã tạo sẵn bằng `createUser` → phải vào đúng user đó; (b) email lạ → `signup_disabled`, không sinh hàng `auth.users`. Thử thêm (c) mở link từ Zalo trên điện thoại để biết Google có chặn không. Kết quả (a)/(b) khác thì DỪNG và báo lại.
2. Migration: thêm `students.user_id`; backfill hàng `students` cho mọi profile admin/teacher; `revoke insert, update, delete on students from authenticated`; sửa `practice_identify` theo Architecture.
3. `config.toml`: `[auth.external.google] enabled = true`, `client_id = "env(GOOGLE_OAUTH_CLIENT_ID)"`, `secret = "env(GOOGLE_OAUTH_CLIENT_SECRET)"`; `[auth.email] enable_confirmations = true`; `minimum_password_length = 8`. Local đặt giá trị giả trong `.env` đã gitignore (kiểm `supabase start` vẫn lên); giá trị thật chỉ ở máy cá nhân lúc `config push`.
4. Viết `manage-users` (tách file theo nhóm action, mỗi file < 200 dòng). Email trùng → 409 `email_taken`. Mật khẩu < 8 ký tự → 400. Giao diện sinh mật khẩu ngẫu nhiên 10 ký tự, hiện MỘT lần để GV chép cho học viên.
5. Sửa `resolveIdentity` hai chế độ; đổi lời gọi ở 12 function. Giữ nguyên `rejectIdentity()`.
6. Trang `/teacher/students`: mọi thao tác ghi gọi `manage-users`; thêm cột email + nút "Cấp tài khoản" / "Đặt lại mật khẩu". Dán danh sách nhận thêm dạng `Họ tên, email`.
7. `verify-manage-users.ts`: tạo tài khoản, email trùng, hoàn tác khi lỗi, student/teacher gọi → 403; học viên tự gọi `auth.updateUser({ email })` → `auth.users.email` không đổi. `verify-practice-functions.ts`: thêm ca đăng nhập bằng mật khẩu rồi gọi `practice-hub` với Bearer.
8. `docs/deployment.md`: runbook phase 2 (biến Google, thứ tự deploy). `npm run build`, `verify:all`, `reviewer`.
9. Sau deploy: admin điền email cho học viên hiện có.

## Todo List

- [ ] Thử Google trên prod (local ĐÃ chạy với Auth v2.193 + nhà cung cấp OAuth giả: user tạo sẵn → đúng user, mật khẩu còn dùng được; email lạ → `signup_disabled`, không sinh hàng)
- [x] Phát sinh: đổi email phải gỡ identity Google cũ (trigger `revoke_logins_on_email_change` trên `auth.users`), nếu không chủ email cũ vẫn vào được
- [x] Migration `student_accounts`
- [x] `manage-users` (action học viên)
- [x] `resolveIdentity` hai chế độ + 12 function
- [x] Trang học sinh: email, cấp tài khoản, đặt lại mật khẩu
- [x] Script verify + runbook
- [ ] Deploy (chủ dự án): `db push` → 13 function → `config push` → Vercel
- [ ] Chủ dự án điền email cho học viên hiện có

## Success Criteria

- Học viên có tài khoản gọi được cả 12 function bằng Bearer, ra đúng `studentId` cũ (lịch sử, sổ từ còn nguyên).
- Học viên chưa có tài khoản vẫn gõ tên vào được như trước.
- INSERT/UPDATE/DELETE `students` qua PostgREST bằng tài khoản admin → bị từ chối (chỉ còn function).
- Gõ tên trùng tên hàng `students` của admin → `NAME_NOT_IN_ROSTER`.

## Risk Assessment

- Gắn sai email → lịch sử em A vào tay em B. Email nhập theo từng hàng, hộp thoại hiện lại họ tên + email trước khi lưu, không tự ghép theo tên.
- Tài khoản mồ côi khi tạo dở → hoàn tác bằng `deleteUser`; verify có ca ép lỗi.
- Sau `db push`, bản frontend cũ ghi thẳng bảng `students` sẽ lỗi cho tới khi Vercel lên bản mới (chỉ trang Học sinh của admin, vài phút) → deploy liền một mạch.
- `config push` đẩy cả `[storage]` (đã ghi trong `docs/deployment.md`) → xem diff trước khi xác nhận.
- Gửi kèm Bearer là anon key (mặc định của supabase-js) → `getUser` không ra user → rơi về `identityToken`; có ca test riêng.

## Security Considerations

- `manage-users` không nhận tham số role ở phase này: luôn tạo `student`.
- Không log email kèm mật khẩu; không trả mật khẩu trong response.
- `studentId` không bao giờ đọc từ body ở 12 function học viên (giữ NEVER #7).

## Next Steps

- Phase 3 đổi giao diện đăng nhập sang tài khoản.
