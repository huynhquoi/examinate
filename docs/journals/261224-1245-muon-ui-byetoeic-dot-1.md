# Mượn UI byetoeic đợt 1: xong 5 phase, review 8.5/10, chưa deploy

**Date**: 2026-12-24 12:45
**Severity**: Medium
**Component**: Luyện nghe điền từ, hub luyện tập, trang chi tiết đề, player nghe dùng chung
**Status**: Resolved trên nhánh `feat/byetoeic-ui-borrow` (chưa deploy); 3 điểm nhỏ của review chuyển sang đợt 2

## What Happened

Đợt 1 của kế hoạch mượn bố cục byetoeic gồm: player nghe dùng chung (phase 01), card đề ngang + panel lịch sử + số đề
theo tag (phase 02), trang chi tiết đề có tỉ lệ đúng theo Part và đề trước/sau (phase 03), tab "Theo Part" ở luyện nghe
điền từ (phase 04), và runbook + script verify (phase 05). Có 3 migration, 1 function mới (tổng 17), đã commit thành
5 commit local (`f806fc5..37fdc4e`). Chưa deploy.

Đợt này còn có một đoạn chạy không suôn: 4 implementer chạy song song bị dừng giữa chừng vì hết hạn mức chi tiêu của
tổ chức (HTTP 429). Phải đợi reset, rồi nối lại từng agent bằng SendMessage.

## The Brutal Truth

Cái khó chịu là việc dừng đột ngột: 4 agent cùng hết hạn mức, và không có tín hiệu nào báo trước. Làm song song nhanh
thật, nhưng khi một lô bị cắt giữa chừng thì phải tự kiểm lại trạng thái từng phần, không thể tin hoàn toàn vào báo cáo.

## Technical Details

- Verify: `npm run verify:all` **2114 PASS**; `verify:offline`, `typecheck`, `lint` đều exit 0 (4 warning cũ, 0 error).
- Reviewer (`plans/reports/reviewer-261224-1150-byetoeic-wave-1.md`): **8.5/10, 0 critical**. Không tìm thấy lỗi authz,
  rò đáp án, sai SQL hay open redirect.
- Browser test (Chromium headless): player, Alt, tốc độ nhớ qua F5, trang đề 375/1440, dialog full test, Theo Part
  pass. Còn 3 mục chờ user làm tay: Safari/mobile, Telex + Alt trên Windows, đối chiếu % theo Part.
- Pre-commit leak scan dừng hai lần:
  - Một email fixture `@test.local` bị flag. Đây là quy ước có sẵn của repo, được phép. Ghi lại để lần sau không hoảng.
  - Một tên học viên giả trong evidence test. Đã thay bằng placeholder khác, vì repo PUBLIC.
- Lỗi có từ trước: trục Y của biểu đồ điểm bị cắt nhãn. Phát hiện khi test trình duyệt phase 03, đã sửa margin/width,
  chạy lại verify xanh.

## What We Tried

- Chạy 4 implementer song song theo phase: nhanh, nhưng hết hạn mức giữa chừng (HTTP 429). Nối lại từng agent bằng
  SendMessage sau khi hạn mức reset.

## Root Cause Analysis

Không có lỗi kỹ thuật lớn. Hai nguyên nhân:

1. Không có giới hạn chi tiêu theo lô: 4 agent cùng lúc ăn hết hạn mức của tổ chức.
2. Reviewer chỉ ra 3 điểm nhỏ chưa xử lý trong đợt 1: RPC đề trước/sau và RPC đếm tag không có fallback,
   nên lỗi phụ làm sập cả trang; tab "Theo Part" đặt `loading` mỗi lần đổi lọc, làm mất focus và nháy "Đang tải…";
   một effect thiếu `identity` trong deps.

## Lessons Learned

- Chạy song song khi task không chạm file chung là đúng, nhưng phải biết trước hạn mức và điều kiện dừng. Đề xuất
  (chưa áp dụng): giới hạn lô song song ở mức nhỏ hơn khi hạn mức gần cạn.
- Dữ liệu phụ (đề trước/sau, số đề theo tag) không được phép làm sập trang chính. Mọi RPC phụ phải có nhánh suy
  giảm (log, trả `null`/mặc định), không để 500 lan lên trang.
- Đổi lọc không được bật `loading` làm mất view. Giữ dữ liệu cũ trong lúc tải.

## Next Steps

1. **Đợt 2 phase 06 ∥ 07** là bước kế tiếp (trạng thái Pending trong plan). Phase 06 gồm nền ấm, card mới, dialog chọn chế độ, và gộp 3 điểm nhỏ
   của reviewer. Phase 07 là backend Luyện tập + Câu sai. Người làm: chủ repo qua agent. Hạn: chưa đặt.
2. **Dừng cho user xem trình duyệt** sau 06 ∥ 07, rồi mới chạy 08 ∥ 09 ∥ 10.
3. Checklist tay còn lại của đợt 1 (user): Safari/mobile (mục 1), Telex + Alt trên Windows (mục 2), đối chiếu % theo
   Part với trang kết quả (mục 7).
4. **Deploy** đợt 1 theo `docs/deployment.md` mục "Mượn UI byetoeic", chạy trên máy cá nhân: `db push` trước, rồi
   function, rồi frontend. Sau deploy chạy smoke hub ngay, vì hub là chỗ dễ 500 nếu thứ tự sai.

**Status:** Resolved trên nhánh, chưa deploy
**Summary:** Đợt 1 mượn UI byetoeic xong 5 phase, 2114 verify PASS, review 8.5/10 không critical. Hạn mức agent làm
dừng 4 implementer giữa chừng, đã nối lại. Ba điểm nhỏ của review đi vào đợt 2; deploy chờ user chạy runbook.
