---
title: "Dashboard thống kê luyện tập + lịch sử học sinh"
description: "Lịch sử luyện tập cho học sinh (danh sách + chi tiết từng lượt) và dashboard thống kê luyện tập cho GV (theo đề + toàn hệ thống). Chỉ chế độ luyện tập."
status: completed
priority: P2
effort: "22h"
branch: main
tags: [frontend, backend, database, feature]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-08-20
completed: 2026-08-25
---

# Dashboard thống kê luyện tập + lịch sử học sinh

## Overview

Bốn năng lực, **chỉ trong chế độ luyện tập** (`practice_attempts` / `practice_answers` /
`practice_identity_tokens`). Thi thật (`exam_attempts`, 5 edge function thi, `grade_attempt`,
cron auto-grade) **KHÔNG bị đụng một dòng nào**.

1. **HS — sidebar "Lịch sử"** (`/history`): mọi lượt luyện của em ấy, mọi đề.
2. **HS — tab "Lịch sử" trong từng đề**: cùng danh sách, lọc theo `exam_id` đang xem.
3. **HS — chi tiết 1 lượt** (`/history/:attemptId`): đúng/sai từng câu + đáp án + giải thích.
   Hợp lệ theo CLAUDE.md §8 (gate = `practice_enabled` + `submitted_at` + lọc scope),
   **KHÔNG phải nới NEVER #1** — NEVER #1 vẫn đúng y nguyên.
4. **GV — tab "Luyện tập"** trong trang điểm từng đề + **trang `/teacher/practice`** tổng quan
   mọi đề + top câu sai toàn hệ thống.

Hai đường dữ liệu tách bạch, đúng khuôn đã có trong repo: GV đi **RPC `security definer`** gate
`auth.uid()`; HS đi **Edge Function `service_role`** gate `identityToken` qua `resolveIdentity`.
Không có cache/materialized view (YAGNI ở quy mô 1 GV / ~30 HS).

**Phase 6 KHÔNG liên quan 4 năng lực trên** — nâng sàn cỡ chữ nhỏ nhất toàn app từ `text-xs` (12px)
lên `text-sm` (14px), gộp vào plan này theo yêu cầu người dùng để chạy chung một lượt
`/tkm:takumi`. Xem [phase-06](./phase-06-nang-san-co-chu-14px.md).

## Cross-Plan Dependencies

Không có quan hệ blocking nào. Plan `plans/260818-1120-ui-pastel-redesign/` (status `pending`,
CHƯA bắt đầu) là **thuần visual/layout trên 59 file .tsx đã có**, không đổi logic, không đổi hợp
đồng props — nên nó không gác chức năng của plan này và plan này không gác nó. Feature này xây
bằng **style/component shadcn HIỆN TẠI** (pre-redesign), đúng như mọi trang đang có.

> **Bàn giao một chiều:** các file `.tsx` MỚI do plan này tạo (`src/components/tab-bar.tsx`,
> `src/components/practice-history-table.tsx`, `src/routes/history.tsx`,
> `src/routes/history-detail.tsx`, `src/routes/teacher/practice-dashboard.tsx`, các component
> mới dưới `src/features/practice/components/` và `src/features/teacher/components/`) **chưa
> nằm trong danh sách 59 file** mà plan redesign đã liệt kê. Ai chạy plan redesign sau này phải
> bổ sung chúng vào phạm vi quét.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [RPC thống kê luyện tập cho GV](./phase-01-rpc-thong-ke-luyen-tap.md) | Completed |
| 2 | [Edge Function lịch sử cho học sinh](./phase-02-edge-function-lich-su-hoc-sinh.md) | Completed |
| 3 | [UI GV — tab Luyện tập + trang tổng quan](./phase-03-ui-gv-dashboard-luyen-tap.md) | Completed |
| 4 | [UI học sinh — Lịch sử + chi tiết lượt](./phase-04-ui-hoc-sinh-lich-su.md) | Completed |
| 5 | [Kiểm chứng + gắn vào verify:all](./phase-05-kiem-chung.md) | Completed |
| 6 | [Nâng sàn cỡ chữ nhỏ nhất lên 14px](./phase-06-nang-san-co-chu-14px.md) | Completed |

## Dependencies

- **Phase 1 và Phase 2 chạy SONG SONG** — không phase nào cần output của phase kia (GV đi RPC,
  HS đi Edge Function `service_role`; hai đường không giao nhau). Ownership file cũng rời nhau:
  P1 giữ `supabase/migrations/` + `supabase/tests/`, P2 giữ `supabase/functions/` + `scripts/`.
  **Nhưng cả hai dùng CHUNG 1 Supabase local** — file tách nhau không có nghĩa dữ liệu tách nhau.
  `npm run db:reset` (P1 bước 9) xoá sạch mọi hàng đang có, kể cả fixture P2 vừa dựng để `curl`/
  `verify-practice-history-fn.ts`. Điều phối: P1 chạy hết `db:reset` xong TRƯỚC khi P2 bắt đầu seed
  dữ liệu test, hoặc P2 tự dựng lại fixture ngay sau bất kỳ `db:reset` nào (do phase nào chạy) mà
  nó phát hiện. Không seed rồi để phase kia `db:reset` đè lên giữa chừng.
- **Phase 3** ← Phase 1 (cần 4 RPC tồn tại để hook gọi).
- **Phase 4** ← Phase 2 (cần endpoint) **và** ← Phase 3 (P3 sở hữu việc DI CHUYỂN
  `practice-history-table.tsx` ra khỏi `src/features/teacher/` + tạo `src/components/tab-bar.tsx`;
  P4 chỉ tiêu thụ. Xem Risk ở phase-03 — hai phase cùng sửa `src/features/teacher/` là xung đột).
- **Phase 5** ← Phase 3 + Phase 4. **Phase 5 sở hữu MỌI thay đổi trong `package.json`**
  (đăng ký suite mới + `verify:all` + `verify:all:remote`) — P1/P2 chỉ viết file test, không
  chạm `package.json`, bằng không hai phase song song đụng cùng một file.
- **Phase 6** ← Phase 3 + Phase 4 (KHÔNG phụ thuộc Phase 5 — độc lập với việc kiểm chứng/deploy,
  chỉ cần UI của Phase 3/4 đã tồn tại để quét đúng file mới). Không liên quan năng lực dashboard/
  lịch sử — xem Overview. Có thể chạy song song với Phase 5 nếu muốn, hai phase không đụng file
  nhau (Phase 5 chỉ sửa `package.json`). **Lưu ý thứ tự deploy:** Phase 5 bước cuối chạy
  `vercel --prod` — nếu Phase 6 CHƯA xong lúc đó, thay đổi cỡ chữ sẽ KHÔNG có trong lượt deploy
  này, cần tự chạy `vercel --prod` thêm 1 lần sau khi Phase 6 hoàn tất. Muốn gộp 1 lượt deploy duy
  nhất → hoàn tất Phase 6 TRƯỚC khi Phase 5 chạy bước `vercel --prod`.
- Bên ngoài: Supabase local đang chạy (`npm run db:start`), roster `students` có ≥2 em, ≥1 đề
  `practice_enabled = true` đã import đủ 200 câu.
- **Phase 5 kết thúc bằng deploy remote thủ công** (repo không có CI/CD — `docs/deployment.md`):
  `supabase db push` → `supabase functions deploy practice-history` →
  `npm run test:practice-dashboard:remote` → `vercel --prod`. Thiếu bước này = tính năng
  404/500 thật trên production dù mọi suite local đều xanh (tiền lệ: plan `dictation-start`).
- Nguồn sự thật: [CLAUDE.md](../../CLAUDE.md) §2 (NEVER #1/#2/#8), §4 (schema), §8 (gate xem lại),
  §9 (hệ quả `practice_enabled`), §10 mục 10 & 12.
- Biên bản chốt phạm vi: [brainstorm](../reports/brainstorm-260820-2226-practice-dashboard-history.md).
