# Review thay đổi chưa commit: sổ ghi chú giáo viên + tài khoản

Phạm vi: `git diff HEAD` và file untracked, nhánh `feat/phan-quyen-admin-teacher-student`. Chỉ đọc.

## Kết luận

Không thấy lỗi Critical: không lộ mật khẩu qua log/response lỗi, không thấy hở RLS/trigger hay cổng quyền. Rủi ro chính là mất chữ trong sổ ghi chú và runbook không đưa `secure_password_change` lên prod.

## Phát hiện

"Xác nhận" = xác nhận bằng đọc code, chưa tái hiện trên trình duyệt. "Nghi ngờ" = suy luận, chưa chứng minh.

### Trung bình

1. **F5 / đóng tab làm mất chữ, không cảnh báo** (xác nhận)
   `src/features/annotate/notebook/use-exam-notes.ts:34`, `note-save-queue.ts:22-55`
   Chỉ flush khi đổi câu/tab, đóng sổ, unmount. Không có `beforeunload`/`pagehide`, route `/study` không chặn rời trang. Gõ rồi F5 trong 800ms, hoặc đang báo lỗi lưu (mất mạng) rồi đóng tab: mất chữ. Hàng đợi không tự thử lại.
   Sửa: khi `pending.size > 0` hoặc đang drain thì gắn `beforeunload`; flush thêm ở `visibilitychange`; nghe `online` để thử lại.

2. **Sổ bị unmount khi chữ chưa lưu được** (xác nhận)
   `study-session-view.tsx:85-131`: sổ nằm trong nhánh chưa hoàn thành. Kiểm nhóm cuối hoặc rời route lúc lưu đang lỗi thì hàng đợi bị bỏ cùng component; flush cuối mà lỗi là mất im lặng.
   `features/auth/attempt-path.ts:2-3`: `/study` không tính là đang làm bài, nên hết phiên thì màn đăng nhập thay cả cây, flush chạy không có phiên, mất chữ.
   Sửa: giữ hàng đợi ở mức sống lâu hơn component (theo userId), hoặc ít nhất đưa sổ ra ngoài nhánh `finished`.

3. **`secure_password_change = true` không tới prod nếu làm đúng runbook** (xác nhận)
   `supabase/config.toml:112-113`, `docs/deployment.md:385`
   Bước `config push` duy nhất của đợt phân quyền nằm ở mục "Tài khoản học viên", chạy ở checkout `7030fc9`; bản đó (và `971879c`, `HEAD`) có `secure_password_change = false`. Chú thích dòng 385 bảo mong đợi `true`. Đợt 3 (`main`) không có `config push`.
   Hệ quả: người deploy tưởng đã bật nhưng prod vẫn tắt. Lớp chặn chính (bật tay "bắt nhập mật khẩu hiện tại", dòng 390) không bị ảnh hưởng.
   Sửa: thêm `supabase config push` vào đợt 3 và sửa chú thích dòng 385.

### Thấp

4. **Đổi tài khoản giữa hai tab có thể ghi sang sổ người khác** (nghi ngờ, cửa sổ hẹp)
   `notebook-api.ts:23-26`: upsert/delete không gửi `user_id`, dùng phiên tại thời điểm ghi. Tab khác đổi thẳng GV A sang GV B: hàng đợi của A flush lúc unmount bằng token B, đè hoặc xoá ghi chú của B ở cùng câu.
   Sửa: chốt userId khi tạo hàng đợi, gửi `user_id` trong upsert (RLS `with check` sẽ từ chối) và `.eq('user_id', ...)` khi xoá.

5. **Mount lại có thể đọc bản cũ** (nghi ngờ)
   Sổ cũ đang flush, sổ mới `listExamNotes` cùng lúc: editor hiện nội dung cũ, gõ tiếp đè bản mới.

6. **Mở/đóng sổ xoá nét vẽ cả khi layout không đổi** (xác nhận)
   `annotation-toolkit.tsx:74-79`: dưới `xl` sổ là lớp phủ, nội dung không reflow, nhưng nét vẽ vẫn bị `reset` và không undo được. Sửa: chỉ reset khi `matchMedia('(min-width: 1280px)')`.

7. **A11y của lớp phủ dưới `xl`** (xác nhận)
   `teacher-notebook.tsx:56-57`: phủ toàn màn hình trên điện thoại nhưng không chuyển focus vào, không trả focus khi đóng, không đóng bằng Escape; bàn phím/screen reader vẫn đi vào nội dung bị che.

8. **Xoá lỗi vẫn biến khỏi danh sách** (xác nhận)
   `use-exam-notes.ts:39-45`, `teacher-notebook.tsx:125-127`: cập nhật lạc quan, server xoá lỗi thì chỉ còn chỉ báo lỗi chung; tải lại trang ghi chú hiện lại. Một mục lỗi vĩnh viễn (câu đã bị xoá cùng đề, hoặc quá 20000 byte) giữ trạng thái lỗi tới khi sửa/unmount.

9. **`set-role` không nguyên tử** (xác nhận, đường lỗi hiếm)
   `staff-actions.ts:64-68`: đổi mật khẩu trước, cập nhật role sau. Update lỗi thì mật khẩu cũ đã hỏng và mật khẩu mới không trả về; admin phải đặt lại. Thứ tự này đúng về bảo mật, chỉ cần biết.

## Đã kiểm, không thấy vấn đề

- RLS `teacher_question_notes`: `using` + `with check` theo `auth.uid()` và `app_role()`; anon bị revoke; tài khoản tắt / không hồ sơ bị chặn; trigger ghi đè `exam_id/part/question_no`, giữ `user_id/question_id` khi update.
- Hàng đợi: ghi tuần tự, khoá theo `questionId`, không ghi chéo câu trong cùng một hàng đợi.
- `manage-users`: `requireRole` trước khi đọc body; action chỉ admin bị 403; body kèm mật khẩu 400; giáo viên không đổi email/đặt lại mật khẩu/xoá được học viên đang tắt.
- Mật khẩu chỉ trả trong response thành công, không vào log.
- `secure_password_change` không làm hỏng luồng nào trong app (không thấy `auth.updateUser` trong `src/`).

## Đã chạy

- `npm run verify:teacher-notebook`: PASS.
- `npm run typecheck`: PASS.
- `eslint` trên `src/features/{annotate,practice/components,teacher}` và script verify sổ: không báo lỗi.
- Chưa chạy: `verify:all` (theo yêu cầu), test SQL, `verify:student-bundle`, build.

## Câu hỏi chưa rõ

- Mục 1-2: chấp nhận mất chữ khi F5/hết phiên không? Plan chỉ yêu cầu flush khi đổi câu/tab, đóng, unmount.
