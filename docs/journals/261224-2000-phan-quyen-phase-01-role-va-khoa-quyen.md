# Phân quyền phase 1: role và khoá quyền xong, chưa deploy

**Date**: 2026-12-24 20:00
**Severity**: High (bảo mật)
**Component**: Supabase Auth, RLS, 5 Edge Function quản lý, guard `/teacher`
**Status**: Commit `a353514` trên nhánh `feat/phan-quyen-admin-teacher-student`; chưa push, chưa deploy

## What Happened

Trước đây tài khoản Auth nào cũng được coi là giáo viên. Giờ role nằm ở bảng `profiles`, chỉ service_role ghi, đọc từ DB mỗi
request: SQL qua `is_admin()`, Edge Function qua `requireRole()`. Tài khoản có sẵn thành admin nên người dùng không thấy gì đổi.

## Technical Details

- 73/73 script của `verify:all` + `verify:offline` xanh trên code cuối; review 8/10, 0 lỗi nghiêm trọng.
- Guard kiểm trên Chrome với teacher, admin bị vô hiệu, tài khoản không profile và admin; quay lại tab không unmount trang đang mở.

## Lessons Learned

- "SELECT ra 0 hàng" không chứng minh gì nếu người gọi vốn không sở hữu hàng nào. Phải tạo hàng mồi mang tên họ, rồi thử gỡ
  policy để thấy test đỏ. Bản đầu của `verify:role-matrix` mắc đúng lỗi này, reviewer bắt được.
- Lập luận "người không sở hữu gì thì nhận rỗng" trong plan sót trường hợp chủ sở hữu bị vô hiệu hoặc hạ quyền.

## Next Steps

- Deploy theo `docs/deployment.md`, mục "Role và khoá quyền"; rà `auth.users` trước `db push`.
- Phase 2 bắt đầu bằng việc thử Google trên prod.
- 8 RPC dashboard/lịch sử chưa kiểm role: làm ở phase 5.
