---
phase: 3
title: "Đăng nhập Google và mật khẩu"
status: in-progress
effort: "12h"
---

# Phase 3: Đăng nhập Google và mật khẩu

## Context Links

- [plan.md](./plan.md) · [phase 2](./phase-02-tai-khoan-hoc-vien-phia-server.md)
- Gate hiện tại: `src/features/practice/require-identity.tsx`, `use-identity-gate.ts`, `practice-identity-store.ts`
- 44 file trong `src/` nhắc `identityToken` (`grep -rl identityToken src`)
- GV: `src/routes/teacher/login.tsx`, `src/features/teacher/use-teacher-session.ts`

## Overview

- Priority: P1. Status: code xong, chờ deploy.
- Chỉ sửa frontend và script verify. Thay form gõ tên bằng form đăng nhập (nút Google + email/mật khẩu), dùng chung cho học viên, GV, admin. Mọi lời gọi function học viên gửi Bearer thay cho `identityToken`.

## Key Insights

- Access token sống 1 giờ, full test 120 phút → không được giữ token trong state. Lấy token ngay trước mỗi request bằng `supabase.auth.getSession()` (tự làm mới khi hết hạn).
- `supabase-js` hiện chỉ nằm trong chunk `/teacher`; sau phase này vào bundle học viên. `verify:student-bundle` chỉ cấm TanStack Query, `ts-fsrs`, `exceljs`, `perfect-freehand` nên không đỏ; ghi lại mức tăng dung lượng.
- Function vẫn nhận `identityToken` (phase 2) nên tab cũ đang mở không gãy lúc deploy.
- Google chặn đăng nhập trong trình duyệt nhúng (Zalo, Messenger, Facebook): lỗi `disallowed_useragent`. Học viên mở link từ Zalo sẽ gặp đúng lỗi này.
- Local không có OAuth client thật → nút Google phải ẩn được bằng cờ build.
- Khu quản lý giữ cache TanStack Query; đổi người đăng nhập trên cùng tab mà không xoá cache là lộ dữ liệu người trước.
- Trạng thái phiên của học viên là React state thuần, không dùng TanStack Query (CLAUDE.md §7).

## Requirements

- Functional: đăng nhập Google; đăng nhập email + mật khẩu; đăng xuất; email chưa được cấp tài khoản thấy thông báo rõ; GV/admin thấy lối vào khu quản lý.
- Non-functional: không liệt kê/gợi ý tài khoản; một thông báo chung cho sai email lẫn sai mật khẩu.

## Architecture

```
src/features/auth/
  use-session.ts        { status: loading | signed-out | signed-in, userId, email, role }
  login-form.tsx        nút Google + email/mật khẩu
  require-session.tsx   thay RequireIdentity (hiện LoginForm khi signed-out)
  call-function.ts      callFunction(name, body, signal): gắn Authorization từ getSession(),
                        giữ withFunctionRegion; 401/403 invalid_identity → IdentityExpiredError
  oauth-return.ts       đọc error_code trên URL sau khi Google trả về
```

- Google: `signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })`. Auth trả về `error=access_denied` + `error_code=signup_disabled` (đọc cả query lẫn hash) → "Email này chưa được cấp tài khoản. Liên hệ giáo viên."
- Nút Google chỉ hiện khi `VITE_GOOGLE_LOGIN_ENABLED=1` (đặt trên Vercel). User-agent là trình duyệt nhúng (Zalo, FBAN/FBAV, Instagram, Line) → thay nút bằng dòng "Mở trang bằng Chrome hoặc Safari để đăng nhập Google"; form mật khẩu vẫn dùng được.
- Mật khẩu: `signInWithPassword`; lỗi → "Email hoặc mật khẩu không đúng."
- `role` đọc từ hàng `profiles` của chính mình (RLS phase 1).
- Sidebar học viên thêm mục "Quản lý" → `/teacher` khi role là `teacher`/`admin`.

## Related Code Files

- Create: 5 file ở Architecture; `scripts/lib/account-fixtures.ts` (tạo user + học viên, đăng nhập, trả access token)
- Modify: `src/App.tsx` (đổi gate); `src/routes/practice-shell.tsx` (NAV theo role); `src/features/practice/components/student-account-block.tsx` (đăng xuất thật); mọi module API học viên: `practice-api.ts`, `practice-exam-api.ts`, `practice-history-api.ts`, `practice-study-api.ts`, `dictation-api.ts`, `dictation-history-api.ts`, `dictation-segments-api.ts`, `dictation-exam-progress-api.ts`, `student-home-api.ts`, `vocab-api.ts` và các hook/component/route đang truyền `identityToken`; `src/routes/teacher/login.tsx` (dùng `LoginForm`); `use-teacher-session.ts` (dựng trên `use-session.ts`); 16 script trong `scripts/` nhắc `identityToken`; `scripts/verify-student-bundle.ts` (thêm kiểm tra nếu cần); `CLAUDE.md` §2 (ghi chú chuyển tiếp)
- Delete: `src/features/practice/use-identity-gate.ts`, `require-identity.tsx`, `components/identify-form.tsx`, `use-identity-expiry.ts` (nếu `call-function.ts` thay được hết)

## Implementation Steps

1. Viết `use-session.ts`, `call-function.ts`, `login-form.tsx`, `require-session.tsx`, `oauth-return.ts`.
2. Chuyển từng module API sang `callFunction` và bỏ tham số `identityToken`; sửa caller theo lỗi TypeScript (`npm run build` sau mỗi nhóm: practice → dictation → vocab → home).
3. Đổi gate trong `App.tsx`. `practice-identity-store.ts` chỉ còn `forgetIdentityToken()` gọi một lần lúc đăng nhập xong (dọn key cũ).
4. Xử lý phiên hết hạn: `IdentityExpiredError` → về form đăng nhập; không xoá đáp án khi lỗi chỉ là mạng.
5. `/teacher/login` dùng `LoginForm`; đăng nhập xong mọi role về `/`. Đăng xuất hoặc đổi `userId` → `queryClient.clear()`.
6. Chuyển 16 script verify sang `account-fixtures.ts` (đăng nhập mật khẩu, gọi function bằng Bearer). `verify-practice-join-throttle.ts` giữ tới phase 4.
7. Kiểm tay: đặt `jwt_expiry` local xuống 120 giây, làm một lượt full test > 5 phút rồi nộp; F5 giữa bài; mở lại tab sau khi token hết hạn.
8. Kiểm tay trên prod với một tài khoản thử: Google đúng email, Google email lạ, mật khẩu sai, đăng xuất.
9. `CLAUDE.md`: thêm ghi chú đầu §2 "đang chuyển tiếp: frontend dùng tài khoản, server còn nhận `identityToken` tới phase 4"; viết lại đầy đủ ở phase 4. `verify:all`, `verify:student-bundle`, `reviewer`.

## Todo List

- [x] `features/auth` (5 file)
- [x] Chuyển 10 module API + caller sang `callFunction`
- [x] Gate mới + đăng xuất + mục "Quản lý"
- [x] Thông báo cho email chưa cấp tài khoản
- [x] 16 script verify dùng Bearer
- [x] Kiểm tay token hết hạn giữa bài
- [x] Ghi chú chuyển tiếp trong CLAUDE.md §2
- [x] Phát sinh: supabase-js nhớ lỗi làm mới token 60 giây → thông báo nộp bài nói rõ đợi một phút (đã thử trên Chrome: token hết hạn + mất mạng, bài còn nguyên, nộp lại được)
- [ ] Deploy (chủ dự án): chỉ Vercel, kèm `VITE_GOOGLE_LOGIN_ENABLED=1`, SAU khi đã điền email cho học viên

## Success Criteria

- `grep -rn identityToken src` chỉ còn hàm dọn key cũ.
- Học viên cũ đăng nhập lần đầu thấy đủ lịch sử, sổ từ, chuỗi ngày.
- Nộp bài sau khi access token đã hết hạn giữa chừng vẫn thành công.
- Google với email lạ: không vào được, `auth.users` không thêm hàng.
- `verify:all` và `verify:student-bundle` xanh.

## Risk Assessment

- Học viên chưa có email bị chặn ngay khi deploy → chỉ deploy sau khi admin điền xong email ở phase 2; có sẵn câu SQL đếm học viên có lượt trong 30 ngày mà `user_id` còn NULL.
- Sửa 44 file dễ sót → dựa vào lỗi kiểu của TypeScript, không tìm-thay-thế bằng tay.
- Cả lớp đăng nhập cùng một Wi-Fi: giới hạn 150 lần/5 phút/IP cho đăng nhập + làm mới token, đủ cho lớp 40 em; ghi vào runbook để biết khi gặp 429.
- Mất mạng đúng lúc làm mới token khi nộp → giữ đáp án trên màn hình, cho bấm nộp lại.

## Security Considerations

- Không lưu access token ở chỗ nào ngoài kho phiên của supabase-js.
- Form đăng nhập không gợi ý email, không phân biệt "email không tồn tại" với "sai mật khẩu".
- `noindex` và `enable_signup = false` giữ nguyên.

## Next Steps

- Phase 4 gỡ đường gõ tên, nên chạy vài ngày sau khi phase 3 ổn định.
