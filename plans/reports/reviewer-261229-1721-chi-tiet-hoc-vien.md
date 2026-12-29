# Review: trang chi tiết học viên (chưa commit)

Điểm 8.5/10. criticalCount 0. Important 1, minor 8. Không sửa mã.

Đã chạy: `npm run test:student-detail` (86 kỳ vọng đúng); eslint trên các phần đã đổi (sạch); đo 4 RPC trên local, trong BEGIN…ROLLBACK (200 lượt, khoảng 20 nghìn đáp án, 200 bài giao): mỗi lệnh đo được dưới 10 ms.

## Important
1. Link "Học viên" ở trang chi tiết lượt mất tab. `src/routes/teacher/teacher-practice-attempt.tsx` và `teacher-dictation-attempt.tsx` (dòng 22 và lân cận) trỏ `/students/:id` không kèm `?tab=`. Kịch bản: tab Luyện tập, mở một lượt, bấm "Học viên", về Tổng quan thay vì Luyện tập. Trước đây mặc định là Luyện tập nên đây là lỗi mới. Sửa: thêm `?tab=practice` / `?tab=dictation`.

## Minor
2. `student-detail.tsx`: `?tab=profile` khi hồ sơ đang tải hoặc tải lỗi thì vùng tab trống, không có "Đang tải".
3. `use-student-detail.ts:63`: lỗi ngoài "not yours" (vd `studentId` không phải uuid) hiện nguyên văn tiếng Anh của Postgres. Suy từ mã, chưa thử trên trình duyệt.
4. `overview-parts.tsx:36`: chú thích "Part có dưới 20 câu trả lời", nhưng ở trang học viên mẫu số tính cả câu bỏ trống (`overview-tiles.tsx:38` ghi đúng như vậy). Nên đổi thành "dưới 20 câu".
5. `student-detail-header.tsx`: state `assigning` không key theo `studentId`; Back giữa hai học viên đã cache có thể giữ hộp thoại mở. Rất hiếm, chưa tái hiện.
6. `tab-bar.tsx`: `overflow-x-auto` kéo theo overflow-y auto, viền focus của nút tab có thể bị cắt. Chưa kiểm trên trình duyệt.
7. Bộ lọc đề và số trang của "câu hay sai", trang lịch sử là state cục bộ, mất khi mở lượt rồi quay lại.
8. `supabase/tests/student-detail.sql` 234 dòng (quá 200).
9. `verify-role-matrix.ts`: `STUDENT_CALLS` liệt kê tay; vòng lặp động chỉ có ở test SQL (đủ che).

## Đã thử phá, không được
- 4 function: `can_view_student() is not true` là lệnh đầu; `search_path=''`; chỉ `authenticated` execute; giáo viên khác, giáo viên bị tắt, học viên, không có profile, chuyển lớp đều bị chặn.
- Không trả nội dung câu hay đáp án. Bài giao chỉ của lớp hiện tại.
- Thứ tự nhãn, hoà thời gian nộp, kẹp limit/offset, tỷ lệ theo Part khớp màn học viên.
- Tên trường RPC khớp kiểu TS (phần này không dùng zod, chỉ ép kiểu).
- Đổi học viên không dính dữ liệu cũ (query key có id, tab có key). Đổi tab không mất mật khẩu vừa cấp. Sang học viên khác thì mất, do chủ ý.
- ResizeObserver chỉ chạy khi đổi kích thước, không tranh với cuộn tay.
- File mới chỉ nằm trong chunk staff; biểu đồ nạp lười (đọc mã).
- Phần thêm ở CLAUDE.md và docs/deployment.md khớp mã.

## Chưa chứng minh được
Trình duyệt 375/768/1440, sáng/tối, F5, focus; `verify:student-bundle` và build (không chạy vì bộ kiểm đầy đủ đang chạy); tốc độ trên remote.

## Yêu cầu
1. Đầu trang + Giao bài: đạt (đọc mã).
2. Tab trong URL: đạt 5/6, Từ vựng hoãn có chủ ý; trừ lỗi 1 ở đường quay lại.
3. Tổng quan: đạt (test SQL + đọc mã), chưa xem giao diện.
4. Câu hay sai có nhãn, "Sai lặp lại" đầu: đạt (test SQL).

## Câu hỏi
Không.
