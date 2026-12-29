---
phase: 1
title: "Database"
status: completed
effort: 7h
---

# Phase 1 — Database

## Context Links
- [Sổ từ gốc](../../supabase/migrations/20261216090000_vocab_cards.sql) · [Thống kê](../../supabase/migrations/20261224150000_vocab_stats.sql)
- Mẫu RPC ghi một transaction: [apply_exam_content_update](../../supabase/migrations/20261223090000_apply_exam_content_update.sql)

## Overview
Hai bảng mới cho sổ dùng chung, mở `vocab_cards` cho thẻ từ sổ, và các RPC để không phải kéo hàng nghìn dòng qua PostgREST.

## Key Insights
- PostgREST cắt ở 1000 dòng, sổ có tới 3.200 từ → đếm, lọc, phân trang đều làm trong SQL.
- `vocab_enforce_student_cap()` đếm MỌI hàng; để nguyên thì học viên học 1.000 từ trong sổ là không tự thêm được từ nào.
- `vocab_deck_summary` gom `deck_id is null` thành "Chưa phân loại" → thẻ sổ sẽ lọt vào nếu không loại.

## Requirements / Architecture
Migration `supabase/migrations/20261231090000_vocab_books.sql`.

```
vocab_books       id, name (1–80, unique lower(btrim(name))), is_hidden default false,
                  word_count, created_by → auth.users (set null), created_at, updated_at
vocab_book_words  id, book_id (cascade), position int, word (1–60), pos, level (A1–C2 | null), ipa_us, ipa_uk,
                  meaning (1–300), example, example_vi, collocations, synonyms, antonyms, family, tip,
                  tests_count int ≥ 1 | null, tests text, part 1–7 | null, question_no 1–200 | null
                  unique (book_id, lower(btrim(word))); index (book_id, position); index (lower(btrim(word)))
```
Các cột chữ dài có CHECK ≤ 500 ký tự (dài nhất đo được: 318).

`vocab_cards`: thêm `'book'` vào CHECK `source_kind`; CHECK nguồn áp cho cả `book` (không exam/group/question) và thẻ sổ có `deck_id` null.

Trần: hàm riêng cho thẻ, chỉ đếm `source_kind <> 'book'`; trigger `before insert or update of source_kind`, bỏ qua khi
hàng mới là `book`, và khi update mà hàng cũ vốn đã không phải `book`. Trần 50 bộ giữ hàm cũ.

RPC (chỉ `service_role`, `set search_path = ''`, revoke `public, anon, authenticated`):

| RPC | Việc |
|-----|------|
| `vocab_book_diff(p_name, p_words jsonb)` | đếm thêm/sửa/xoá/giữ nguyên + mẫu 20 từ mỗi loại; không ghi |
| `vocab_book_apply(p_name, p_words jsonb, p_user)` | khoá theo tên sổ, upsert theo từ, xoá từ vắng mặt, cập nhật `word_count`; một transaction; trả cùng bộ đếm |
| `vocab_book_list(p_student)` | sổ đang hiện + tổng, đã học, đến hạn |
| `vocab_book_words_for(p_student, p_book)` | mọi từ của sổ + `learned`, `due`; nơi gọi tự lọc, sắp, phân trang qua PostgREST |
| `vocab_book_due(p_student, p_book)` | thẻ đến hạn thuộc sổ (`setof vocab_cards`) |

Một hàm đọc từ thay cho hai hàm `page` và `new` trong bản nháp: bộ lọc nằm ở PostgREST, không phải truyền tham số.
Cột sinh sẵn `word_key` = `lower(btrim(word))` để tra chi tiết từ bằng `.in('word_key', …)`.
Chưa học = không có thẻ, hoặc thẻ có `reps = 0`. Đổi vị trí từ trong file không tính là "sửa".

## Related Code Files
- Tạo: migration trên, `supabase/tests/vocab-books.sql`
- Sửa: `supabase/tests/{schema-invariants,vocab-cards}.sql`, `package.json` (`test:vocab-books`, `:remote`)

## Implementation Steps
1. Bảng, CHECK, index, RLS bật không policy, grant chỉ `service_role`.
2. Nới `vocab_cards`, tách hàm trần, tạo lại trigger, giữ khoá hàng `students` như cũ.
3. `vocab_deck_summary` loại thẻ `book`.
4. Năm RPC. `diff` và `apply` dùng chung một câu so sánh để số xem trước luôn khớp số ghi.
5. SQL test: trần (1.000 từ tự thêm + thẻ sổ vẫn thêm được; đổi `book` → `manual` khi đã đủ 1.000 → chặn), nhập lại
   không đổi thẻ, xoá sổ giữ thẻ, tiến độ chéo sổ, sổ ẩn, quyền anon/authenticated.
6. `explain analyze` năm RPC với 7 sổ × 3.000 từ giả và 1 học viên có 5.000 thẻ.

## Todo
- [x] Migration  - [x] SQL test  - [x] Cập nhật schema-invariants  - [x] Đo tốc độ

## Success Criteria
- `test:vocab`, `test:vocab-stats`, `test:schema`, `test:vocab-books` xanh; RPC đọc < 100 ms, `apply` 3.200 từ < 5 s ở local.
- Đo ngày 2026-12-29 (local, 7 file thật, 5.000 thẻ, đã rollback): đọc 2–6 ms, `apply` 40–95 ms.

## Risks
- `apply` chạm giới hạn thời gian câu lệnh trên remote (payload khoảng 1–3 MB) → một câu `insert … on conflict` theo tập,
  không lặp từng dòng, `where … is distinct from …` để chỉ ghi dòng đổi.

## Security
Deny-all cho client. Tên bảng thêm vào danh sách kiểm của `schema-invariants` và `verify:rls`.

## Next Steps
Phase 2 và 3 chạy song song.
