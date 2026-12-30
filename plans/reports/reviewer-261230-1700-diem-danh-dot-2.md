# Review: điểm danh và popup (đợt 2, nhánh feat/diem-danh-lop, chưa commit)

**Điểm: 8/10.** Critical 0, High 0, Medium 2, Low 6. Phần quyền, khoá đồng thời và riêng tư ở DB chắc; lỗi còn lại nằm ở giao diện.

Đã chạy: `class-attendance.sql` 82/82 PASS (rollback), `verify-attendance-due` PASS. Không có công cụ trình duyệt nên các lỗi giao diện
đều suy từ code. Dữ liệu local không đổi.

## Medium

### M1. Bấm ra ngoài hoặc Esc là mất cả phiếu điểm danh đang điền
- `src/features/attendance/attendance-popup.tsx:33-37`, `src/features/teacher/schedule/session-dialog.tsx:52`, `src/components/dialog-frame.tsx:23`
  (không có `onInteractOutside` / `onEscapeKeyDown`).
- Kịch bản 1: đã đánh 4 em nghỉ, chọn lý do, gõ ghi chú, lỡ chạm nền mờ (điện thoại rất dễ) hoặc bấm Esc. Hộp thoại đóng,
  `AttendanceForm` unmount, mở lại mọi em về "Có mặt".
- Kịch bản 2: popup tự hiện đúng lúc giáo viên đang bấm một nút trên trang. Cú bấm rơi vào nền mờ, popup đóng thành "Để sau" 10 phút,
  gần như không kịp thấy.
- Chưa tái hiện trên trình duyệt (hành vi mặc định của Radix Dialog). Spec chỉ yêu cầu Esc và nút đóng = "Để sau".
- Sửa: với hộp thoại điểm danh, `preventDefault` ở `onInteractOutside`; Esc khi phiếu đã sửa thì hỏi lại hoặc giữ draft theo id buổi.

### M2. Trang lớp không biết buổi vừa tới giờ: không có nút "Điểm danh"
- `src/features/teacher/schedule/use-class-schedule.ts:39-43`, `session-dialog.tsx` (`session.markable`), `unmarked-sessions.tsx`.
- `markable` và `unmarked` là giá trị server tính lúc tải; query không có `refetchInterval`, chỉ tải lại khi mount hoặc focus cửa sổ.
- Kịch bản: mở tab "Lịch học" lúc 18:55 và để đó. 19:00 popup hiện, bấm "Để sau", bấm vào buổi trên lịch để điểm danh: hộp thoại chỉ có
  "Huỷ buổi / Dời buổi", cũng không có trong "Chưa điểm danh". Admin (không có popup) gặp y vậy.
- Chưa tái hiện trên trình duyệt. Sửa: `refetchInterval: 60_000` cho query này, hoặc refetch khi mở hộp thoại buổi.

## Low

### L1. Popup cướp focus khi con trỏ còn trong ô nhập
`use-attendance-due.ts:9,40`: chỉ chờ 30 giây sau phím cuối. Spec ghi "chờ tới khi rời ô". Giáo viên dừng nghĩ hơn 30 giây khi viết nhận
xét thì focus nhảy sang tiêu đề popup, phím gõ tiếp bị mất (chữ đã gõ vẫn còn). Code có chủ ý (comment dòng 8): sửa spec, hoặc chờ thêm khi
`document.activeElement` là ô đang có chữ.

### L2. Popup đang mở không tự đóng, chặn lớp kế tiếp
`use-attendance-due.ts:58`: `showing` đúng thì `tick` thoát luôn. Để popup lớp A (19:00-20:30) mở trên máy bàn, hoặc đã điểm danh A ở tab
khác: lớp B lúc 20:30 không hiện tới khi đóng A. Sửa: ở lần `refresh` định kỳ, buổi đang hiện không còn trong danh sách và phiếu chưa bị
sửa thì đóng.

### L3. Đổi dữ liệu giữa lúc tải và lúc lưu
- `attendance-api.ts:6,10`: `invalid_attendance` và `attendance_changed` bảo "đóng rồi mở lại". Trong popup, đóng = "Để sau" 10 phút,
  không có chỗ "mở lại", và mất hết lựa chọn. Nên có nút "Tải lại danh sách" trong form.
- Em mới vào lớp sau khi mở form: lưu thành công, em đó thành "Không tính" mà không ai được báo.
- Buổi đã qua bị dời sang một giờ khác cũng đã qua (không đổi `marked_at`): lưu vẫn nhận, tiêu đề form còn giờ cũ.
- Lưu hỏng không invalidate lịch, nên "Chưa điểm danh" còn hiện buổi đã được điểm danh nơi khác tới lần refetch sau.

### L4. Lần gọi `attendance_due` đầu tiên hỏng thì im 5 phút
`use-attendance-due.ts:49,84`: `update()` thất bại, `sessions` rỗng, `tick` không hẹn lại; không nghe sự kiện `online`.
Sửa: `later(RETRY_MS)` rồi gọi `update` (hiện `tick` chỉ refresh khi đã có buổi đến hạn).

### L5. Chunk popup tải lỗi làm sập cả màn hình
`src/routes/practice-shell.tsx:15-57`: `lazy` không có error boundary riêng, lỗi import đi lên `ErrorBoundary` gốc (`src/app.tsx:73`).
Mạng chập lúc giáo viên vừa F5 trang làm bài thì cả trang thành màn lỗi vì một tính năng phụ. Sửa: `.catch(() => ({ default: () => null }))`.

### L6. Test chưa chứng minh phần đồng hồ popup
`verify-attendance-due.ts` chỉ thử hàm thuần. `use-attendance-due.ts` (chờ khi bận, khoá `showing`, "Để sau" qua F5, quay lại tab, đổi tài
khoản) không có test nào; các success criteria này chỉ kiểm được bằng trình duyệt. Phần "hai tab" trong SQL là thử mốc cũ tuần tự, không
phải đồng thời thật (đọc code thì đúng, xem dưới).

## Đã kiểm, ổn
- Quyền: admin, GV của lớp được; GV khác, học viên, GV bị khoá, anon đều 42501; admin không có `attendance_due`. Bảng deny-all, hàm nội bộ bị revoke.
- Lưu/xoá/dời/huỷ đồng thời: cùng khoá `classes ... for update`, sau khoá đọc lại `class_sessions` nên thấy `marked_at`, `status` mới (đọc code, chưa chạy hai phiên).
- Buổi đã điểm danh không dời, huỷ, xoá lịch được (`class-schedule.sql:240-242`); replan không đụng buổi quá khứ.
- Lớp đã kết thúc: chỉ buổi bắt đầu trước lúc kết thúc; không popup. Em chuyển lớp vẫn ở buổi cũ, không thêm được vào buổi khác.
- Giờ VN: ngày giờ do SQL format, `sessionWhen` tính bằng UTC trên chuỗi nên không phụ thuộc múi giờ máy. Lệch đồng hồ bù bằng giờ server.
- "Để sau" giữ qua F5, giá trị hỏng hoặc quá xa bị bỏ; `localStorage` chỉ có id buổi và mốc giờ. Đổi tài khoản remount theo `key`, effect dọn đủ listener và timer.
- Riêng tư: lỗi DB được ánh xạ sang câu cố định, không log, không có function học viên nào đọc `class_attendance`.
- Đang làm bài (`/practice/:id/do`, `/dictation/:id/:groupId`) và đang có dialog thì popup chờ.
- Khẳng định trong diff `CLAUDE.md`, `docs/deployment.md` khớp code.

## Câu hỏi chưa rõ
- L1: giữ ngưỡng 30 giây hay theo đúng spec?

## Sau review: đã xử lý (2026-12-30)

| Mục | Kết quả |
|---|---|
| M1 | Chạm ra ngoài không đóng form điểm danh. Đã sửa phiếu thì Esc cũng không đóng popup |
| M2 | Tab Lịch học tự tải lại mỗi 60 giây khi đang mở |
| L1 | Giữ 30 giây sau phím cuối, đã sửa lại phase-02 cho khớp |
| L2 | Phiếu chưa sửa mà buổi đã xong, dời hay huỷ ở nơi khác thì popup tự đóng |
| L3 | Có nút "Tải lại danh sách" khi phiếu đã cũ. Chưa làm: xem hạn chế bên dưới |
| L4 | Hỏi máy chủ hỏng thì 30 giây sau hỏi lại |
| L5 | File popup tải hỏng thì chỉ mất lời nhắc, trang vẫn dùng được |
| L6 | Chưa có test tự động trong repo cho `use-attendance-due.ts`, chỉ kiểm bằng kịch bản trình duyệt (42/42) |

Còn lại ở L3: học viên vào lớp sau khi form đã mở thì khi lưu được coi là "Không tính"; tiêu đề form không đổi nếu buổi bị dời lúc đang mở.
