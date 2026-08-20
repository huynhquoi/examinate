---
title: "Redesign UI toàn app — Soft Bordered Pastel"
description: "Đổi toàn bộ giao diện app (59 file .tsx) sang phong cách pastel viền mảnh, card-based. Riêng `/t/:token` giữ nguyên từng pixel bằng một scope token CSS riêng."
status: pending
priority: P2
effort: "24h"
branch: main
tags: [frontend, ui, design-system, refactor]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off) — thay đổi thuần visual, không có bề mặt hợp đồng để spec"
created: 2026-08-18
---

# Redesign UI toàn app — Soft Bordered Pastel

Card nền trắng, **viền màu mảnh 1.5px gánh vai trò độ sâu thay cho shadow**, bo góc 14px, pastel
xanh/hồng theo ngữ cảnh, icon `lucide-react`. Áp cho **59 file .tsx** — toàn bộ khu học sinh và khu GV.

> **THUẦN VISUAL + LAYOUT. KHÔNG đổi logic.** Không migration, không Edge Function, không đổi
> hợp đồng props, không đổi luồng dữ liệu, không đổi hành vi. Mọi `npm run verify:*` hiện có
> phải xanh y như trước khi bắt đầu — nếu một suite đổi trạng thái thì đã đi chệch.

> **PHIÊN MỚI: đọc [HANDOFF.md](../260728-1303-toeic-test-platform/HANDOFF.md) của plan v1 TRƯỚC.**
> Port 553xx, psql trên host, restart edge runtime. Plan này không đụng Supabase, nhưng
> `verify:all` thì có.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — NEVER list, §6 (audio: **ẩn native controls lúc
thi**), §7 (TanStack Query chỉ trong `/teacher`), §2.8 (5 route không auth).
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260818-1100-ui-pastel-redesign.md)
— vì sao chọn Soft Bordered Pastel, hai path đã loại. **Đọc trước khi sửa bất kỳ quyết định nào.**

**Không `blockedBy` plan nào.** Không plan nào đang mở chạm tới theming/styling.

---

## Trục quyết định — đọc trước mọi phase

**1. `/t/:token` được cô lập bằng SCOPE TOKEN CSS, không phải bằng kỷ luật.**
`:root` mang theme pastel mới; `/t/:token` bọc trong `.theme-exam-neutral` — một block CSS
**khai lại nguyên văn bộ token xám hiện tại** (kể cả `--radius: 0.625rem`). Đây là toàn bộ lý do
plan này an toàn: 8 file dùng chung nằm trong cả hai vùng vẫn tự đổi màu ở `/practice` và **tự giữ
màu cũ ở `/t/:token`** mà không cần sửa một dòng nào. Chi tiết + guard: [phase 01](phase-01-design-tokens-va-co-lap-exam.md).

**2. 8 file dùng chung bị ĐÓNG BĂNG ở phase 02–06.** Chúng nằm trong đóng bao import của
`take-exam.tsx`. Danh sách đầy đủ ở phase 01 §Architecture. Phase nào thấy cần sửa → dừng, ghi vào
phase 07, không tự sửa.

**3. `lucide-react` VÀ `radix-ui` ĐÃ CÓ trong `package.json`** (bản brainstorm ghi là chưa — sai).
Không cài gì mới. `lucide-react@0.545.0` hiện **chưa dùng ở đâu cả**.

---

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc | Sở hữu file |
|---|-------|-----------|--------|-----------|-------------|
| 01 | [Design token + cô lập `/t/:token`](phase-01-design-tokens-va-co-lap-exam.md) | ⚪ chưa | M (3h) | — | `index.css`, `app.tsx`, `components/ui/*`, `scripts/verify-exam-theme-isolation.ts` |
| 02 | [HS — shell gốc, `/j/:slug`, nhập tên](phase-02-hoc-sinh-shell-va-cong-vao.md) | ⚪ chưa | S (2h) | 01 | `practice-shell`, `join-exam`, `identify-form`, `require-identity` |
| 03 | [HS — luyện tập `/practice`](phase-03-hoc-sinh-luyen-tap.md) | ⚪ chưa | L (4h) | 01 | `routes/practice.tsx` + 9 `features/practice/components/*` |
| 04 | [HS — luyện nghe `/dictation`](phase-04-hoc-sinh-luyen-nghe.md) | ⚪ chưa | S (2h) | 01 | `routes/dictation.tsx` + 4 `features/dictation/components/*` |
| 05 | [GV — shell, đề, học sinh, link](phase-05-gv-shell-de-hoc-sinh-link.md) | ⚪ chưa | L (5h) | 01 | 17 file (danh sách trong phase) |
| 06 | [GV — kết quả, nhập/sửa đề, công cụ](phase-06-gv-ket-qua-nhap-sua-de-cong-cu.md) | ⚪ chưa | XL (6h) | 01 | 23 file (danh sách trong phase) |
| 07 | [QA — chứng minh `/t/:token` không đổi](phase-07-qa-regression-va-cong-bo.md) | ⚪ chưa | M (2h) | 02–06 | không sở hữu file; chỉ sửa lỗi tìm được |

## Chạy song song được

**02, 03, 04, 05, 06 chạy song song được hoàn toàn sau khi 01 xong** — không phase nào chạm file
của phase khác (cột "Sở hữu file" ở trên là hợp đồng, không phải gợi ý). Thứ giữ chúng nhất quán
là **bảng công thức look** viết ở phase 01 (`design-usage.md`), không phải thứ tự thực hiện.

**07 cần cả 5 phase kia xong.** Không rút gọn: nó là phép chứng minh duy nhất rằng `/t/:token`
không đổi, và phép đó chỉ có nghĩa khi mọi thay đổi đã nằm trên đĩa.

## Đường lùi

Mỗi phase là một commit riêng, `revert` được độc lập vì không phase nào chạm file của phase khác.
Phase 01 revert được sau cùng — revert nó trước khi revert 02–06 sẽ để lại các file gọi component
`ui/card` không còn tồn tại (lỗi build, không im lặng).

## Đo lường thành công

1. `npm run build` + `npm run lint` + `npm run typecheck` pass.
2. `npm run verify:exam-theme-isolation` (mới, phase 01) pass.
3. `npm run verify:all` giữ nguyên số suite xanh như trước khi bắt đầu.
4. `git diff --stat` trên 21 file thuộc đóng bao `/t/:token` = **rỗng** sau phase 06.
5. Đối chiếu ảnh chụp trước/sau `/t/:token` — chi tiết bảng ở [phase 07](phase-07-qa-regression-va-cong-bo.md).
