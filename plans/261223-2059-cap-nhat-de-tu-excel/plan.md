---
title: "Cập nhật nội dung đề từ Excel"
description: "GV chọn file .xlsx cùng mẫu nhập đề ở trang sửa đề; server khớp cấu trúc, tính diff, chặn nhầm đề, cho xem trước rồi ghi đè nội dung trong MỘT transaction, không đụng lượt làm của học viên."
status: in-progress
priority: P2
effort: 14h
branch: feat/xlsx-content-update
tags: [feature, frontend, backend, database]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-23
---

# Cập nhật nội dung đề từ Excel

## Overview

Việc trước mắt: nạp giải thích đã làm giàu (dịch + từ vựng, ~435K ký tự/đề) vào các đề ETS 2022/2023/2026 ĐÃ nhập và
ĐÃ có học viên làm. Xoá rồi nhập lại thì mất lịch sử. Về sau dùng lại để sửa typo hàng loạt.
Quyết định đã chốt với user, KHÔNG mở lại: (D1) cùng mẫu Groups + Questions, bỏ qua cột media; (D2) khớp câu theo
`question_no`, nhóm theo `(part, order)`, lệch cấu trúc thì từ chối kèm số dòng Excel; (D3) ghi đè mọi trường trang sửa đề
đã sửa được; (D4) xem trước, kèm cảnh báo riêng khi đổi đáp án hoặc transcript; (D5) chặn cứng khi nạp nhầm file của đề
khác; (D6) ghi trong một transaction qua RPC chỉ `service_role`, có cổng sở hữu đề.
Luật: [CLAUDE.md](../../CLAUDE.md) §2 (NEVER #1, #2, #4), §5, §8, §11. Mỗi file < 200 dòng, kebab-case, comment tiếng Anh
một dòng. Repo PUBLIC: fixture chỉ dùng chữ giả, không nội dung ETS thật.

## Trục chung

1. **Code khác với D1, nên phải chỉnh:** trang nhập đề KHÔNG parse trong trình duyệt. `exceljs` chỉ là devDependency.
   Hiện file được gửi lên `import-exam?action=read` và parse bằng Deno. Tính năng mới làm y như vậy: client gửi FILE, server
   parse bằng chính `parseWorkbook` + `validateExam`.
2. **Server là nguồn sự thật duy nhất:** preview và apply chạy CHUNG một pipeline (parse → validate → khớp cấu trúc → diff
   → chặn nhầm đề). Client không gửi nội dung đã parse và không tự kiểm cấu trúc.
3. **Kích thước:** file xlsx đã làm giàu chỉ ~180 KB (đo ETS 2027), còn bản JSON tương đương ~1 MB. Gửi file nên tránh
   được hẳn chuyện giới hạn body. RPC chỉ nhận những hàng THỰC SỰ đổi.
4. **`diffHash`:** SHA-256 của các hàng sẽ ghi, kèm giá trị cũ. Lúc apply, server tính lại; lệch thì trả 409, nên GV luôn
   ghi đúng thứ mình đã xem trước.
5. **Chặn nhầm đề:** quá 10% số ô nội dung tiếng Anh khác thì chặn cứng. Đã đo trên 21 cặp đề ETS khác nhau: luôn khác
   ≥ 99%.
6. RPC `apply_exam_content_update(jsonb)` chỉ UPDATE các cột nội dung. Không chấm lại. Không đụng
   attempts/answers/dictation/vocab, `dictation_template` hay media.
7. Local không `db:reset` (dùng `npx supabase migration up`). Thao tác remote là lệnh để user chạy trên máy cá nhân.

## Phases

| Phase | Effort | Phụ thuộc | Status |
|---|---|---|---|
| [01 RPC ghi nội dung + test SQL](phase-01-rpc-ghi-noi-dung.md) | 2h | — | Done (test:xlsx-update 29/29, test:schema xanh sau fix) |
| [02 Server: khớp, diff, chặn nhầm đề, action](phase-02-server-khop-diff-chan-nham-de.md) | 6.5h | 01 | Done (deno check/lint sạch, verify:all local xanh sau fix) |
| [03 UI trang sửa đề](phase-03-ui-trang-sua-de.md) | 4h | 02 (hợp đồng) | Done (checklist tay 1–12 đạt sau fix) |
| [04 Docs, QA tay, runbook](phase-04-docs-qa-runbook.md) | 1.5h | 03 | In progress (docs + checklist + verify:all xong; chờ PR/merge và việc user) |

## Dependencies

- Chạy nối tiếp 01 → 02 → 03 → 04. Phase 01 và 02 cùng sửa `package.json` nên không được chạy song song. Phase 03 không
  chung file nào với 02: có thể code UI ngay khi hợp đồng ở phase 02 được chốt, nhưng test tay cần 02 xong.
- Không plan mở nào chạm `edit-exam`/`import-exam`/`scripts/lib/exam-import` → `blockedBy: []`. Deploy: `db push` →
  function → frontend (runbook phase 04).

## Test matrix

| Tầng | Chứng minh gì | Lệnh |
|---|---|---|
| Unit (offline, CI) | khớp/diff/guard/hash/cảnh báo, validator bỏ qua media | `verify:xlsx-update-logic`, `verify:exam-validator` |
| SQL | cổng chủ đề, all-or-nothing, chỉ ghi cột nội dung, attempts nguyên vẹn, quyền | `test:xlsx-update` (+`:remote`) |
| E2E function | 401/403/413, preview, apply, 409, 422, payload ~1 MB, lượt cũ y nguyên | `verify:edit-exam-xlsx` |
| Regression | refactor parse dùng chung, index multipart, drift helper | `verify:import-exam-web`, `verify:edit-exam`, `verify:all` |
| Tay (máy thật) | quy trình GV, cảnh báo, lịch sử học viên | checklist ở phase 04 |

## Đo thành công

- Nạp lại file gốc của một đề prod → 0 thay đổi. File chỉ đổi giải thích → 200 câu được ghi; số lượt, `is_correct`, điểm
  của mọi lượt cũ giữ nguyên (SQL test + e2e so checksum).
- File đề khác → chặn, không ghi gì. Lệch cấu trúc → từ chối kèm số dòng Excel. 30 đề nạp xong, `verify:all:remote` xanh.

## NOT in scope

Sinh file đã làm giàu cho 2022/2023/2026 (việc nội dung riêng) · cập nhật media · thêm/xoá câu hoặc đổi cấu trúc · chấm
lại lượt cũ · hoàn tác trong app (hoàn tác = nạp lại file trước đó) · nút bỏ qua khi bị chặn nhầm đề · xuất đề ra Excel.
