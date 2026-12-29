# Phase 4: Đợt 2, dữ liệu đề và sổ từ

## Context Links
- [plan.md](./plan.md)
- `import_exam` bản mới nhất: `supabase/migrations/20260731160000_audio_per_group.sql:275`
- `supabase/migrations/20261231090000_vocab_books.sql` (`vocab_book_payload`, `_diff`, `_apply`)
- `supabase/functions/import-exam/write-exam-action.ts`, `supabase/functions/vocab-books/`

## Overview
- Ưu tiên: P2 · Trạng thái: Xong, đã commit local, chưa deploy
- Cờ ẩn lúc nhập, "Cần kiểm tra", đọc và sửa từng từ trong sổ.
- **Lệch có chủ đích:** `admin_list_users`, `admin_list_students` CHƯA drop (giao diện Người dùng còn gọi `admin_list_users`; frontend prod cũ có thể còn gọi `admin_list_students` giữa `db push` và Vercel). Xoá test RPC cũ (`supabase/tests/admin-list-users.sql`) dời theo. Drop ở đợt sau.

## Key Insights
- `import_exam` chèn `exams` không có `is_disabled`, nên đề mới luôn hiện. Phải thêm vào CHÍNH câu insert đó.
- Function hoặc SQL cũ sẽ lặng lẽ bỏ qua cờ → đề lộ. Response phải trả lại cờ đọc từ DB để giao diện đối chiếu.
- `vocab_book_payload` trả `setof vocab_book_words` theo vị trí cột: thêm cột là phải định nghĩa lại hàm này.
- Sửa tay phải tăng `vocab_books.updated_at`, nếu không bản xem trước cũ vẫn được áp dụng.
- PostgREST cắt ở 1000 dòng; sổ có tới hơn 3.000 từ → phân trang ở server.

## Requirements
- `import_exam` nhận `is_disabled`, thiếu thì `false`. Có mà không phải boolean → function trả 400.
- `admin_exam_review_status()`: `exam_id, missing_explanations, missing_transcripts`.
- `vocab-books` thêm action `words` (tìm, lọc, 50 dòng/trang) và `update-word`.
- Preview liệt kê từ đã sửa tay sẽ bị ghi đè hoặc bị xoá.

## Architecture
- `admin_exam_review_status`: `security definer`, `is_admin()` và `created_by = auth.uid()`. Thiếu = null hoặc toàn khoảng trắng; transcript chỉ xét Part 1–4. Chỉ trả số đếm. `admin_overview.todo` thêm số đề cần kiểm tra.
- `vocab_book_words.edited_at timestamptz null`.
- `vocab_book_word_update(p_word_id, p_fields)` (chỉ `service_role`): cùng advisory lock theo tên sổ như `_apply`, ghi các cột cho phép, đặt `edited_at`, tăng `updated_at`. `word`, `position`, `book_id` không nhận.
- `_diff` thêm `editedOverwrites` (số và 20 mẫu). `_apply` đặt `edited_at = null` cho từ thật sự bị file ghi đè; từ trùng nội dung giữ dấu.
- Kiểm giá trị sửa tay bằng CHÍNH luật của `validate-vocab-book.ts`, tách phần dùng chung thay vì chép lại.
- Migration này xoá `admin_list_users` và `admin_list_students` nếu `grep` cho thấy giao diện đợt 1 không còn gọi.

## Related Code Files
- Tạo: `supabase/migrations/20270103090000_exam_review_and_word_edit.sql`, `supabase/functions/vocab-books/word-action.ts`, `supabase/tests/exam-review-status.sql`
- Sửa: `supabase/functions/import-exam/write-exam-action.ts` và nơi dựng payload, `supabase/functions/vocab-books/{index,import-action,validate-vocab-book}.ts`, `supabase/tests/{import-exam-atomicity,vocab-books,schema-invariants,admin-list-users}.sql`, `scripts/verify-{import-exam-web,vocab-books-fn,role-matrix}.ts`, `package.json`
- Xoá: test của RPC cũ, cùng lúc với RPC

## Implementation Steps
1. Chép nguyên thân `import_exam` hiện tại, chỉ thêm cột `is_disabled`; so diff với bản cũ để chắc không đổi gì khác.
2. RPC "Cần kiểm tra" và test: đề đủ, thiếu giải thích, transcript toàn khoảng trắng, transcript null ở Part 5 không bị tính.
3. Cột `edited_at`, định nghĩa lại `_payload`, `_diff`, `_apply`, hàm sửa từ.
4. Hai action mới; `requireRole(['admin'])` trước khi đọc body.
5. Test: sửa tay → preview cũ bị `stale_preview`; nhập lại báo đúng từ bị ghi đè; gửi `word` trong `update-word` → 400.
6. Test nhập đề với cờ ẩn: response đúng cờ, `practice-hub` của học viên không có đề.

## Todo List
- [x] `import_exam` và function
- [x] RPC Cần kiểm tra
- [x] Sửa từ và cảnh báo ghi đè
- [x] Test và allow-list (phần xoá RPC cũ: dời, xem Overview)

## Success Criteria
- `test:import-atomicity`, `test:vocab-books`, `test:schema`, `verify:import-exam-web`, `verify:vocab-books-fn`, `verify:role-matrix` xanh.

## Risk Assessment
- Lấy nhầm bản `import_exam` cũ làm hỏng luật audio: bước 1 bắt buộc so diff.
- Thẻ học viên đã học giữ nghĩa cũ sau khi sửa từ. Đúng với quyết định của plan sổ từ; ghi chú trên giao diện.

## Security Considerations
- `correct_answer`, giải thích và transcript không rời DB qua RPC này. Bảng sổ từ vẫn deny-all.

## Next Steps
- Phase 5 và 6 chạy song song.
