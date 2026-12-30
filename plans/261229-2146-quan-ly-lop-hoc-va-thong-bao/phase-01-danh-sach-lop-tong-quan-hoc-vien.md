# Đợt 1 — Danh sách lớp, Tổng quan, Học viên

**Priority:** P2 · **Status:** completed · Liên quan: [plan.md](plan.md),
[đợt 2](phase-02-tien-do-bai-giao.md)

## Yêu cầu

- Danh sách lớp: 4 ô số (lớp, học viên, hoạt động 7 ngày, bài nộp 7 ngày), tìm kiếm, lọc Đang dạy/Đã kết thúc, chuyển
  Thẻ (mặc định)/Bảng.
- Vào lớp mở tab Tổng quan: 4 ô số, Cần xử lý, bài giao cần theo dõi, năng lực theo Part, gợi ý giảng dạy.
- Tab Học viên: nút thêm ở trên, tìm kiếm, lọc theo tài khoản, chọn nhiều để chuyển lớp, xóa khỏi lớp, xuất Excel.
- Nút bánh răng: đổi tên, kết thúc, mở lại, xóa lớp.

## Thiết kế

### Dữ liệu — migration `20270110090000_class_overview.sql`

| Hàm / cột | Việc |
|---|---|
| `classes.ended_at timestamptz` | NULL = đang dạy. Client không được cấp quyền ghi cột này |
| `class_set_ended(class, ended)` | Cổng `can_manage_class`, lớp phải có thật |
| `class_progress(class)` | Thêm `overdue_assignments`: số bài giao đã hết hạn, không ẩn, em chưa xong |
| `class_list_stats()` | Thêm `ended_at`, `inactive_students`, `due_soon`, `overdue_students`. "Hoạt động" đổi sang định nghĩa của `class_progress` |
| `class_overview(class) jsonb` | Ô số, 3 số Cần xử lý, tối đa 5 bài giao cần theo dõi kèm số em đã xong |
| `assignment_create(...)` | Lớp đã kết thúc → lỗi `class_ended` |

- Tách phần "lần học gần nhất" thành một hàm nội bộ, `class_progress` và `class_list_stats` cùng gọi. Hàm nội bộ thu
  quyền của `public`, `anon`, `authenticated`.
- Năng lực theo Part và gợi ý lấy từ `practice_stats_overview` và `practice_wrong_rate` sẵn có, không viết RPC mới.
  Gợi ý: hai Part thấp nhất và câu sai nhiều nhất (từ 10 lượt trả lời); thiếu dữ liệu thì ẩn khối.

### Edge Function — `manage-users`, action `remove-from-class`

Đặt cạnh `move-students`, dùng lại cách đọc id, kiểm quyền xem và luật tất cả-hoặc-không. Nhận `classId` hiện tại và danh
sách học viên; em không còn ở lớp đó → 409. Chỉ đặt `class_id` về NULL. Giữ tài khoản và lịch sử.

### Giao diện

- `?tab=`: không có = Tổng quan, `students` = Học viên. Tab Học viên vẫn chỉ ẩn, không gỡ, vì đang giữ mật khẩu hiện một lần.
- Cần xử lý: chưa hoạt động → `?tab=progress&filter=inactive`; chưa xong bài hết hạn → `?tab=progress&filter=overdue`;
  chưa có tài khoản → `?tab=students&account=none`. Số bằng 0 thì không phải link.
- "Chưa hoạt động 7 ngày" gồm cả em chưa học lần nào.
- Hộp thoại xóa khỏi lớp nói rõ: tài khoản và lịch sử còn nguyên, giáo viên không còn thấy em đó, chỉ admin xếp lớp lại được.
- Lớp đã kết thúc: nhãn ở tiêu đề, ẩn nút Giao bài; học viên vẫn học và nộp bài đang có bình thường.
- Breadcrumb chi tiết học viên có tên lớp, bấm về đúng lớp.

## File

**Tạo:** migration trên; `supabase/functions/manage-users/remove-from-class-action.ts`; `supabase/tests/class-overview.sql`;
trong `src/features/teacher/classes/`: `class-card.tsx`, `class-overview-panel.tsx`, `class-todo-list.tsx`,
`class-teaching-hints.tsx` (kèm hàm thuần), `class-settings-menu.tsx`, `remove-from-class-dialog.tsx`, `export-students.ts`.

**Sửa:** `src/routes/teacher/{classes,class-detail}.tsx`, `src/routes/class-breadcrumbs.ts`, `src/features/teacher/use-classes.ts`,
`class-progress-table.tsx`, `use-assignments.ts` (câu lỗi mới), `manage-users/index.ts`, `scripts/verify-role-matrix.ts`,
`supabase/tests/{classes,class-practice-stats,schema-invariants}.sql`, `CLAUDE.md` §4, `docs/deployment.md`.

## Khác với thiết kế

- Thêm nút "Giao bài" ở đầu trang lớp, hiện trên mọi tab (yêu cầu của người dùng). Lớp đã kết thúc thì ẩn.
- `class_unfinished` là hàm nội bộ dạng tập hợp, thay cho việc đếm quá hạn từng cặp (bài x học viên). Lý do: đo thấy
  các RPC lớp chậm tới 10 s khi có nhiều sổ từ, vượt `statement_timeout`.
- Lớp đã kết thúc vẫn đếm bài quá hạn và vẫn nhận học viên, nhãn "(đã kết thúc)". Quyết định của người dùng.

## Todo

- [x] Migration và test SQL: quyền chéo giáo viên, số Cần xử lý khớp `class_progress`, lớp đã kết thúc (`test:class-overview` 36/36, `test:schema`)
- [x] Action `remove-from-class` và test (lớp khác, tài khoản giáo viên, gửi lại, 409 `partial_remove`)
- [x] Danh sách lớp (tester: GV, admin, 390 px)
- [x] Tab Tổng quan và link lọc sẵn
- [x] Tab Học viên, xuất Excel, bánh răng, breadcrumb (chạy thật trên trình duyệt bằng tài khoản giáo viên; `verify:breadcrumbs` đạt)
- [x] Kiểm trên trình duyệt với lớp thử, cả `/admin/classes`
- [x] Review, `verify:all`, tài liệu (review SEALED 9/10; 91/91 sau khi sửa lỗi review, rồi chỉ thêm một dòng L5: typecheck, lint, build, student-bundle và trình duyệt chạy lại)

## Rủi ro

| Rủi ro | Xử lý |
|---|---|
| Đổi định nghĩa "hoạt động" làm số 7 ngày ở danh sách lớp khác bản cũ | Cố ý; test SQL ghi lại định nghĩa mới; so với số ở Tổng quan admin rồi báo nếu lệch |
| Link cũ không có `tab` giờ mở Tổng quan | Chấp nhận; link có `tab` giữ nguyên nghĩa |
| Xóa nhầm khỏi lớp, giáo viên không tự khôi phục được | Hộp thoại nêu tên các em và hậu quả |
