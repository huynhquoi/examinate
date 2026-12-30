# Đợt 3 — Thông báo trong app

**Priority:** P2 · **Status:** code, test, review xong (SEALED 9/10); chưa merge, deploy · Liên quan: [plan.md](plan.md),
[đợt 2](phase-02-tien-do-bai-giao.md)

## Yêu cầu

- Chuông kèm số chưa đọc ở đầu trang cho mọi role, danh sách, "Đánh dấu đã đọc tất cả".
- Bấm là tới thẳng đúng bài, đúng Part hoặc đúng sổ từ.

| Người nhận | Loại | Khi nào | Bấm vào |
|---|---|---|---|
| Học viên | `assigned` | Vừa được giao bài | Bài đó |
| Học viên | `due_changed` | Hạn đổi, em chưa xong | Bài đó |
| Học viên | `due_soon` | Còn 24 giờ, em chưa xong | Bài đó |
| Giáo viên của lớp | `submitted` | Có em làm xong; gộp một dòng mỗi bài giao | Trang kết quả bài giao |
| Giáo viên của lớp | `closed` | Bài giao hết hạn, kèm số em đã xong | Trang kết quả bài giao |

## Thiết kế

### Dữ liệu — migration `20270112090000_notifications.sql`

- `notifications`: `id`, `user_id` → `auth.users` (cascade), `kind`, `assignment_id` (cascade), `due_mark`, `done_count`,
  `total_count`, `read_at`, `created_at`. Unique `(user_id, assignment_id, kind, due_mark)`. RLS deny-all.
- `assignments.due_set_at`: lúc đặt hạn hiện tại. Chỉ nhắc `due_soon` khi hạn được đặt trước đó hơn 24 giờ.

| Hàm | Việc |
|---|---|
| `notification_list(limit, before)` | Thông báo của `auth.uid()`: loại, tên đề/sổ, tên lớp, hạn, dữ liệu để dựng link |
| `notification_unread_count()` | Số chưa đọc, chuông gọi định kỳ |
| `notification_mark_read(ids)` | NULL = tất cả; chỉ đụng dòng của mình |
| `notification_scan()` | Cho cron: `due_soon`, `submitted`, `closed`, xóa dòng quá 60 ngày. Không role client nào gọi được |

- `assignment_create` và `assignment_set_due` ghi `assigned`/`due_changed` trong cùng transaction.
- `pg_cron` gọi `notification_scan()` mỗi 5 phút, đặt theo tên job. Mọi insert có `on conflict` nên quét chồng không trùng.
- `submitted`: chỉ khi có em xong trong 24 giờ qua và số em xong TĂNG so với `done_count`, hoặc có
  em xong sau lần báo trước (em khác đã rời lớp nên số không tăng); khi đó cập nhật số, trả về chưa
  đọc. `closed`: chỉ bài hết hạn trong 24 giờ qua. Nhờ vậy lần chạy đầu trên prod không đổ dồn bài cũ.
- Tên đề, tên lớp và hạn đọc lúc xem, không sao chép. Danh sách và số đếm dùng chung một điều kiện: em còn ở lớp đó, người
  nhận còn là giáo viên của lớp, đề/sổ không ẩn. Xóa bài giao thì thông báo mất theo.
- Bỏ qua em chưa có tài khoản, tài khoản bị khóa và tài khoản giáo viên/admin trong lớp.

### Giao diện

- Tách `assignmentPath` khỏi `home-assignments.tsx` ra module dùng chung. Full test dẫn tới trang đề, không bao giờ tới
  `/do`, vì mở trang đó là bắt đầu tính 120 phút.
- Giáo viên tới `/classes/:id/assignments/:aid`, admin tới `/admin/classes/...`.
- Bấm: đánh dấu đã đọc rồi điều hướng; đánh dấu lỗi vẫn điều hướng. Đang Thi thử thì hỏi xác nhận rời trang như mọi link.
- Làm mới khi mở app, khi quay lại tab và mỗi 2 phút; tab ẩn thì ngừng. Lỗi mạng giữ số cũ, không báo lỗi, không đăng xuất.
- Đổi tài khoản thì xóa sạch danh sách đang giữ. Không popup, không âm thanh. Dùng được bằng bàn phím.

## File

**Tạo:** migration trên; `supabase/tests/notifications.sql`; `src/lib/assignment-path.ts`; trong `src/features/notifications/`:
`use-notifications.ts`, `notification-bell.tsx`, `notification-list.tsx`, `notification-link.ts`, `notification-text.ts`;
`scripts/verify-notification-links.ts`.

**Sửa:** `src/components/app-shell/{app-shell-header,app-shell-layout}.tsx`, `home-assignments.tsx`,
`src/routes/practice-shell.tsx`, `src/routes/staff/admin-shell.tsx`, `src/routes/teacher/assignment-detail.tsx`,
`verify-role-matrix.ts`, `verify-rls.ts`, `verify-client-key-lockdown.ts`, `schema-invariants.sql`, `package.json`,
`CLAUDE.md` §4 và §7, `docs/deployment.md`.

## Todo

- [x] Migration và test SQL: từng loại, quét hai lần, đổi hạn, chuyển lớp, đổi giáo viên, ẩn đề, xóa bài giao (SQL test 61/61)
- [x] Test không ai đọc hay đánh dấu được thông báo của người khác, không gọi được `notification_scan` (SQL test 61/61)
- [x] Module link và test: full, theo Part, sổ từ, giáo viên, admin (`verify:notification-links`)
- [x] Chuông và danh sách (browser 30/30, ba role)
- [x] Kiểm `verify:student-bundle`; thử trên trình duyệt ba role, cả lúc đang Thi thử
- [x] Review (SEALED 9/10, mọi finding đã sửa), `verify:all` (một lần timeout kết nối ở `verify:vocab-books-fn`, chạy riêng đạt 3/3), tài liệu (kèm cách xem và gỡ job cron)

## Rủi ro

| Rủi ro | Xử lý |
|---|---|
| Job cron lỗi âm thầm | Runbook có câu lệnh xem `cron.job_run_details`; lỗi job không ảnh hưởng giao bài |
| Quét tính lại toàn bộ bài giao mỗi 5 phút | Chỉ xét bài còn hạn hoặc vừa hết hạn, và bài có hoạt động trong 24 giờ; đo thời gian chạy |
| Em nộp trễ sau khi bài đã hết hạn | `submitted` vẫn báo; số ở trang kết quả tính lại lúc mở |
| Em vào lớp sau lúc giao | Không có `assigned`, vẫn thấy bài ở trang chủ và vẫn được nhắc `due_soon` |
