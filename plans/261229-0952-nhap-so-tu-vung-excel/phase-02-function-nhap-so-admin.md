---
phase: 2
title: "Function nhập sổ cho admin"
status: code-complete
effort: 6h
---

# Phase 2 — Function nhập sổ cho admin

## Context Links
- Mẫu xem trước/ghi: [edit-exam](../../supabase/functions/edit-exam/) (`xlsx-update-*.ts`) · [parse-exam-xlsx.ts](../../supabase/functions/_shared/parse-exam-xlsx.ts) · [require-role.ts](../../supabase/functions/_shared/require-role.ts)

## Overview
Edge Function mới `vocab-books`, chỉ admin: đọc Excel, báo lỗi kèm số dòng, xem trước, ghi, ẩn/hiện, đổi tên, xoá.

## Key Insights
- Tái dùng `MAX_XLSX_BYTES` (5 MB; file thật ≤ 800 KB) và `stripXlsxComments` trước khi `ExcelJS.load`.
- Đọc file ETS 2024 (3.211 từ) tốn khoảng 300 ms CPU trên máy này, chưa đo trên Edge Function.

- Chuẩn hoá từ bằng `normalizeVocabWord` TRƯỚC khi gọi cả diff lẫn apply. `word_key` chỉ cắt dấu cách ASCII, bỏ bước này thì
  từ có NBSP/hai dấu cách/dấu chấm cuối sẽ không khớp thẻ học viên tự thêm. Báo từ trùng kèm số dòng SAU khi chuẩn hoá;
  RPC chỉ là lưới cuối (`BOOK_DUPLICATE_WORD`).

## Requirements
Mọi action qua `requireRole(req, ['admin'])` TRƯỚC khi đọc body.

| Action | Vào | Ra |
|--------|-----|----|
| `list` | — | mọi sổ, kể cả ẩn |
| `preview` | form-data: file, `name` | số thêm/sửa/xoá/giữ + mẫu + `fileHash`, hoặc danh sách lỗi |
| `apply` | file, `name`, `fileHash` | số đã ghi; hash lệch → 409 `stale_preview` |
| `set-hidden` | `bookId, isHidden` | sổ |
| `rename` | `bookId, name` | sổ; trùng tên → 409 `duplicate_book` |
| `delete` | `bookId` | ok |

`fileHash` tính trên nội dung đã đọc, tên sổ và trạng thái hiện tại của sổ, để `apply` đúng thứ đã xem.

Kiểm tra file:
- Tìm cột theo TIÊU ĐỀ, không theo vị trí. Bắt buộc `Từ`, `Nghĩa`; 15 cột còn lại tuỳ chọn (để sau này nhập sổ không phải ETS).
- Từ trống, dài > 60, hoặc trùng trong file (không phân biệt hoa thường) → lỗi, nêu cả hai số dòng.
- Cấp độ ngoài A1–C2, Part ngoài 1–7, Câu ngoài 1–200, "Số đề gặp" không phải số nguyên dương, ô quá dài → lỗi.
- Một lỗi là không ghi gì. Trả tối đa 80 lỗi + tổng số. Trần 6.000 từ/sổ.

## Architecture
`index.ts` (map action) → `parse-vocab-book.ts` (Excel → dòng) → `validate-vocab-book.ts` (thuần, test được offline) → RPC `diff`/`apply`.

## Related Code Files
- Tạo: `supabase/functions/vocab-books/{index,import-action,manage-action,parse-vocab-book,validate-vocab-book}.ts`,
  `scripts/verify-vocab-book-parse.ts` (offline), `scripts/verify-vocab-books-fn.ts`
- Sửa: `supabase/config.toml` nếu cần khai báo function, `scripts/verify-{action-contract,role-matrix}.ts`

## Implementation Steps
1. Parser + validator + test offline bằng workbook sinh trong code (từ bịa).
2. `preview`/`apply`, rồi các action quản lý.
3. Test function: 3 role, file hỏng, nhập lần hai = 0 thay đổi, `stale_preview`.
4. Chạy tay 7 file thật ở local, so số từ với kế hoạch; không ghi nội dung vào log hay repo.

## Todo
- [x] Parser/validator  - [x] Action  - [x] Ma trận quyền  - [x] 7 file thật ở local (mỗi lần gọi < 1 giây)
- [ ] Deploy; xem CPU của function trên remote khi nhập file lớn nhất (3.211 từ)

## Success Criteria
- 7 file qua sạch lỗi, số từ khớp: 3038, 2003, 2955, 3112, 3211, 3011, 2931.
- Teacher, student, admin bị vô hiệu → 403.

## Risks
- Vượt giới hạn CPU của Edge Function trên remote → phương án lùi: trình duyệt admin đọc Excel (chunk `/admin`, exceljs nạp
  động), gửi JSON; validator và RPC phía server giữ nguyên.

## Security
Lỗi trả về trích tối đa 40 ký tự ô sai. Nội dung ô luôn là chữ thuần, không dựng HTML. Không log nội dung file.

## Next Steps
Phase 4.
