# Review lần 2: trang chi tiết học viên (chưa commit)

Điểm 9/10. criticalCount 0. Important 0. Suggestion 1. Không sửa mã. Kết luận dựa trên đọc mã; không chạy test, build hay trình duyệt (full suite đang chạy trên cùng máy).

## Kết quả lần 1

| # | Vấn đề | Kết quả |
|---|---|---|
| 1 | Link "Học viên" mất tab | Đã sửa: `teacher-practice-attempt.tsx:21`, `teacher-dictation-attempt.tsx:22` |
| 2 | Tab Hồ sơ trống khi đang tải | Đã sửa: `student-detail.tsx` hiện "Đang tải…"; khi lỗi thì `ErrorNote` ở trên |
| 3 | Lỗi Postgres tiếng Anh với id không phải uuid | Đã sửa: `use-student-detail.ts:65` đổi `22P02` thành `BAD_LINK`, tab ẩn đi (`denied`) |
| 4 | Chú thích "dưới 20 câu trả lời" | Đã sửa: `overview-parts.tsx` |
| 5 | State hộp thoại không theo `studentId` | Đã sửa: header có `key={studentId}` |
| 6 | Viền focus của TabBar | Chấp nhận (tác giả đã kiểm bằng ảnh chụp; tôi không kiểm lại) |
| 7 | Bộ lọc và số trang là state cục bộ | Chấp nhận |
| 8 | Test SQL quá 200 dòng | Chấp nhận (nay 256 dòng) |
| 9 | `STUDENT_CALLS` liệt kê tay | Chấp nhận: test SQL tự tìm mọi hàm nhận `p_student_id` |

## Soát lại phần sửa

- Cổng quyền: bốn hàm gọi `can_view_student() is not true` trước tiên. `denied` chỉ áp dụng trước lần tải đầu. Mất quyền khi trang đang mở thì giữ dữ liệu đã thấy và hiện lỗi, đúng chủ ý ghi trong comment.
- Xoá học viên từ tab Hồ sơ, đổi tab, chuyển lớp: không thấy hồi quy.
- Ngày giờ: mốc là `timestamptz`, hiện theo giờ máy như phần còn lại của app; thứ tự xu hướng và lượt gần nhất đúng.

## Còn lại

**Suggestion** `src/routes/teacher/student-detail.tsx` (dòng render `AssignmentsTab`): `hasClass={profile?.class_id !== null}` cho ra `true` khi `profile` chưa có. F5 ở `?tab=assignments` với em chưa xếp lớp, nếu danh sách bài giao về trước đầu trang thì thoáng hiện "Lớp chưa có bài giao nào."; nếu đầu trang tải lỗi thì câu sai đó nằm lại. Sửa: chỉ render tab khi đã có `profile`, hoặc truyền trạng thái "chưa biết". Không chặn commit.

## Chưa chứng minh được

Trình duyệt (375/768/1440, sáng/tối, F5), test SQL, `verify:role-matrix`, build, `verify:student-bundle`.

## Câu hỏi

Không.
