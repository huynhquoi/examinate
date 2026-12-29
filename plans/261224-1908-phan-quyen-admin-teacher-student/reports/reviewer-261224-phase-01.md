# Review phase 01: role và khoá quyền (thay đổi chưa commit)

**Điểm: 8/10. Critical: 0. High: 1. Medium: 2. Low: 4.** Đề xuất: sửa H1 trước khi merge.

## Đã chạy
- `test:user-roles` 41/41, `test:schema` 36/36, `test:rls-teacher` 14/14, `verify:role-matrix` xanh; `tsc -b`, eslint (phạm vi đổi) sạch.
- DB local (chỉ SELECT): `anon`/`authenticated` ở `public` đúng như mong đợi; `storage` không có policy; 2 tài khoản đều admin; 11 function trong `public`/`graphql_public` gọi được.

## High

### H1. 8 RPC `security definer` không kiểm role: admin bị vô hiệu vẫn đọc được dữ liệu
`supabase/migrations/20261225090000_user_roles.sql` (thiếu); định nghĩa ở `20260805180000_practice_mode.sql`, `20260820230000_practice_dashboard_stats.sql`, `20260924090000_remove_exam_mode.sql`, `20260928090000_teacher_student_activity.sql`.

Các hàm `practice_dashboard_overview`, `practice_top_wrong_questions`, `practice_exam_summary`, `practice_exam_weak_questions`, `practice_weak_questions`, `practice_history_page`, `practice_student_exams`, `dictation_history_page` chỉ lọc `created_by = auth.uid()` và bỏ qua RLS.

Kịch bản: admin bị đặt `is_disabled = true` (hoặc hạ thành teacher), còn sở hữu đề và học sinh. Đăng nhập lại (tài khoản không bị ban), gọi PostgREST `/rpc/practice_dashboard_overview`: nhận danh sách đề, số lượt, số học viên, điểm TB. Với `student_id` đã biết từ trước: đọc toàn bộ lịch sử và điểm của học viên đó. Trái yêu cầu "bị vô hiệu = không quyền gì" và NEVER #11 mới.

Spec nói "không phải lỗ" vì "người không sở hữu gì nhận rỗng": lập luận bỏ sót người sở hữu bị vô hiệu/hạ quyền. Hôm nay chưa khai thác được (chỉ đổi role bằng SQL tay), nhưng phase sau sẽ có.

Sửa (ngay trong migration này, chưa lên prod): `create or replace` 8 hàm, thêm `and public.is_admin()` vào mệnh đề sở hữu (hoặc `if not public.is_admin() then raise ... '42501'` đầu hàm). Thêm test: admin bị vô hiệu CÓ sở hữu đề/học sinh gọi từng RPC phải rỗng hoặc 42501.

## Medium

### M1. Một số assert không chứng minh gì
`scripts/verify-role-matrix.ts:112-115`: `SELECT students → 0 hàng` và `SELECT exam_tags → 0 hàng` cũng xanh với policy cũ, vì người gọi bị từ chối không sở hữu học sinh nào và đề mồi không được gắn tag. Sửa: seed bằng service_role một học sinh `created_by = user.id` và một hàng `exam_tags` cho đề mồi.

### M2. Thiếu phủ UPDATE/DELETE/SELECT trên dữ liệu có thật
`supabase/tests/user-roles.sql` chỉ thử INSERT cho người bị từ chối; role matrix chỉ thử UPDATE `exams`. Nếu policy sau này tách theo lệnh và quên `is_admin()` ở `using`, teacher/disabled xoá được đề và học sinh của mình mà test vẫn xanh. Thêm: DELETE `exams`, UPDATE/DELETE `students`, DELETE `exam_tags` trên hàng mồi, kiểm lại bằng quyền cao.

## Low
- L1. `src/features/teacher/require-auth.tsx:27-32`: màn lỗi chỉ có "Thử lại". Nếu `profiles` lỗi kéo dài (vd frontend lên trước `db push`) thì không đăng xuất được. Thêm nút Đăng xuất.
- L2. `supabase/migrations/20261225090000_user_roles.sql:21-27`: assert gần như hiển nhiên (ngay trên đã insert mọi user thành admin); `auth.users` rỗng thì qua mà không có admin. Vô hại, đừng coi là lưới an toàn. Bước rà tài khoản thủ công trong runbook mới là chặn thật; nên kiểm thêm prod đã tắt đăng ký tự do trước khi push.
- L3. `import-exam/index.ts:14`, `edit-exam/index.ts:20`, `score-conversion/index.ts:16`: kiểm `action` chạy trước `requireRole` (có từ trước, chỉ lộ 400). Lệch câu "TRƯỚC mọi việc khác" của NEVER #11.
- L4. `_shared/require-role.ts:18`: `getUser` lỗi hạ tầng cũng trả 401 thay vì 500. Vẫn fail closed.

## Đã kiểm, không thấy lỗi
- 5 function: role đọc từ DB mỗi request, `getUser(jwt)` không đổi header của client service_role, gate sở hữu giữ nguyên; anon key trả 401; `user_metadata` giả không có tác dụng.
- `profiles`: chỉ SELECT cho `authenticated`, anon 0 quyền; hàm helper `security definer`, `search_path ''`, không đệ quy policy; `coalesce` đúng.
- Guard: token refresh giữ nguyên `userId` nên không tải lại, không unmount. Đổi tài khoản phải qua đăng xuất, việc unmount trang sửa đề khi đăng xuất có từ trước. Role của tài khoản A không áp cho B. Role bị thu hồi khi trang đang mở không cập nhật UI (chỉ là lớp hiển thị, server vẫn chặn).
- Thứ tự deploy `db push` → function → Vercel an toàn; Vercel chưa nối Git nên push không tự deploy frontend.

## Edge case từ scout
- Sau phase này, tài khoản tạo mới không có `profiles` = không quyền (runbook đã ghi cách cấp).
- Rollback 5 function mở lại lỗ cũ cho tài khoản không phải admin: chỉ an toàn khi chưa có tài khoản nào như vậy.

## Câu hỏi còn mở
- Policy `storage` trên prod (tạo tay ở dashboard, nếu có) không kiểm được từ local; bucket `exam-media` cũ còn giữ để rollback nên cần xem một lần.

## Kiểm lại

**Kết luận: SEALED, 8/10, critical 0.** `temper-results.json`: đủ 63 lệnh của `verify:all` (73 lệnh tổng), tất cả pass; `tsc -b`, eslint sạch. Ghi tại `../evidence/inspection-verdict.json`.

- M1, M2: đã sửa. Matrix có học sinh và `exam_tags` mồi, thử UPDATE/DELETE và kiểm lại bằng service_role. Người sửa báo đã gỡ tạm `is_admin()` ở policy `students` thì matrix đỏ 4 FAIL (tôi không tự chạy lại); DB local hiện đã có lại `is_admin()`.
- L1: đã thêm nút Đăng xuất ở màn lỗi. L3: đã sửa lời NEVER #11.
- L2, L4: giữ nguyên, không chặn.
- **H1: CHƯA sửa, hoãn sang phase 5** (người điều phối báo lại là quyết định của chủ dự án). Đã ghi ở phase-05 và ngoại lệ trong NEVER #11. Admin bị vô hiệu/hạ quyền vẫn đọc được 8 RPC cho tới lúc đó, nên đừng vô hiệu hay hạ quyền tài khoản đang sở hữu đề/học sinh mà coi là đã khoá hẳn; cần chặn thật thì ban/xoá ở Auth (ban không thu hồi access token đang còn hạn).
- Chưa ai kiểm guard `/teacher` bằng trình duyệt: nên đăng nhập thử một lần trước khi deploy.
