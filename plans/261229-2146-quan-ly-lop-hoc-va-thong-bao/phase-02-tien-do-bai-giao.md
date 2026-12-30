# Đợt 2 — Tiến độ, Bài giao

**Priority:** P2 · **Status:** code xong, test và review xong (review SEALED); chưa merge, deploy · Liên quan: [plan.md](plan.md),
[đợt 1](phase-01-danh-sach-lop-tong-quan-hoc-vien.md), [đợt 3](phase-03-thong-bao.md)

## Yêu cầu

- Bảng Tiến độ: học gần nhất, số ngày học trong 7 ngày, điểm gần nhất và mức thay đổi, mục tiêu điểm, bài giao đã xong,
  trạng thái. Cột cũ bật lại bằng nút chọn cột.
- Bài giao dạng thẻ có thanh tiến độ; trang kết quả riêng: đúng hạn/trễ/chưa làm, điểm, lúc nộp.
- Gia hạn, giao lại, nhân bản sang lớp khác, xuất kết quả Excel.

## Thiết kế

### Dữ liệu — migration `20270111090000_class_progress_assignment_results.sql`

| Hàm / bảng | Việc |
|---|---|
| `student_goals` | `student_id` PK (cascade), `target_total` 10–990 chia hết cho 5, `set_by`, `updated_at`. RLS deny-all |
| `student_goal_set(student, target)` | Role admin/teacher và `can_view_student`; NULL = bỏ mục tiêu |
| `class_progress(class)` | Thêm `active_days_7`, `previous_total`, `target_total`, `assignments_done`, `assignments_total` |
| `assignment_detail(assignment)` | Phần đầu trang kết quả, qua `managed_assignment` |
| `assignment_progress(assignment)` | Thêm `attempt_id`, điểm, số câu đúng/tổng, lúc nộp |
| `assignment_create_many(classes[], ...)` | Gọi `assignment_create` cho từng lớp trong một transaction; lỗi một lớp là không giao lớp nào |

- Điểm ở trang kết quả lấy từ ĐÚNG lượt mà `assignment_outcome` tính là hoàn thành (lượt đầu đủ điều kiện sau lúc giao),
  không phải lượt cao nhất. Tách phép tìm lượt đó thành một hàm nội bộ, `assignment_outcome` cùng gọi.
- Chỉ full test có tổng điểm; bài theo Part hiện đúng/tổng; sổ từ hiện số từ đã học.
- Tỷ lệ bài giao = số đã xong / mọi bài giao không ẩn của lớp, kể cả bài còn hạn.
- Thay đổi điểm = full test gần nhất trừ full test ngay trước đó; mới có một lượt thì để "—".
- Số ngày học tính theo giờ Việt Nam, cùng nguồn hoạt động với đợt 1.

### Giao diện

- Trạng thái: Hoạt động (trong 7 ngày), Ít hoạt động, Chưa học. Bộ lọc của đợt 1 giữ nguyên URL.
- Cột đã chọn nhớ trên máy (localStorage).
- Mục tiêu sửa ngay ở bảng và ở đầu trang chi tiết học viên. Học viên không thấy: không function học viên nào đọc bảng này.
- Route mới `:classId/assignments/:assignmentId` cho cả `/classes` và `/admin/classes`. Tên em dẫn tới chi tiết học viên.
- Giao lại và nhân bản mở form giao bài đã điền sẵn, chọn được nhiều lớp đang dạy, bắt nhập hạn mới.
- Excel kết quả: họ tên, mã, trạng thái, lúc nộp, điểm.

## File

**Tạo:** migration trên; `supabase/tests/class-progress-assignment-results.sql`; `src/routes/teacher/assignment-detail.tsx`;
trong `src/features/teacher/assignments/`: `assignment-card.tsx`, `assignment-results-table.tsx`, `export-results.ts`;
trong `src/features/teacher/classes/`: `progress-columns.ts`, `student-goal-editor.tsx`.

**Sửa:** `class-progress-table.tsx`, panel và form giao bài, `use-assignments.ts`, `use-classes.ts`, `staff-app.tsx`,
`class-breadcrumbs.ts`, đầu trang chi tiết học viên, `student_profile_header` (thêm mục tiêu), `verify-role-matrix.ts`,
`schema-invariants.sql`, `CLAUDE.md` §4, `docs/deployment.md`.

## Khác với thiết kế

- Hàm `students_last_activity` của đợt 1 nay đọc thêm `study_checks` (sửa sau review). Em chỉ làm Luyện tập rồi
  "Làm lại từ đầu" vẫn tính là có học; số của đợt 1 đổi theo.
- `students_active_days`: số ngày lịch VN khác nhau có việc trong 7×24 giờ gần nhất, tối đa 7. Cùng cửa sổ với "Hoạt động".
- Bộ chọn đề khi giao lại tự cuộn tới mục đã chọn (thêm so với thiết kế, sửa sau review).
- Tách file: `progress-cells.tsx` và `progress-cell-parts.tsx` thay cho một file, để hết cảnh báo eslint.
- Sửa sau review: kẹp số từ khi giao lại sổ (hiện số tối đa); xoá bài giao ở trang kết quả thì không giữ cache cũ.

## Todo

- [x] Migration và test SQL: điểm khớp đúng lượt hoàn thành, giao nhiều lớp hỏng một là hỏng cả, quyền chéo (`test:class-results` 75/75)
- [x] Test học viên không đọc và không ghi được `student_goals` (`test:schema`, `test:class-results`)
- [x] Bảng Tiến độ, chọn cột, mục tiêu (đọc code, review, kiểm trên trình duyệt)
- [x] Thẻ bài giao và trang kết quả (đọc code, `verify:breadcrumbs`; route cho cả `/classes` và `/admin/classes`)
- [x] Giao lại, nhân bản, xuất Excel (giao lại và "Giao cho lớp khác" trong `assignment-actions.tsx`; Excel trong `export-results.ts`, review đã đọc lại file tải về)
- [x] Kiểm trên trình duyệt (`/classes`, `/admin/classes`, cả màn 390 px), review SEALED, mọi mục của `verify:all` ở local, tài liệu. `verify:vocab-books-fn` thỉnh thoảng timeout kết nối; script và function đó không đổi ở đợt này
- [ ] `verify:all:remote`: chạy khi deploy

## Rủi ro

| Rủi ro | Xử lý |
|---|---|
| Em vào lớp sau vẫn bị tính các bài giao cũ | Luật sẵn có: người phải làm là em đang ở lớp. Ghi chú ở tiêu đề cột |
| Tính bài giao cho cả lớp chậm (số em × số bài giao) | Đã đo (rollback, 50 em, 30 bài, 5000 lượt nộp): chậm nhất 84 ms, dưới 300 ms, chưa cần gộp theo tập |
| Xóa thẻ từ làm bài sổ từ đã xong thành chưa xong | Giới hạn đã biết, không sửa ở đợt này |
