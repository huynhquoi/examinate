# Review đợt 2 trang admin: đề thi và sửa từ trong sổ

Nhánh `feat/sua-trang-admin-dot-2`, thay đổi chưa commit. Điểm **8/10**, quyết định **REWORK** (một lỗi nhỏ để sửa, không có Critical/High). Status: **DONE_WITH_CONCERNS**.

## Phát hiện

### Medium

1. `src/features/teacher/import/import-progress.ts:6`: `excelIssues` giấu luôn lỗi Excel thật có trích tên file.
   - Kịch bản: gõ nhầm `audio_file` vào dòng Part 5. Lúc đọc Excel chưa chọn media, lỗi `Part 5 không dùng audio nhưng audio_file = "x.mp3"` bị lọc vì `x.mp3` nằm trong `missingMedia`. Wizard đưa sang bước Media, đòi một file không nên tồn tại, không hiện lỗi hay số dòng, bước Kiểm tra bị khoá. Người không có file đó thì kẹt. Trang cũ (HEAD) hiện mọi lỗi ngay.
   - Cùng kiểu: file sai đuôi (`.wav`) chỉ lộ sau khi đã chọn đúng file đó.
   - Đã chạy thử: `checkMedia` + `excelIssues` cho `shown: []`, `furthestStep = 1`.
   - Sửa: chỉ lọc đúng lỗi thiếu file, vd `issue.message.includes(`"${file}" không tồn tại`)`.
   - Tin cậy: cao.

### Low

2. `supabase/functions/vocab-books/import-action.ts` (kiểm hash rồi mới gọi `vocab_book_apply`): admin khác sửa từ giữa `vocab_book_diff` và `apply` thì bản sửa bị ghi đè im lặng, `edited_at` bị xoá. Cửa sổ một round trip. Muốn đóng hẳn: `apply` nhận `updated_at` đã thấy và so dưới lock. Tin cậy: cao (đọc code).
3. `supabase/functions/vocab-books/word-action.ts:68`: thiếu `.normalize('NFC')`, đường Excel thì có. Dán tiếng Việt dạng NFD vào nghĩa thì tìm kiếm không ra, lần nhập lại báo "đã đổi". Tin cậy: cao.
4. `src/features/teacher/import/components/import-confirm-panel.tsx:65`: khẳng định "function import-exam là bản cũ" cả khi chỉ đọc lại cờ lỗi (`write-exam-action.ts:98-101` trả `null`). Lúc đó đề đã ẩn từ đầu. Đổi câu chữ trung tính hơn.
5. `src/features/teacher/exams/exams-schema.ts:14`: chọn tag thứ 21 thì cả tham số `tag` không hợp lệ, mất hết lọc tag.
6. `src/features/teacher/exams/use-exam-bulk.ts:16`: một đề đã bị xoá ở nơi khác thì các đề còn lại VẪN đổi, nhưng báo như lỗi. Câu update vẫn nguyên tử; nên nói rõ "đã đổi n đề".
7. Lệch phiên bản (chỉ khi sai thứ tự deploy) cộng mất response của `import_exam`: đề tick ẩn vẫn hiện, không chạy ẩn bù. `docs/deployment.md` đã ghi đúng thứ tự.

## Đã kiểm, đạt

- `import_exam` mới chỉ khác bản `20260731160000` ở cột `is_disabled` (`coalesce ... false`). Nhập từ dòng lệnh không đổi.
- Grant thật trên DB local đúng: `admin_exam_review_status` chỉ `authenticated`, `security definer`, `search_path` rỗng, lọc `is_admin()` + `created_by`; các RPC sổ từ chỉ `service_role`.
- Role kiểm trước khi đọc body ở cả hai function.
- Tìm từ dùng `strpos` qua tham số RPC: không chèn được LIKE hay filter PostgREST.
- SQL chạy trong transaction rồi rollback: sửa tay đặt `edited_at`, diff báo `editedOverwrites`, nhập lại ghi đè và xoá dấu.
- Không SQL mới nào ghi `vocab_cards`: thẻ và lịch ôn giữ nguyên.
- Ẩn/hiện hàng loạt là một câu `update`; hiện nhiều đề luôn qua hộp thoại cảnh báo.
- Không thấy code quản lý hay TanStack Query mới đi vào khung học viên. `tsc -b --noEmit` exit 0.
- `verify:all` và `verify:all:remote` đều có `test:exam-review`.

## Chưa kiểm

- Không chạy bộ test (tester đang chạy), không thử trên trình duyệt: AC6 (media rời, cắt băng, lùi bước giữ file) và phần giao diện AC7 mới chỉ đọc code.
- AC4 kiểm bằng code (cờ ghi cùng transaction, các cổng `is_disabled` có sẵn), chưa nhập đề thật.

## Câu hỏi còn mở

- Thẻ học viên đã tạo từ sổ giữ nghĩa cũ sau khi admin sửa (snapshot, giống nhập lại Excel). Trang sổ thì hiện nghĩa mới. Có đúng ý không?

## Xác minh lại (2026-12-29, sau khi sửa)

Verdict mới: SEALED, 9/10. Không còn lỗi mở ngoài hai mục LOW giữ lại có chủ đích. Điều kiện: `verify:all` chạy song song phải xanh (reviewer không chạy, chưa thấy kết quả sau bản sửa).

| Bản sửa | Kết quả | Cách kiểm |
|---|---|---|
| `excelIssues` chỉ ẩn lỗi file không tồn tại | Đạt. `audio_file` đặt sai Part 5 hiện ở bước 1 | probe riêng, `verify-exam-validator.ts` (29 ca đạt) |
| `vocab_book_apply` thêm `p_expected` | Đạt. Kiểm sau advisory lock; sổ bị xoá/đổi tên giữa chừng cũng ra BOOK_STALE | đọc SQL và function; query chỉ đọc DB local: chỉ còn bản 4 tham số, chỉ `service_role` execute |
| NFC cho giá trị lưu và ô tìm | Đạt | đọc diff và test |
| Câu thông báo ở bước xác nhận | Đạt, không còn khẳng định nguyên nhân | đọc diff |
| Bỏ trần số tag | Đạt | `verify-table-params.ts` đạt |

Kiểm lỗi mới:

- Function cũ trên prod sau `db push`: gọi 3 tham số vẫn khớp bản mới nhờ `default null`. Function mới với DB cũ thì trả 500, không ghi gì; thứ tự trong `docs/deployment.md` tránh được.
- Luồng 409 ở màn nhập sổ: thẻ chuyển "Chưa nhập được", hiện câu báo và nút "Kiểm tra lại"; bấm thì xem trước lại và xoá xác nhận xoá từ cũ. Các sổ còn lại vẫn nhập tiếp. Kiểm bằng đọc code, chưa dựng 409 trên trình duyệt.
- `tsc -b --noEmit` và `verify-breadcrumbs.ts` đạt.

AC6, AC7 (trước đây chưa chứng minh): chấp nhận dựa trên đọc code cộng ảnh chụp Puppeteer của phiên chính (lỗi kèm số dòng, cắt băng, đối chiếu, hai đề nhập được, sửa từ, lọc, học viên thấy nghĩa mới). Giới hạn: reviewer không tự chạy trình duyệt, không có log PASS/FAIL của lượt chạy đó, ảnh chụp trước bản sửa; phần lùi bước giữ file và trang "không thấy" dựa vào đọc code.

Giữ nguyên có chủ đích (không chặn): đề bị xoá nơi khác khi thao tác hàng loạt; sai thứ tự deploy.
