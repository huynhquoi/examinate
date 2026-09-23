# Phase 06 — Nâng sàn cỡ chữ nhỏ nhất toàn app lên 14px

## Context Links

- [plan.md](./plan.md)
- CSS gốc: `/Users/huynh.van.quoi/Documents/examinate/src/index.css` (không khai báo `font-size`
  nào cho `html`/`body` — mặc định trình duyệt 16px, giữ nguyên)
- Plan song song (KHÔNG blocking, chỉ tham khảo): `plans/260818-1120-ui-pastel-redesign/` — cũng
  sửa `index.css`/toàn bộ 59 file `.tsx`, nhưng thuần đổi màu/viền/bo góc, không đụng cỡ chữ

## Ghi chú đảo có chủ đích (2026-09-23)

Phase này từng nâng sàn cỡ chữ nhỏ nhất toàn app từ `text-xs` (12px) lên `text-sm` (14px), áp
dụng cơ học cho mọi file kể cả UI thi thật. **Quyết định đó bị đảo ngược một phần** bởi
[plan "Thang cỡ chữ + dark mode + khung trang mới"](../260923-1336-typography-shell-dark-mode/plan.md),
phase 01: `body` toàn app tụt về `text-sm` (14px) làm nền, và một danh sách ứng viên được chọn
tay (không phải sweep cơ học như phase này) hạ xuống lại `text-xs` (12px) cho đúng vai trò
note/badge/meta — sau khi qua cổng duyệt user, xem
[`typography-12px-candidates.md`](../260923-1336-typography-shell-dark-mode/typography-12px-candidates.md).
Đây KHÔNG phải phát hiện phase này sai — đảo lại có chủ đích vì nhu cầu phân cấp thị giác đã
đổi, không phải sửa lỗi. Không sửa lại nội dung phía dưới của phase này để giữ đúng lịch sử
quyết định tại thời điểm nó được viết.

## Overview

- **Priority:** P3 (thấp nhất trong plan — không liên quan chức năng dashboard/lịch sử, gộp vào
  đây theo yêu cầu người dùng để chạy chung 1 lượt `/tkm:takumi`)
- **Status:** Pending
- **Effort:** 1.5h
- **Mô tả:** Đổi mọi `text-xs` (12px) thành `text-sm` (14px) trong toàn bộ `src/**/*.tsx` — **áp
  dụng tất cả, không loại trừ khu vực nào** (kể cả `features/exam/` và `features/result/`, UI thi
  thật — quyết định của người dùng, chấp nhận rủi ro layout, để `reviewer`/red-team soát sau). Root
  `html`/`body` giữ nguyên 16px — đây là nâng SÀN chữ nhỏ nhất, không phải đổi cỡ chữ gốc.

## Key Insights

- **KHÔNG liên quan 5 phase còn lại của plan này.** Không chung file bắt buộc, không chung logic.
  Gộp vào plan này thuần vì người dùng muốn thực hiện trong cùng một lượt implement.
- **159 chỗ dùng `text-xs` trong 59 file** (đếm bằng `grep -rn "text-xs" src --include="*.tsx"` lúc
  lên plan — implementer đếm lại lúc bắt tay vào, số có thể đã đổi vì Phase 3/4 tạo file mới).
  Phân bố: `features/teacher` 24 file, `routes` 10, `features/result` 7, `features/practice` 7,
  `features/exam` 6, `components` 4, `features/dictation` 1.
- **Thay thế CƠ HỌC (`text-xs` → `text-sm`), không phải rà từng chỗ đánh giá "có nên tăng
  không".** Người dùng đã chốt: áp dụng tất cả, không loại trừ — kể cả UI thi thật
  (`features/exam/`, `features/result/`). Bù lại: **một vài component có CẢ `text-xs` VÀ `text-sm`
  trong cùng file** để phân biệt 2 cấp độ (vd. nhãn chính vs phụ) — thay cơ học sẽ làm 2 cấp độ đó
  **trở thành 1**, mất phân cấp thị giác. Đây là hệ quả đã được người dùng chấp nhận trước, nhưng
  PHẢI liệt kê rõ những file có tình huống này để `reviewer` biết chỗ cần nhìn kỹ hơn (xem bước 3).
- **Phase này chạy SAU Phase 3 và Phase 4** (`blockedBy: [3, 4]`) — hai phase đó TẠO file `.tsx`
  mới (bảng, thẻ số, tab). Quét trước khi 2 phase đó xong sẽ bỏ sót `text-xs` trong các file mới.
  Chạy sau cùng bảo đảm quét đúng trạng thái cuối.
- **KHÔNG đụng `index.css`, KHÔNG đụng root `font-size`.** Đây là đổi utility class Tailwind ở từng
  chỗ dùng, không phải đổi design token toàn cục — giữ đúng phạm vi "nâng sàn", không phải "đổi cỡ
  chữ gốc của app" (root vẫn 16px, `text-base`/`text-sm`/`text-lg` Tailwind mặc định không đổi).
- **Không đụng `verify-exam-theme-isolation.ts` / cơ chế cô lập `.theme-exam-neutral`** (thuộc plan
  `ui-pastel-redesign`) — thay đổi ở đây thuần là class chữ, không chạm biến màu/token nào cơ chế
  đó theo dõi.

## Requirements

**Functional**
- Mọi `text-xs` trong `src/**/*.tsx` đổi thành `text-sm`, kể cả khi đứng sau prefix biến thể
  (`hover:text-xs`, `md:text-xs`, `dark:text-xs`...) → đổi thành `hover:text-sm`, `md:text-sm`,
  `dark:text-sm` tương ứng — giữ nguyên prefix, chỉ đổi cỡ.
- Không đổi bất kỳ class nào khác (màu, khoảng cách, font-weight) trong cùng attribute.
- Không đổi `text-xs`/`text-sm` xuất hiện trong comment hoặc chuỗi không phải className (nếu có —
  hiếm, nhưng kiểm bằng mắt ở diff trước khi commit).

**Non-functional**
- Diff chỉ đổi đúng token `text-xs`→`text-sm`, không kèm reformat/reindent các dòng xung quanh.
- `typecheck` + `lint` sạch sau khi đổi (thay class không đổi kiểu, nhưng vẫn chạy đủ theo dev-rules).

## Architecture

```
grep -rl "text-xs" src --include="*.tsx"
   → với mỗi file: thay TOÀN BỘ occurrence \btext-xs\b → text-sm (word-boundary, giữ prefix biến thể)
   → KHÔNG đụng index.css / tailwind tokens / root font-size
   → diff review: file nào có CẢ text-xs VÀ text-sm trước khi đổi → đánh dấu cho reviewer (Bước 3)
```

## Related Code Files

**Modify (sweep toàn bộ, không enumerate từng file — dùng lệnh ở Implementation Steps)**
- Mọi file khớp `grep -rl "text-xs" src --include="*.tsx"` tại thời điểm bắt đầu phase này.

**KHÔNG chạm**
- `/Users/huynh.van.quoi/Documents/examinate/src/index.css` — không có `font-size` gốc nào để sửa.
- `tailwind` config token (`--font-*`, `text-*` scale mặc định) — chỉ đổi nơi DÙNG, không đổi định
  nghĩa `text-xs`/`text-sm` là bao nhiêu px.
- Bất kỳ file `.ts`/logic nào — đây là thay đổi thuần className.

## Implementation Steps

1. `grep -rln "text-xs" src --include="*.tsx" > /tmp/text-xs-files.txt` (hoặc tương đương) để có
   danh sách chốt tại thời điểm bắt đầu — đối chiếu với con số 159/59 ở Key Insights, ghi nhận nếu
   lệch (Phase 3/4 có thể đã thêm file mới dùng `text-xs`).
2. Với từng file: thay mọi occurrence `text-xs` (kể cả có prefix biến thể) thành `text-sm`. Dùng
   sed/regex theo TOKEN (biên từ, không thay nhầm một phần của token khác — dù trong Tailwind
   không có token nào chứa `text-xs` như substring nên rủi ro này gần như bằng 0, vẫn nên `git diff`
   soát bằng mắt sau khi chạy).
3. **Trước khi commit**, chạy `grep -l "text-xs" $(cat /tmp/text-xs-files.txt) ... ` kiểu đảo để
   tìm file nào TRƯỚC KHI đổi có cả `text-xs` VÀ `text-sm` trong cùng file (2 cấp độ cỡ chữ cố ý).
   Liệt kê các file đó vào phần "Bàn giao cho reviewer" ở Todo — đây là nơi rủi ro mất phân cấp thị
   giác cao nhất, cần `reviewer` nhìn kỹ diff của đúng những file này trước khi duyệt.
4. `git diff --stat` xác nhận: chỉ các file có `text-xs` bị đổi, không file nào khác bị chạm.
5. `npm run typecheck && npm run lint`.
6. Build dev server, xem bằng mắt ở 3 nơi đại diện có rủi ro layout cao nhất (chữ 14px chiếm nhiều
   chỗ hơn 12px, dễ tràn ở khu vực hẹp): header lúc đang thi (`ExamHeader`/`ListeningHeader` —
   `features/exam/`), badge/pill trong bảng GV (`features/teacher/`), sidebar học sinh ở trạng
   thái thu gọn. Thử ở bề rộng 375px.
7. Nếu phát hiện tràn/vỡ dòng ở bước 6: đây KHÔNG phải lý do loại trừ file đó khỏi sweep (người
   dùng đã chốt áp dụng tất cả) — ghi lại vị trí cụ thể vào Todo/báo cáo cho `reviewer`, để quyết
   định sửa layout riêng (padding/wrap) ở một thay đổi khác, tách khỏi việc đổi cỡ chữ.

## Todo List

- [x] Liệt kê danh sách file có `text-xs` tại thời điểm bắt đầu (đối chiếu 159/59)
- [x] Thay `text-xs` → `text-sm` (giữ prefix biến thể) trên toàn bộ danh sách
- [x] Danh sách file có CẢ `text-xs` và `text-sm` trước khi đổi — bàn giao rõ cho `reviewer`
- [x] `git diff --stat` xác nhận không chạm file ngoài danh sách
- [x] `typecheck` + `lint` sạch
- [x] Xem bằng mắt ở 375px: header lúc thi, badge bảng GV, sidebar thu gọn
- [x] Ghi lại mọi chỗ tràn/vỡ dòng phát hiện được (không tự sửa layout ở phase này)

## Success Criteria

- Không còn `text-xs` nào trong `src/**/*.tsx` (trừ trường hợp cố ý giữ lại — phải có lý do ghi
  rõ, không phải sót).
- `typecheck` + `lint` sạch.
- Không file nào ngoài danh sách gốc bị chạm (diff sạch, đúng phạm vi).
- Danh sách file "2 cấp độ cỡ chữ bị gộp thành 1" đã bàn giao cho reviewer, kèm số dòng cụ thể.
- Không tràn/vỡ dòng NGHIÊM TRỌNG ở 3 khu vực thử tay (nếu có, đã ghi lại — không chặn merge phase
  này, vì người dùng đã chốt chấp nhận rủi ro, chỉ cần minh bạch cho bước review).

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Mất phân cấp thị giác ở file có cả `text-xs` và `text-sm` cố ý khác nhau | Cao (đã biết trước, người dùng chấp nhận) | Thấp — thẩm mỹ, không phải lỗi chức năng | Liệt kê rõ danh sách file này cho reviewer (bước 3) |
| Tràn/vỡ dòng ở khu vực hẹp (header thi, badge, sidebar thu gọn) | Trung bình | Thấp-Trung bình — khó chịu thị giác, không mất dữ liệu/bảo mật | Thử tay ở 375px (bước 6), ghi lại không tự sửa lan sang layout |
| Thay nhầm ngoài phạm vi (chạm file/logic không liên quan) | Thấp | Trung bình | `git diff --stat` đối chiếu danh sách gốc (bước 4) |
| Con số 159/59 lệch lúc thực thi vì Phase 3/4 đã thêm file mới | Cao (dự kiến) | Thấp | Bước 1 tự đếm lại, không dùng số cũ làm chân lý |

**Rollback:** revert commit của phase — thuần đổi className, không migration/dữ liệu, không cascade.

## Security Considerations

- Không có bề mặt bảo mật nào bị chạm — thuần đổi class Tailwind hiển thị. Không đụng NEVER #1/#2/
  #8, không đụng logic gate nào.
- Không đụng `verify-exam-theme-isolation.ts` hay biến màu `.theme-exam-neutral` (khác phạm vi với
  plan `ui-pastel-redesign`) — an toàn với cơ chế đóng băng `/t/:token` vì không đổi màu/token, chỉ
  đổi cỡ chữ chạy chung cho mọi theme.

## Next Steps

- **Cần trước:** Phase 3 + Phase 4 (để quét đúng cả file mới tạo).
- **Bàn giao cho reviewer:** danh sách file "2 cấp độ cỡ chữ bị gộp" + danh sách vị trí tràn/vỡ
  dòng phát hiện ở bước 6-7.
- Không thuộc phạm vi phase này: sửa layout ở những chỗ phát hiện tràn dòng — đó là thay đổi khác,
  tách riêng nếu người dùng quyết định cần sửa.
