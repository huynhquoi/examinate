# Tester report: đợt 2 trang admin (phase 04–06)

Nhánh `feat/sua-trang-admin-dot-2`, thay đổi chưa commit. Không sửa code implementation, không thêm test mới.

## Kết quả chạy

- Chạy từng bước của `verify:all` riêng lẻ (không qua chuỗi `&&`), 77 bước. Cộng `npm run build` và `npx eslint src scripts`: 79 lệnh.
- Mã thoát lấy trực tiếp từ `$?`, không qua pipe.
- **79/79 exit 0. Không có FAIL thật.** Các dòng khớp chữ FAIL đều là self-test `PASS TỰ KIỂM`.
- Lượt 2 chỉ chạy lại lane DB (54 bước tuần tự) để bắt flake: mã thoát giống hệt lượt 1. Không thấy flake.
- Thời gian: ~2,5 phút wall-clock (3 lane). Chậm nhất: `verify:delete-exam` 14s, `verify:exam-import` 10s, `build` 9s.
- Build: `tsc -b` + vite pass. Chỉ có cảnh báo chunk-size (có sẵn).
- ESLint: 0 error, 4 warning ở `breadcrumb-label-context.tsx`, `badge.tsx`, `button.tsx` (không nằm trong diff đợt 2).
- Guard bundle học viên (`verify:student-bundle`): pass.

## Evidence

- `plans/261229-1125-sua-trang-admin/evidence/temper-results.json`: ghi đè bản đợt 1, 79 lệnh, format `commands[]`.
- `plans/261229-1125-sua-trang-admin/evidence/raw-temper-runs.json`: sidecar thô. `temper-results.json` được sinh bằng `buildTemperResults()`, không gõ tay.
- `ts` là giờ bắt đầu bước, UTC.

## Độ phủ theo AC

Repo không có công cụ coverage (không vitest/jest, không script coverage). Không có số line/branch/function. Đánh giá dưới đây theo AC.

| AC | Tự động hoá | Khoảng trống |
|---|---|---|
| AC1 `import_exam` nhận `is_disabled` | `test:import-atomicity` (mặc định false, true → ẩn); `verify:import-exam-web` (không phải boolean → 400, response trả cờ đọc từ DB) | Chuỗi như `"abc"` chỉ được chặn ở edge function, không có test SQL riêng. Chấp nhận được. |
| AC2 `admin_exam_review_status` | `test:exam-review`: chỉ đề của mình, null/khoảng trắng là thiếu, transcript chỉ Part 1-4, teacher/student/admin bị vô hiệu → 0 hàng, anon bị từ chối | UI "Cần kiểm tra" chỉ có manual. |
| AC3 `update-word` | `test:vocab-books` (`vocab_book_word_update`, `edited_at`, null xoá ô, không tồn tại → null, tìm theo từ/nghĩa); `verify:vocab-books-fn` (word/book_id/{} → 400, `stale_preview`, xem trước nêu từ bị ghi đè) | Không có. |
| AC4 cờ ẩn không lộ ra học viên | Import ghi cờ: `test:import-atomicity`, `verify:import-exam-web`. Lọc `is_disabled` ở hub/dictation/home: `test:hub-page`, `test:student-home-progress`, `verify:practice-fn`, `verify:dictation-fn` | **Gap:** không có test end-to-end "import với tick ẩn → hub/dictation không liệt kê". Hiện tách hai phần. Giao diện tick: manual. |
| AC5 ẩn/hiện hàng loạt | Không có test tự động. Code dùng một `update().in('id', ids)` (`use-exam-bulk.ts`), atomic theo Postgres. | **Gap:** không test phân nhóm ẩn/hiện, không test hộp cảnh báo (`show-exams-dialog.tsx`). Chỉ có manual (Puppeteer của session chính). |
| AC6 nhập 4 bước | `verify:import-exam-web` (edge: đọc có/không media, chặn media path của đề khác, cấp upload, import); `verify:audio-cut`, `verify:browser-audio-cut` (logic cắt băng) | **Gap:** không test tự động cho wizard UI, lùi bước không mất file, lỗi kèm số dòng ở UI. Chỉ có manual. |
| AC7 chi tiết sổ | Backend: `test:vocab-books` và `verify:vocab-books-fn` (`words`: phân trang, tìm, lọc, 400 khi tham số sai, 404 khi sổ không có; `update-word`); `verify:vocab-book-study-fn` (học viên thấy đúng nghĩa của sổ) | **Gap:** không có test "admin sửa từ → học viên mở sổ thấy nghĩa mới" (fixture không đi qua `update-word`). Không có test "không có nút xuất" (chỉ có nút tải template, không phải xuất). Route + UI: manual. |

### Chỉ có bằng chứng manual (Puppeteer của session chính), không có test tự động

- AC5: hộp thoại cảnh báo "Tôi hiểu, vẫn hiện" và hành vi ẩn/hiện hàng loạt trên UI.
- AC6: wizard 4 bước, lùi bước không mất file, lỗi kèm số dòng trên UI.
- AC7: trang chi tiết sổ (tìm, lọc, phân trang trên UI), sửa từ trên UI, thông báo không thấy sổ, không có nút xuất.
- AC2 và AC4 phần giao diện: badge "Cần kiểm tra", tick ẩn khi nhập.

## Gap đề xuất (không thêm trong đợt này)

1. AC4: thêm một kịch bản vào `verify:import-exam-web` (hoặc script mới): import với `isDisabled: true`, rồi gọi `practice-hub` và `dictation-segments`, kiểm đề không xuất hiện.
2. AC7: thêm một ca vào `verify:vocab-book-study-fn`: `update-word` đổi nghĩa, rồi học viên mở sổ thấy nghĩa mới.
3. AC5: test SQL cho phân nhóm ẩn/hiện trên `exams` theo RLS admin (ít giá trị, tuỳ chọn).

## Bổ sung sau báo cáo: thử trình duyệt trên code cuối

Phiên chính chạy lại toàn bộ kịch bản Puppeteer sau các bản sửa của reviewer: tất cả đạt. Lượt chạy trước đó có 6 FAIL vì file `.md` trong repo bị sửa đúng lúc đang nhập đề: Tailwind quét `.md` nên Vite tải lại trang. Đã tái hiện riêng (chạm một file `.md` là trang tải lại); chỉ xảy ra ở máy dev.

## Câu hỏi chưa giải quyết

- Có cần coverage tooling cho repo (Vitest + v8) để có số %? Hiện không có số, nên không đối chiếu được ngưỡng 80%.
- Migration `20270103090000_exam_review_and_word_edit.sql` còn ở trạng thái untracked. Cần commit trước khi đóng đợt 2.

**Status:** DONE_WITH_CONCERNS (79/79 pass; gap test tự động ở AC4 e2e, AC5, AC6 UI, AC7 học viên/nút xuất; không có số coverage).
