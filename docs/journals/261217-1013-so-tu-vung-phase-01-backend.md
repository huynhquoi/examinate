# Phase 01 sổ từ vựng: backend xong, chưa đẩy lên remote

**Ngày**: 2026-12-17 10:13
**Trạng thái**: Hoàn thành phase 01 trên nhánh `feat/vocab-flashcard` (3 commit, chưa push, chưa deploy)

## Chuyện gì đã xảy ra

Làm xong toàn bộ backend của sổ từ: migration `20261216090000_vocab_cards.sql`, Edge Function `vocab` (8 action),
và thư viện chuẩn hoá văn bản `src/lib/vocab/vocab-text.ts` dùng chung cho client lẫn Deno. Test SQL 37/37, verify
hàm và verify race đều xanh, `verify:all` xanh (~89s). Reviewer chấm 9/10, không có lỗi critical. Chưa chạy gì lên
remote: bước `db push` phải chạy trước khi deploy `vocab`, và việc đó nằm trong `docs/deployment.md` để người dùng
tự chạy từ máy cá nhân.

## Khoảnh khắc đáng nhớ

- **Cả hàm local đều 401.** Mọi lời gọi tới `vocab` trả 401 cho đến khi thêm `[functions.vocab] verify_jwt = false`
  vào `supabase/config.toml`. Plan không hề liệt kê file này. Mỗi Edge Function local mới đều cần dòng này.
- **Race trần thẻ đúng như thiết kế.** Chạy `verify-vocab-deck-fn.ts`: đã có 998 thẻ, bắn 5 request đồng thời,
  kết quả đúng 2 thành công, 3 nhận `409 card_cap_reached`. Bộ từ (48 + 5) cũng đúng như vậy. Trigger khoá hàng
  `students` `FOR NO KEY UPDATE` rồi đếm lại bằng dynamic count nên không đếm-rồi-ghi.
- **Reviewer bắt được bug thật (H1).** Tra thẻ trùng nghĩa bằng `ilike` với từ có dấu `*` trả sai cardId hoặc null:
  PostgREST đổi `*` thành `%` bên trong `ilike`. Escape `*` → `_` là chưa đủ. Cách sửa: lọc ứng viên bằng `ilike`
  đã escape, rồi so khớp chính xác trong code.
- **Phải nói thật về test H1.** Query cũ tình cờ vẫn pass trên dữ liệu local, nên regression test mới xác nhận hành
  vi mới đúng, nhưng không chắc nó đã từng bắt được lỗi cũ. Đừng tin rằng test này đã chứng minh được bug.

## Quyết định

- Chấp nhận hai đánh đổi (user chốt 2026-12-17):
  - **M1**: học viên đoán trúng UUID của một đề đã ẩn thì thẻ hiện tên đề đó. Không lộ nội dung đề.
  - **M2**: `movedCards` của `deck-delete` đếm trước khi xoá nên không atomic. Chỉ là số hiển thị.
- Tách `deck-write-actions.ts` gom 3 action ghi bộ, dùng chung map lỗi và dto, thay vì để mỗi action một file rời.
- Thêm 3 index partial trên `exam_id`, `group_id`, `question_id` để `delete-exam` không seq-scan thẻ khi xoá từng hàng.
- Không đổi default của FSRS: probe `newCard()` với ts-fsrs@6.0.1 khớp migration, không cần sửa.

## Bẫy đã gặp (ghi lại để khỏi lặp)

- Hàm plpgsql gọi `pg_temp.card()` (volatile) trong `WHERE` cho kết quả sai. Chuyển các lời gọi đó vào khối `DO`.
- Raise message trong plpgsql phải là ASCII, không thì PostgREST trả lỗi khó đọc.
- `deno check` để lại `supabase/functions/deno.lock`. Phải xoá trước khi commit, không bao giờ được commit file này.

## Việc tiếp theo

Phase 02: nút "Lưu từ" trên màn xem lại. Cần bắt chọn văn bản, thanh lưu được portal vào `[role="dialog"]` của Radix
Sheet, và đáp án dictation render thành span để bôi đen được. Thêm trang `/vocab`. Phase 02 chỉ xong khi test thật
trên iPhone Safari và Android Chrome qua LAN. Chưa có ai cầm máy test, đừng coi phase 02 là đóng khi chỉ có
emulator.
