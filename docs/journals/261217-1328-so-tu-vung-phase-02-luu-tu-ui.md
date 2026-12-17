# Phase 02 sổ từ: nút "Lưu từ" và trang /vocab, đã test thật trên iPhone và Android

**Ngày**: 2026-12-17 13:28
**Trạng thái**: Commit trên nhánh `feat/vocab-flashcard` sau khi QA thiết bị đạt; chưa push, chưa deploy

## Chuyện gì đã xảy ra

Làm xong UI lưu từ: chọn một từ trên màn xem lại (tab Đáp án, kết quả luyện tập, lịch sử dictation) rồi lưu vào
sổ, cùng trang `/vocab` để tìm, sửa, chuyển bộ, xoá. Desktop đã e2e headless local. Reviewer chấm 8/10, sau sửa
lên 9/10, không có lỗi critical. Ngày hôm nay cũng là lần đầu có người cầm máy thật: iPhone Safari và Android Chrome
qua LAN nội bộ, không tunnel công khai, vì nội dung đề không được rời khỏi roster. Cả (a)–(h) đều đạt.

## Khoảnh khắc đáng nhớ

- **Bấm nút lưu thì sheet đóng.** Thanh lưu được portal vào DOM của sheet, nhưng Radix `DismissableLayer` xác định
  "click ngoài" theo cây React, không theo DOM. Thanh nằm ngoài cây React của sheet nên bị coi là click ngoài. Sửa:
  gắn `data-vocab-ui` lên thanh và hộp đánh dấu, `QuestionDetailSheet` bỏ qua chúng trong `onInteractOutside`.
  Không dùng `DismissableLayer.Branch` vì nó kéo thêm dependency.
- **iOS xoá vùng chọn khi bấm nút.** Vì vậy từ và câu được lấy sẵn trên `selectionchange` (có debounce) và cache
  trước khi người dùng chạm nút.
- **ICU tách câu sai ở "Ms.", "Mr.".** Đã nối lại sau các viết tắt danh xưng. `verify-vocab-text` có ca test cho việc này.
- **Reviewer bắt hai bug thật trong load-more.** Response cũ được nối vào danh sách sau khi đổi bộ lọc (race). Và sau
  khi xoá hoặc chuyển thẻ ra khỏi bộ lọc, phân trang theo offset làm bỏ sót thẻ. Sửa bằng khoá lọc, tính trang theo số
  đã nạp, và khử trùng theo id.
- **Bản sửa đầu tiên chưa đủ.** E2E với 60 thẻ cho thấy phải bấm "Tải thêm" hai lần mới ra hết. Nếu không có bộ dữ
  liệu 60 thẻ, lỗi này đã lọt.

## Quyết định

- Không dùng `DismissableLayer.Branch`: đổi một marker attribute rẻ hơn một dependency mới.
- Dự phòng "panel inline trong sheet" đã chuẩn bị nhưng không cần dùng sau QA.
- Chấp nhận hai điểm thấp: focus rơi về body khi đóng hộp lưu, và ô trống đúng ở dictation mất nhãn "Ô trống N".

## Bẫy đã gặp

- **Portal container không có nghĩa là React ownership.** Đưa DOM vào sheet không làm nó thuộc sheet về mặt sự kiện.
  Muốn chặn event của Radix thì phải nói rõ với Radix, không được trông vào vị trí DOM.
- **Deploy có thứ tự.** Frontend đã chịu được function cũ (thiếu `examId`/`groupId` thì thanh lưu đơn giản là không
  hiện). Nhưng để thanh lưu hoạt động phải redeploy `practice-submit`, `practice-history`, `teacher-attempt-detail`,
  `dictation-history`. Sót function nào thì thanh lưu vắng mặt lặng lẽ ở màn dùng function đó, không có lỗi nào báo.

## Việc tiếp theo

1. Deploy theo mục "Sổ từ" trong `docs/deployment.md` (gồm bốn function kể trên), chạy từ máy cá nhân, gộp một đợt
   sau Phase 03.
2. Phase 03: ôn tập FSRS.
3. Chưa mở việc nào cho hai điểm thấp còn lại. Nếu screen reader hoặc focus trở thành yêu cầu thật, mở ticket riêng.
