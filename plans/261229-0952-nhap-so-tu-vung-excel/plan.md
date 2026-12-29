---
title: "Nhập sổ từ vựng dùng chung bằng Excel"
description: "Admin nhập sổ từ (ETS theo năm…) bằng Excel; học viên tự học và ôn trong /vocab, thẻ FSRS chỉ sinh khi học từ lần đầu."
status: in-progress
priority: P2
effort: 34h
branch: feat/so-tu-vung-dung-chung
tags: [feature, vocab, database, backend, frontend]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-29
---

# Nhập sổ từ vựng dùng chung bằng Excel

## Overview

Admin nhập một lần, mọi học viên dùng chung, chỉ đọc. Học viên mở sổ trong `/vocab`, học từ mới theo lượt 20 từ rồi
ôn theo lịch FSRS sẵn có. Đợt đầu: 7 sổ ETS (2020–2024, 2026, 2027), 2.003–3.211 từ mỗi sổ, 20.261 dòng.

Ngoài phạm vi: đục lỗ/trắc nghiệm từ, âm thanh phát âm, giáo viên tự nhập sổ, tra từ khi bấm vào chữ, tiến độ từ vựng ở trang giáo viên.

## Phases

| Phase | Name | Effort | Phụ thuộc | Status |
|-------|------|--------|-----------|--------|
| 1 | [Database](./phase-01-database.md) | 7h | — | Code xong, chờ deploy |
| 2 | [Function nhập sổ cho admin](./phase-02-function-nhap-so-admin.md) | 6h | 1 | Code xong, chờ deploy |
| 3 | [Function học từ cho học viên](./phase-03-function-hoc-tu-hoc-vien.md) | 7h | 1 | Code xong, chờ deploy |
| 4 | [Trang admin](./phase-04-trang-admin.md) | 5h | 2 | Code xong, chờ deploy |
| 5 | [Màn học viên](./phase-05-man-hoc-vien.md) | 6h | 3 | Code xong, chờ deploy |
| 6 | [Kiểm thử, tài liệu, deploy](./phase-06-kiem-thu-tai-lieu-deploy.md) | 3h | 4, 5 | Code và tài liệu xong, chờ deploy |

Sau phase 1, hai nhánh `2 → 4` và `3 → 5` không đụng file của nhau.

## Quyết định đã chốt

1. Sổ độc lập với đề: ẩn đề không ảnh hưởng sổ. Mỗi sổ có nút ẩn/hiện riêng; sổ mới nhập xong **hiện ngay**.
2. Một từ = một thẻ = một lịch ôn trên mọi sổ (giữ unique index hiện có). "Đã học" = thẻ có `reps > 0`, so theo chữ
   (`lower(btrim(word))`), nên học ở sổ này thì sổ khác cũng tính.
3. Thẻ chỉ sinh khi học viên chấm từ lần đầu, `source_kind = 'book'`, **không tính vào trần 1.000** (trần chỉ cho từ tự thêm).
4. Thẻ từ sổ không hiện ở tab "Từ vựng" và danh sách bộ, trừ khi học viên đã xếp nó vào bộ riêng (quyết định 10). Không bao giờ có trong file xuất (sổ ETS là nội dung hệ thống, chỉ admin nhập, không ai xuất ra Excel). "Ôn tất cả", trang chủ và Thống kê thì gồm cả hai loại.
5. Tự thêm một từ đang là thẻ sổ → thẻ đó thành từ tự thêm, giữ lịch ôn, từ đó tính vào trần.
6. Ẩn sổ: hết học mới, sổ biến khỏi danh sách; từ đã học vẫn ôn bình thường (nghĩa chép sẵn trên thẻ).
7. Nhập lại cùng tên sổ = cập nhật nội dung: thêm từ mới, sửa từ cũ, xoá từ không còn trong file. Thẻ học viên không đổi.
8. Xoá sổ được phép, có xác nhận; thẻ học viên đã học vẫn còn.
9. File Excel không lưu ở đâu. Tên sổ mặc định lấy từ tên file, sửa được trước khi nhập.
10. Học viên thêm được từ của sổ vào bộ riêng, kể cả từ chưa học. Vẫn là thẻ `book`: chỉ đọc, không tính trần, không xuất. Một từ nằm ở
    một bộ, thêm vào bộ khác = chuyển bộ, giữ lịch ôn. Gỡ khỏi bộ hoặc xoá bộ: từ đã học giữ tiến độ, từ chưa học thì bỏ thẻ.
    Ẩn sổ không gỡ từ đã nằm trong bộ riêng: vẫn ôn được, kể cả từ chưa học (học viên đã chủ động lấy về).

Chủ dự án đã đồng ý toàn bộ (2026-12-29); quyết định 10 theo yêu cầu bổ sung cùng ngày, chi tiết do người làm chọn.

## Dependencies

- Migration mới xếp sau `20261230090000_teacher_question_notes.sql` (chưa deploy) → deploy sổ ghi chú trước hoặc cùng đợt.
- File nhập: `~/Downloads/ETS-TOEIC-TU-VUNG/` (ngoài repo). **Không commit file, không chép câu ví dụ thật vào test hay tài liệu.**

## Đo thành công

- Nhập đủ 7 file trên prod, số từ mỗi sổ khớp file; nhập lại lần hai báo 0 thay đổi.
- Học 20 từ → 20 thẻ, tiến độ tăng đúng 20, trần từ tự thêm không đổi.
- `verify:all` xanh; TanStack Query, exceljs và ts-fsrs không lọt vào bundle học viên.

## Việc chủ dự án làm trên máy cá nhân

`supabase db push` (gồm cả `20270101090000_vocab_book_cards_in_decks.sql`) → deploy function `vocab-books`, `vocab`, `edit-exam` → `vercel --prod` → `verify:all:remote` → nhập 7 file ở `/admin/vocab-books`.
