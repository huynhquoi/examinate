# Đợt C: từ vựng, lịch hoạt động, ghi chú

**Priority:** P2 · **Status:** Code và kiểm thử xong, chưa deploy · Liên quan: [plan.md](plan.md), cần xong [đợt B](phase-02-chi-tiet-hoc-vien.md)

## Yêu cầu

1. Tab Từ vựng: tổng, đến hạn, đang học, đã nhớ; lịch ôn 7 ngày tới.
2. Tab Tổng quan thêm lịch 12 tuần và chuỗi ngày.
3. Ghi chú về học viên: admin và giáo viên của lớp hiện tại cùng đọc; mỗi người chỉ sửa/xoá ghi chú của mình; học viên không thấy.
4. Lưu mức chấm Again/Hard/Good/Easy từ đợt này.

## Thiết kế

### Dữ liệu

| Hàm | Trả về |
|---|---|
| `student_vocab_overview(p_student_id)` | bốn số, số thẻ đến hạn theo ngày trong 7 ngày tới, số lượt chấm theo mức |
| `student_activity_calendar(p_student_id)` | 84 ngày gần nhất: số việc mỗi loại; chuỗi hiện tại và dài nhất |
| `student_notes_list(p_student_id)` | ghi chú, tên người viết, `is_mine`, lúc tạo/sửa |

- Cả ba gọi `can_view_student()` trước, như đợt B.
- **Từ vựng** bọc `vocab_stats()` để số giáo viên thấy bằng số học viên thấy. Lịch 7 ngày: hôm nay gồm cả thẻ quá hạn, mỗi thẻ đếm một lần theo `due_at` hiện tại. Không trả chữ hay nghĩa của thẻ.
- **Lịch** đếm như `admin_learning_activity`: Thi thử đã nộp, phiên Luyện tập có hoạt động, Nghe điền từ đã nộp, lượt ôn từ. Chuỗi ngày bọc `student_home_progress()`, không tính lại.
- **Mức chấm:** thêm `rating smallint null check (rating between 1 and 4)` vào `vocab_review_events`. `finishReview()` nhận thêm `rating`; hai nơi gọi (`review-action.ts`, `book-learn-action.ts`) đều đã có `rating.value`. Hàng cũ để NULL, không đoán. Tỷ lệ chỉ hiện khi có từ 20 lượt có mức; dưới đó: "Chưa đủ dữ liệu".

**Bảng `student_notes`:** `id`, `student_id` → `students` (cascade), `author_id` → `auth.users` (set null), `content text` (CHECK: sau `btrim` còn ít nhất 1 ký tự, độ dài thô tối đa 2000), `created_at`, `updated_at`.

| Việc | RLS cho `authenticated` |
|---|---|
| Đọc | `can_view_student(student_id)` |
| Thêm | như trên + `author_id = auth.uid()` |
| Sửa, xoá | như trên + `author_id = auth.uid()` |

- `can_view_student()` chỉ đúng với admin và giáo viên của lớp, nên học viên không đọc được cả ghi chú về mình. Tài khoản GV/admin có hàng `students` riêng: test ca giáo viên tự đọc hàng của mình.
- Chỉ cấp quyền cột: thêm `(student_id, content)`, sửa `(content)`. `author_id` mặc định `auth.uid()`, `updated_at` do trigger, nên không giả được người viết hay chuyển ghi chú sang em khác.
- Client ghi thẳng qua RLS, cùng lý do với `teacher_question_notes`: không chứa nội dung đề. Tên người viết phải lấy qua RPC vì giáo viên không đọc được `profiles`. Người viết đã bị xoá: "Tài khoản đã xoá".

### Giao diện

- Tab Từ vựng nằm giữa Nghe điền từ và Bài giao.
- Lịch 12 tuần: lưới 7 hàng × 12 cột, một màu 4 mức đậm nhạt + mức trống, có chú thích. Mỗi ô có nhãn đọc được ("12/12: 3 việc"); lưới là một điểm dừng Tab, đi bằng phím mũi tên. Đủ chỗ ở 375px.
- Dưới lịch ghi rõ "đếm số việc đã xong, không phải kết quả".
- Ghi chú ở tab Hồ sơ, chữ thuần (không Tiptap), mới nhất trước. Dòng nhắc: "Admin và giáo viên của lớp hiện tại đều đọc được." Xoá phải xác nhận. Lưu lỗi thì giữ nguyên chữ đang gõ.
- Ghi chú không chèn HTML, giữ xuống dòng bằng `whitespace-pre-wrap`.

## File

**Tạo**
- `supabase/migrations/20270109090000_student_vocab_calendar_notes.sql`
- `supabase/tests/student-vocab-calendar.sql`, `supabase/tests/student-notes.sql` + script `test:student-vocab`, `test:student-notes` (và `:remote`), nối vào `verify:all`
- `src/features/teacher/student-detail/`: `vocab-tab.tsx`, `activity-calendar.tsx`, `calendar-weeks.ts`, `student-notes.tsx`, `use-student-notes.ts`

**Sửa**
- `supabase/functions/vocab/{review-outcome.ts,review-action.ts,book-learn-action.ts}`
- `student-detail-tabs.ts`, `use-student-detail.ts`, `overview-tab.tsx`, `profile-tab.tsx`
- `scripts/{verify-vocab-review-fn,verify-vocab-book-study-fn,verify-role-matrix}.ts`, `supabase/tests/schema-invariants.sql`
- `CLAUDE.md` §4 (cột `rating`, bảng `student_notes`) và §8; `docs/deployment.md`

## Todo

- [x] Migration: cột `rating`, bảng + RLS ghi chú, ba hàm
- [x] Function `vocab` ghi mức chấm; test cả hai đường gọi và hàng cũ NULL
- [x] Test SQL: số từ vựng bằng `vocab_stats`, chuỗi bằng `student_home_progress`, ranh giới nửa đêm giờ VN
- [x] Test ghi chú: hai người cùng đọc, không sửa được của nhau, giả `author_id` bị chặn, chuyển lớp đổi người đọc, học viên không thấy, quá 2000 ký tự
- [x] Tab Từ vựng, lịch, ghi chú
- [x] Trình duyệt 375/768/1440, sáng/tối, đi lịch bằng bàn phím
- [x] `CLAUDE.md`, `docs/deployment.md` (thứ tự deploy); `tsc -b`, eslint, `verify:all`

## Kết quả

- Trình duyệt: 71/71 ca đạt.
- Bộ kiểm đầy đủ: lần chạy đầu `verify:edit-exam` trả HTTP 504 một lần; chạy lại đều đạt (6 lần). Chưa rõ nguyên nhân, theo dõi thêm.
- Review: 9/10, không có mức Critical, High hay Medium.
- Chấp nhận để lại: chỉ tác giả mới sửa/xoá được ghi chú (kể cả khi đã rời lớp hoặc xoá tài khoản); ô lịch khoảng 19px ở 375px; CHECK độ dài DB đếm chữ chưa cắt khoảng trắng, UI cắt trước khi gửi.
- Chưa đóng: chưa có test ranh giới ngưỡng 20 lượt có mức (`MIN_REVIEWS`).
- Chưa deploy. Thứ tự: `db push` (migration `20270109090000`) → function `vocab` → Vercel, theo `docs/deployment.md`.

## Rủi ro

| Rủi ro | Cách chặn |
|---|---|
| Function mới lên trước migration, mất nhật ký ôn từ | Ghi thứ tự ở đầu mục deploy; kiểm cột tồn tại trước khi deploy function |
| Ghi chú lộ cho học viên | RLS + test bằng tài khoản học viên thật ở local |
| Ghi chú chứa thông tin riêng của học viên | Không đưa vào log, RPC khác hay bất kỳ payload nào của học viên |
| Lịch bị hiểu là điểm | Dòng chú thích + chỉ hiện số việc |
