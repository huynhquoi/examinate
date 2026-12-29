# Đợt B: chi tiết học viên

**Priority:** P2 · **Status:** Code và kiểm thử xong, chưa deploy · Liên quan: [plan.md](plan.md), `src/routes/teacher/student-detail.tsx`

## Yêu cầu

1. Đầu trang: tên, mã, lớp, giáo viên, hoạt động cuối, nút Giao bài.
2. Sáu tab trong URL: Tổng quan, Luyện tập, Nghe điền từ, Từ vựng, Bài giao, Hồ sơ.
3. Tổng quan: điểm gần nhất, % đúng, số bài thi thử, tiến bộ so với bài trước; xu hướng điểm; độ chính xác theo Part.
4. Câu hay sai có nhãn, "Sai lặp lại" xếp đầu.

Tab Từ vựng chỉ có nội dung ở đợt C. **Đợt B chưa hiện tab này**, để không giao một tab trống; đợt C thêm vào đúng vị trí.

## Thiết kế

### Dữ liệu

Mỗi hàm là `security definer`, dòng đầu gọi `can_view_student(p_student_id)`; không có quyền thì lỗi `42501`, như `admin_overview()`.

| Hàm | Trả về |
|---|---|
| `student_profile_header(p_student_id)` | tên, mã, lớp, tên giáo viên, trạng thái tài khoản, `last_activity_at` |
| `student_overview(p_student_id)` | bốn số, các điểm xu hướng, đúng/tổng theo Part |
| `student_question_labels(p_student_id, p_exam_id, p_limit, p_offset)` | số câu, Part, đề, số lần trả lời, số lần sai, nhãn, tổng số hàng |
| `student_assignment_list(p_student_id)` | bài giao của lớp hiện tại, hạn, trạng thái, lúc xong |

- **Hoạt động cuối** = mới nhất trong: nộp Thi thử, kiểm một nhóm Luyện tập, nộp Nghe điền từ, ôn từ.
- **Điểm gần nhất, tiến bộ, xu hướng** chỉ lấy lượt cả đề đã nộp. Tiến bộ = lượt cuối trừ lượt liền trước; mới có một lượt thì hiện "—" kèm lý do. Xu hướng: 20 lượt cuối.
- **% đúng, theo Part** lấy mọi lượt Thi thử đã nộp (cả đề và theo Part), mẫu số gồm câu bỏ trống, khớp `practice_exam_part_stats`. Dưới 20 câu: "Chưa đủ dữ liệu". Ngưỡng màu dùng lại của Tổng quan (75/50).
- **Số bài thi thử** đếm mọi lượt đã nộp, chú thích bao nhiêu lượt cả đề.
- **Nhãn câu sai** chỉ từ `practice_answers` của lượt đã nộp, xếp theo `submitted_at` rồi `attempt_id`. Câu bỏ trống không có hàng trong `practice_answers` nên không tính là một lần làm, giống `practice_weak_questions`; vì vậy số lần sai ở đây không cộng khớp với % theo Part (mẫu số ở đó gồm câu bỏ trống), giao diện phải ghi "chỉ tính câu đã trả lời". Không dùng `student_wrong_questions` vì hàm đó trộn Luyện tập.

| Điều kiện (xét từ trên xuống) | Nhãn | Thứ tự |
|---|---|---|
| ≥ 2 lần, sai hết | Sai lặp lại | 1 |
| Từng đúng, lần cuối sai | Cần ôn tập | 2 |
| 1 lần, sai | Đã trả lời sai | 3 |
| Từng sai, lần cuối đúng | Đã cải thiện | 4 |

- **Bài giao** không bọc `student_assignments()`: hàm đó giấu đề đã ẩn và bài xong quá 7 ngày. Viết truy vấn riêng trên `assignment_outcome()` + `assignment_status()`; đề/sổ đang ẩn vẫn hiện, ghi "Đang ẩn". Chỉ bài của lớp hiện tại.

### Giao diện

- Tab ở `?tab=`, mẫu như `class-detail.tsx`; đổi tab xoá `page`, giữ bộ lọc khác. Tab lạ → Tổng quan. Chỉ tải dữ liệu của tab đang mở; tab lỗi hiện lỗi tại chỗ, đầu trang vẫn còn.
- **Hồ sơ**: thông tin + thao tác có sẵn (`student-actions.tsx`, `student-edit-dialog.tsx`, `student-account-dialog.tsx`). Tab này có thể đang giữ mật khẩu vừa cấp: ẩn chứ không gỡ khỏi trang, theo cách của `class-detail.tsx`.
- **Giao bài** mở `assignment-form-dialog.tsx` có sẵn với lớp của em. Nút ghi "Giao bài cho lớp", hộp thoại có dòng "Cả lớp <tên> (<n> học viên) sẽ nhận bài này". Em chưa có lớp: nút tắt, kèm lý do nhìn thấy được.
- Biểu đồ: dùng lại `practice-score-trend-chart.tsx`, `percent-bar.tsx`, thẻ của Tổng quan. Biểu đồ nạp động. Chưa có lượt cả đề: một câu giải thích thay cho biểu đồ trống.
- Nhãn câu sai có chữ, không chỉ màu.

## File

**Tạo**
- `supabase/migrations/20270108090000_student_detail.sql`; tách thành hai file nếu quá dài
- `supabase/tests/student-detail.sql` + script `test:student-detail` (và `:remote`), nối vào `verify:all`
- `src/features/teacher/student-detail/`: `student-detail-tabs.ts`, `use-student-detail.ts`, `student-detail-header.tsx`, `overview-tab.tsx`, `assignments-tab.tsx`, `profile-tab.tsx`, `question-label.ts`

**Sửa**
- `src/routes/teacher/student-detail.tsx`; `student-practice-tab.tsx` và bảng câu hay sai; `assignment-form-dialog.tsx` (dòng "cả lớp")
- `supabase/tests/schema-invariants.sql`, `scripts/{verify-role-matrix,verify-breadcrumbs}.ts`
- `CLAUDE.md`: §4 đổi "Luyện tập KHÔNG vào … trang GV" thành "chỉ đếm số việc và lúc hoạt động, không hiện kết quả"; §8 thêm các hàm mới dưới cổng `can_view_student`
- `docs/deployment.md`

## Todo

- [x] Migration bốn hàm
- [x] Test SQL: đủ bốn nhãn, hai lượt cùng `submitted_at`, câu bỏ trống xen giữa hai lần làm, đúng 19 và 20 câu, một lượt cả đề, em chưa làm gì, bài giao ẩn / trễ / xong lâu
- [x] Test quyền mọi hàm; thêm ca em vừa chuyển lớp (giáo viên cũ mất quyền ngay)
- [x] Test Luyện tập không lọt vào điểm, % hay nhãn
- [x] Đầu trang + tab URL, cả hai đường dẫn
- [x] Tab Tổng quan, Luyện tập có nhãn, Bài giao, Hồ sơ, Giao bài
- [x] Trình duyệt 375/768/1440, sáng/tối, F5 từng tab, một RPC lỗi không kéo cả trang (ghi chú 1)
- [x] Đo tốc độ; `CLAUDE.md`, `docs/deployment.md`; `tsc -b`, eslint, `verify:all` (chạy lại sau sửa cuối, xem ghi chú 5)

## Ghi chú sau khi làm

1. Trình duyệt: 133 kiểm đạt, gồm F5 năm tab (admin và giáo viên) và chặn lần lượt từng hàm trong bốn hàm mới mà trang vẫn đứng. Script kiểm là file tạm, không đưa vào repo.
2. Email học viên hiện ở tab Hồ sơ cho người xem được em đó. Có chủ đích: giáo viên cần biết em đăng nhập bằng email nào.
3. Ngưỡng 20 câu ("Chưa đủ dữ liệu") nằm ở UI, chưa có test tự động.
4. Phân trang nhãn khi trùng thời điểm: test đã khoá, các bản cố tình làm sai (M5, M13, M15) đều bị bắt.
5. Bộ kiểm đầy đủ chạy lại sau lần sửa cuối (`AssignmentsTab` nhận `noClass` thay cho `hasClass`): 85/85 đạt. Báo cáo kiểm thử ghi 86 kỳ vọng SQL; bản hiện tại 90.
6. Tab Từ vựng chưa hiện, đúng phạm vi đợt B. Phần Yêu cầu ghi "sáu tab", đợt B thực tế năm tab.

## Rủi ro

| Rủi ro | Cách chặn |
|---|---|
| Hàm mới quên kiểm quyền | Vòng lặp trong `verify:role-matrix` chạy mọi hàm nhận `p_student_id` |
| Giáo viên tưởng giao bài cho một em | Chữ trên nút + dòng số học viên trong hộp thoại |
| Số khác với màn của học viên | Dùng cùng mẫu số; test so với `practice_exam_part_stats` |
| Mất mật khẩu vừa cấp khi đổi tab | Không gỡ tab Hồ sơ khỏi trang |
