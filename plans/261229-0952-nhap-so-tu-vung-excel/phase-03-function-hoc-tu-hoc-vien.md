---
phase: 3
title: "Function học từ cho học viên"
status: code-complete
effort: 7h
---

# Phase 3 — Function học từ cho học viên

## Context Links
- [Function vocab](../../supabase/functions/vocab/) · [home-stats.ts](../../supabase/functions/student-home/home-stats.ts)

## Overview
Thêm action đọc sổ và học từ mới vào `vocab`; sửa các chỗ đang giả định mọi thẻ đều do học viên tự thêm.

## Key Insights
- Giá trị thẻ mới trong DB trùng thẻ FSRS trống → tính `previews` cho từ chưa học mà không cần tạo hàng.
- `EXPORT_LIMIT = 1000` đúng chỉ vì trần thẻ = 1000; loại thẻ sổ khỏi xuất thì giả định đó còn đúng.
- RPC phase 1 đã có: `vocab_book_list`; `vocab_book_words_for` (dùng cho cả `book-words` lẫn `book-new`: lọc
  `level`/`part`/`tests_count`/`learned` và `order('position')` qua PostgREST); `vocab_book_due` cho lọc `due` theo sổ.
- Tra `detail` bằng `vocab_book_words.word_key` (`.in('word_key', …)`), vì `word` giữ nguyên hoa thường.
- Câu ví dụ dài nhất 301 ký tự, `context_sentence` tối đa 300 → phải cắt khi chép.

## Requirements
Action mới (`studentId` luôn từ `resolveIdentity`):

| Action | Vào | Ra |
|--------|-----|----|
| `book-list` | — | sổ đang hiện: tổng, đã học, đến hạn |
| `book-words` | `bookId`, lọc, `page` | 50 từ/trang + trạng thái |
| `book-new` | `bookId`, lọc | ≤ 20 từ chưa học, đủ chi tiết + `previews` |
| `book-learn` | `wordId`, `rating` | thẻ vừa tạo |
| `book-file` | `wordIds` (1–50), `deckId` | `filed`, `deckName`: xếp từ của sổ vào bộ riêng |

`book-learn`, đồng hồ server:
1. Đọc từ, sổ ẩn hoặc không có → 404 `book_not_found`.
2. Chưa có thẻ → insert thẻ `book` với kết quả FSRS của lần chấm đầu (`reps = 1`), chép nghĩa và câu ví dụ (cắt 300).
3. Đã có thẻ `reps = 0` (từ tự thêm chưa ôn) → update kèm `.eq('reps', 0)`, giữ nguyên nghĩa và bộ của học viên.
4. Đã học rồi, hoặc hai request đua nhau → 409 `review_conflict`, không chấm hai lần.
5. Ghi `vocab_review_events` như `review`, để tính chuỗi ngày.

Action cũ cần sửa:
- `due`: thêm lọc `book` (so theo từ, sổ phải đang hiện); trả thêm `detail` từ một sổ đang hiện nếu có. Lọc bộ "Chưa phân loại" loại thẻ sổ.
- `export`, `exam-counts`: loại `source_kind = 'book'`. `list`, `deck-list`: chỉ tính thẻ sổ đã xếp vào bộ.
- `create`: gặp thẻ `book` cùng từ → đổi thành từ tự thêm với nghĩa/nguồn học viên nhập, giữ cột FSRS; đủ trần → `card_cap_reached`.
- **Sổ ETS là nội dung hệ thống, không xuất ra Excel được** (người dùng chốt 2026-12-29): `create` để trống nghĩa/câu
  thì thẻ cũng trống, không giữ bản chép từ sổ.
- `update`, `delete`: thẻ `book` → 404 (chỉ đọc), trừ `update` chỉ đổi `deckId` (chuyển bộ, `null` = gỡ khỏi bộ).
- `stats`, `student-home`: giữ đếm mọi thẻ; ghi rõ bằng test.

## Architecture
File mới `book-read-action.ts`, `book-learn-action.ts`, `vocab-book-filter.ts`. Phần ghi nhật ký ôn tách khỏi `review-action.ts` để dùng chung.

## Related Code Files
- Tạo: ba file trên, `scripts/verify-vocab-book-study-fn.ts`
- Sửa: `supabase/functions/vocab/{index,due-action,review-action,create-action,update-action,delete-action,deck-list-action,vocab-list-filter,vocab-deck-access,vocab-card-row}.ts`,
  `scripts/lib/vocab-fixtures.ts`, `scripts/verify-{vocab-fn,vocab-deck-fn,vocab-review-fn,action-contract,row-cap}.ts`

## Implementation Steps
1. Loại thẻ sổ ở các action cũ + test hồi quy trước.
2. Action đọc sổ, rồi `book-learn` với đủ 5 nhánh.
3. Lọc `due` theo sổ và `detail`.
4. Test: gửi `book-learn` hai lần song song → đúng một thẻ, một lần chấm.

## Todo
- [x] Action cũ  - [x] Đọc sổ  - [x] `book-learn`  - [x] `due` theo sổ  - [x] Test đua

## Success Criteria
- Test vocab cũ vẫn xanh; học viên A không thấy tiến độ của B; sổ ẩn chặn học mới nhưng `due` không lọc vẫn trả từ đã học.

## Risks
- Từ trong `due` tra `detail` theo chữ, tối đa 50 từ một lần → một câu truy vấn, không lặp từng thẻ.

## Security
`vocab` vẫn không đọc `questions`/`question_groups`. Nội dung sổ chỉ ra khỏi server qua phiên học viên đã đăng nhập.

## Next Steps
Phase 5.
