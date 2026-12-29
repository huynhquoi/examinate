---
phase: 4
title: "Gỡ đăng nhập bằng tên"
status: code-done
effort: "4h"
---

# Phase 4: Gỡ đăng nhập bằng tên

## Context Links

- [plan.md](./plan.md) · [phase 3](./phase-03-dang-nhap-google-va-mat-khau.md)
- Đường cũ: `supabase/functions/practice-join/`, `practice_identify`, `practice_identity_tokens`, `practice_join_failures` (`20260805180000_practice_mode.sql`, `20261208090000_practice_join_throttle.sql`)
- `CLAUDE.md` §1, §2, §4, §9, §12

## Overview

- Priority: P1. Status: pending.
- Xoá hẳn cách định danh bằng họ tên và mọi thứ chỉ phục vụ nó. Chạy vài ngày sau khi phase 3 ổn định; không cần chờ phase 5, 6.

## Key Insights

- Sau phase 3 frontend không còn gọi `practice-join`, nhưng function và token cũ vẫn sống: ai giữ một `identityToken`, hoặc biết một cái tên, vẫn vào được 12 function học viên. Chưa xong phase này thì tên vẫn là credential.
- Gỡ sớm còn tránh một lỗi: khi GV mới thêm học viên trùng tên (phase 5+), `practice_identify` sẽ báo `NAME_AMBIGUOUS` cho em cũ.
- Không quay lại được bằng cách deploy lại frontend (bảng token bị drop) → cần điều kiện tiên quyết rõ ràng.

## Requirements

- Functional: chỉ còn một đường định danh (JWT); không còn bảng/function/script của đường cũ.
- Non-functional: CLAUDE.md khớp code; `verify:all` và `verify:all:remote` xanh.

## Architecture

- `resolveIdentity(admin, req)`: chỉ JWT. 12 function bỏ đọc `body.identityToken`.
- Drop: function `practice-join`; hàm SQL `practice_identify`; `normalize_student_name` nếu không còn ai gọi; bảng `practice_identity_tokens`, `practice_join_failures`.
- Giữ `students.created_by` làm dấu vết "ai tạo".

## Related Code Files

- Create: `supabase/migrations/20261227090000_remove_name_identity.sql`
- Modify: `supabase/functions/_shared/practice-identity.ts`, `_shared/practice-errors.ts` (bỏ mã `NAME_*`, `JOIN_THROTTLED`), 12 function học viên, `supabase/config.toml` (bỏ `[functions.practice-join]`); `src/features/practice/practice-api.ts` (bỏ `practiceJoin`); `supabase/tests/schema-invariants.sql`, `practice-mode.sql`; `scripts/verify-rls.ts`, `verify-action-contract.ts`; `package.json` (`verify:all`, `verify:offline`); `CLAUDE.md`; `docs/deployment.md`
- Delete: `supabase/functions/practice-join/`, `src/features/practice/practice-identity-store.ts`, `scripts/verify-practice-join-throttle.ts`, `scripts/lib/join-throttle-fixtures.ts`

## Implementation Steps

1. **Điều kiện tiên quyết (chủ dự án, trên prod):** đếm học viên có lượt làm bài trong 30 ngày mà `user_id` NULL. Khác 0 thì dừng, cấp tài khoản cho các em đó trước.
2. Migration drop theo Architecture; rà tham chiếu còn sót: `grep -rn "practice_identity_tokens\|practice_identify\|practice_join_failures" supabase src scripts`.
3. `resolveIdentity` một chế độ; bỏ `identityToken` khỏi kiểu body của 12 function.
4. Xoá file ở mục Delete; gỡ khỏi `package.json` và `config.toml`.
5. Viết lại `CLAUDE.md`:
   - §1: mọi người dùng có tài khoản; Auth không còn "chỉ cho GV".
   - §2: thay NEVER #5, #6, #7 bằng: không bật đăng ký tự do; role chỉ ở `profiles`; `studentId` chỉ suy từ JWT; mọi function quản lý gọi `requireRole`; client không được ghi `profiles`/`students`. Ghi rõ chặn dò mật khẩu chỉ còn giới hạn của Supabase Auth (150 lần/5 phút/IP) + mật khẩu sinh ngẫu nhiên; throttle cũ đã xoá.
   - §4: thêm `profiles`, `students.user_id`; bỏ hai bảng cũ và đoạn "đường vào của học sinh".
   - §9: thêm Google provider, `enable_confirmations = true`, giữ `enable_signup = false`.
   - §12: lớp phòng thủ là tài khoản được cấp + `noindex` + `is_disabled`.
6. `docs/deployment.md`: runbook theo đúng thứ tự: 12 function → `db push` → `supabase functions delete practice-join`.
7. `npm run build`, `verify:all`, `verify:all:remote`, `reviewer`.

## Todo List

- [ ] Kiểm điều kiện tiên quyết trên prod
- [ ] Migration gỡ đường cũ
- [ ] `resolveIdentity` chỉ JWT + 12 function
- [ ] Xoá function, script, store cũ
- [ ] Viết lại CLAUDE.md §1, §2, §4, §9, §12
- [ ] Deploy (chủ dự án): 12 function → `db push` → xoá `practice-join`

## Success Criteria

- `grep -rn "identityToken\|practice-join\|practice_identify" src supabase/functions scripts` không còn kết quả.
- Gọi function học viên chỉ với `identityToken` cũ → 403; `practice-join` trên prod → 404.
- `verify:all`, `verify:all:remote`, `verify:student-bundle` xanh.
- CLAUDE.md không còn câu nào nói học viên không có tài khoản hay tên là credential.

## Risk Assessment

- Deploy sai thứ tự (drop bảng trước khi function mới lên) → 12 function lỗi 500 → function trước, `db push` sau.
- Tab cũ còn mở từ trước phase 3 sẽ bị 403 → hiện form đăng nhập; chấp nhận.
- Tài liệu sót quy tắc cũ khiến phiên sau "khôi phục" form gõ tên → rà CLAUDE.md bằng grep "roster", "identityToken", "gõ".

## Security Considerations

- Sau phase này không còn credential nào không có mật khẩu/Google.
- Không còn đường nào để dò danh sách tên.

## Next Steps

- Phase 5 thêm lớp học và mở khu quản lý cho giáo viên.
