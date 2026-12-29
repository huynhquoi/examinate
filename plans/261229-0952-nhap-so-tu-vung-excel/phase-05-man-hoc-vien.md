---
phase: 5
title: "Màn học viên"
status: code-complete
effort: 6h
---

# Phase 5 — Màn học viên trong `/vocab`

## Context Links
- [vocab-layout.tsx](../../src/routes/vocab-layout.tsx) · [vocab-review.tsx](../../src/routes/vocab-review.tsx) · [explanation-blocks.tsx](../../src/features/result/components/explanation-blocks.tsx)

## Overview
Tab "Sổ có sẵn", trang một sổ, lượt học 20 từ mới, và mặt sau thẻ đầy đủ hơn.

## Requirements
| Route | Nội dung |
|-------|----------|
| `/vocab/books` | thẻ từng sổ: tên, thanh tiến độ "đã học 120/3.211", số từ đến hạn |
| `/vocab/books/:bookId` | tiến độ, nút "Học từ mới" và "Ôn N từ đến hạn", bộ lọc, danh sách từ 50/trang |
| `/vocab/books/:bookId/learn` | lượt ≤ 20 từ |
| `/vocab/review?book=` | ôn từ đến hạn của sổ |

- Bộ lọc: cấp độ (chọn nhiều), Part, "Từ hay gặp" (≥ 2 đề, ≥ 5 đề), ô tìm. Nằm trên URL nên F5/Back không mất, và áp luôn cho "Học từ mới".
  Sổ không có dữ liệu cho một bộ lọc thì ẩn bộ lọc đó.
- Lượt học: mặt trước là từ + phiên âm; lật ra nghĩa, ví dụ + dịch, cụm từ, đồng/trái nghĩa, họ từ, mẹo. Chấm 4 mức, phím Space/1–4 như
  màn ôn. Mỗi lần chấm lưu ngay, nên thoát giữa chừng không mất gì và không cần hỏi xác nhận.
- Lật thẻ: bấm vào thẻ là lật (hiệu ứng 3D), bấm lại thì quay về; không có nút "Lật thẻ" hiện trên màn. Dùng chung cho màn ôn cũ.
- Hết lượt: số từ vừa học, "Học tiếp 20 từ" hoặc "Về sổ".
- "Thêm vào bộ" (`book-file`) ở trang sổ (chọn nhiều từ) và ở mặt sau thẻ lúc học; từ đang ở bộ nào thì hiện tên bộ đó (`deckId`).
- Tab "Từ vựng": thẻ sổ trong bộ có nhãn "Từ sổ có sẵn", không có nút sửa/xoá, chỉ có "Chuyển bộ" và "Gỡ khỏi bộ" (`update` với `deckId`).
  `VocabSourceKind` thêm `'book'`. Câu xác nhận xoá bộ ở `vocab.tsx` phải nói rõ từ của sổ không về "Chưa phân loại".
- Nút xuất Excel: bộ chỉ có từ của sổ thì tắt nút, kèm câu giải thích (nếu không sẽ ra file rỗng).
- Mất mạng khi chấm: giữ nguyên thẻ, cho thử lại. `review_conflict`: bỏ qua thẻ, sang thẻ kế.
- Trạng thái riêng cho: chưa có sổ nào, học hết sổ, lọc không ra từ, sổ vừa bị ẩn.

## Architecture
`features/vocab-books/` (React state, **không TanStack Query**). Tách phần lật thẻ + phím tắt + chấm điểm của `vocab-review.tsx` thành component dùng
chung cho hai màn. Mặt sau tái dùng khối hiển thị từ của `explanation-blocks.tsx` qua kiểu `VocabEntry`.

## Related Code Files
- Tạo: `src/features/vocab-books/*`, `src/routes/vocab-{books,book-detail,book-learn}.tsx`
- Sửa: `src/App.tsx`, `vocab-layout.tsx` (tab sáng theo tiền tố `/vocab/books`, tải lại số liệu sau khi học), `vocab-review.tsx`,
  `use-vocab-review-session.ts`, `flashcard.tsx`, `src/routes/student-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`
- `vocab.tsx` đã 201 dòng: chỉ sửa câu xác nhận xoá bộ, phần mới đặt ở component riêng.

## Implementation Steps
1. API + kiểu dữ liệu + danh sách sổ.
2. Trang một sổ, bộ lọc trên URL, phân trang.
3. Tách component ôn dùng chung, kiểm lại màn ôn cũ, rồi dựng lượt học mới.
4. Ôn theo sổ, breadcrumb.
5. Chạy tay ở màn máy tính và 375px.

## Todo
- [x] Danh sách sổ  - [x] Trang sổ  - [x] Lượt học  - [x] Ôn theo sổ  - [x] Điện thoại

## Success Criteria
- Học 20 từ → tiến độ +20, từ đó mang trạng thái "đang học" ở mọi sổ khác có nó; màn ôn cũ không đổi hành vi.
- `verify:student-bundle`, `verify:breadcrumbs` xanh.

## Risks
- Học nhiều từ mới một ngày thì vài hôm sau dồn bài ôn → màn hết lượt hiện số từ đang đến hạn; không áp trần cứng.

## Security
Nội dung sổ hiện dưới dạng chữ, không `dangerouslySetInnerHTML`.

## Next Steps
Phase 6.
