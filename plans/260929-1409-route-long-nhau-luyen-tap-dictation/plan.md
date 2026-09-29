---
title: "Route lồng nhau cho luyện tập và dictation"
description: "Mỗi bước (chọn part / làm bài / kết quả, chọn đoạn / nghe điền / kết quả) có URL riêng; layout cha tải dữ liệu 1 lần, truyền qua Outlet context."
status: pending
priority: P2
effort: 7h
branch: feat/practice-dictation-nested-routes
tags: [frontend, routing, practice, dictation, breadcrumbs]
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-09-29
phases:
  - { id: "01", name: "Route lồng nhau /practice/:examId", status: pending }
  - { id: "02", name: "Route lồng nhau /dictation/:examId", status: pending }
  - { id: "03", name: "Nối route + breadcrumb + verify + docs", status: pending }
---

# Route lồng nhau cho luyện tập và dictation

**Nguồn quyết định (ĐÃ CHỐT, không mở lại):** [brainstorm](../reports/brainstorm-260929-1409-route-long-nhau-luyen-tap-dictation.md)
— hướng A, quyết định #1–#5. **Luật:** [CLAUDE.md](../../CLAUDE.md) §2, §3, §6, §7; file < 200 dòng, kebab-case.

## Trục chung

1. **Chỉ frontend.** Không migration, không Edge Function, không dependency mới. Không sửa `src/components/ui/*`.
2. **§7 giữ nguyên:** route HS không chạm TanStack Query — Outlet context + `useState`/`useEffect` thuần.
3. **Session KHÔNG vào `location.state`** (#1): `do` luôn gọi lại `practiceStart` lúc mount → đồng hồ server.
   Chỉ **kết quả đã nộp** (bất biến) đi qua `location.state`.
4. **Nộp xong:** `navigate(resultUrl, { replace: true, state })` (#3). Back giữa lúc làm = mất bài (#2, giữ `beforeunload`).
5. **Không tự `play()`** lúc mount `do`/`:groupId` — nút "Bắt đầu" (user gesture) giữ nguyên.
6. **Giữ nguyên ngữ nghĩa lỗi** trong doc-comment các hook cũ (Red Team #1/#12, `PracticeRejectedError` nguyên văn).
7. **Đường dẫn tuyệt đối** (`/practice/${examId}/do?...`) — không `navigate('..')`, dễ đọc, khỏi bẫy relative.
8. Commit conventional, KHÔNG `Co-Authored-By`, không dấu vết AI (CLAUDE.md §11).

## Phases

| # | Phase | Effort | Phụ thuộc | Trạng thái |
|---|-------|--------|-----------|-----------|
| 01 | [Route lồng nhau `/practice/:examId`](phase-01-practice-nested-routes.md) | 2.5h | — | pending |
| 02 | [Route lồng nhau `/dictation/:examId`](phase-02-dictation-nested-routes.md) | 2.5h | — | pending |
| 03 | [Nối route + breadcrumb + verify + docs](phase-03-wire-routes-breadcrumbs-verify.md) | 2h | 01 + 02 | pending |

**Đồ thị:** `01 ∥ 02 → 03`. 01 và 02 KHÔNG chạm chung file nào (bảng sở hữu dưới). File dùng chung
(`app.tsx`, `student-breadcrumbs.ts`, `resolve-breadcrumbs.ts`, verify script, CLAUDE.md) thuộc **03**.
Sau 01/02 app vẫn build được (route mới chưa gắn) nhưng CHƯA chạy đúng — test runtime ở 03.

## Sở hữu file

| Phase | Glob |
|-------|------|
| 01 | `src/routes/practice-exam*.tsx`, `src/features/practice/**` (chỉ file liệt kê trong phase) |
| 02 | `src/routes/dictation.tsx`, `src/routes/dictation-exam*.tsx`, `src/routes/dictation-group-*.tsx`, `src/features/dictation/**` |
| 03 | `src/app.tsx`, `src/routes/student-breadcrumbs.ts`, `src/components/app-shell/resolve-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`, `CLAUDE.md` |

## Đo thành công

- Mỗi bước một URL; Back lùi đúng một bước; rời `do`/`:groupId` → `<audio>`/ảnh unmount (không còn trong DOM).
- F5 ở `do` full test → đồng hồ tiếp tục theo `elapsedSeconds` server, không reset 120'.
- Breadcrumb tên đề ở `do`/`setup`/`result`/`:groupId` là link về trang đề/chọn đoạn.
- Xanh: `npx tsc -b`, `npx eslint .`, `npm run build`, `verify:breadcrumbs`, `verify:student-bundle`,
  `verify:offline`; `verify:practice-flow` (local Supabase — hợp đồng HTTP không đổi, chạy để chắc).

## Rollback

Frontend thuần, một PR: `git revert` merge commit → Vercel prod về bản cũ. Không dữ liệu nào phải di chuyển.

## Câu chưa giải quyết

1. Hub `/dictation` giữ tag/q/page bằng state cục bộ → sau khi tách, Back từ `/dictation/:examId` về hub
   **mất bộ lọc** (trước đây giữ được vì dùng chung instance). Plan mặc định: CHẤP NHẬN (ít đề, rẻ). Nếu
   không chấp nhận → phase phụ: chuyển hub dictation sang `useSearchParams` như `/practice`.
2. Brainstorm ghi "F5 ở `result` (mất state) → về route cha" — thực tế `history.state` SỐNG qua F5, nên F5 vẫn
   hiện kết quả; mất state chỉ khi mở URL ở tab mới/bookmark. Hành vi "thiếu state → về cha" vẫn đúng như chốt.
