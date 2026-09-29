---
title: "Route lồng nhau cho luyện tập và dictation"
description: "Mỗi bước có URL riêng; layout cha tải dữ liệu 1 lần qua Outlet context; trang làm bài không breadcrumb, rời trang luôn qua modal xác nhận."
status: implemented-pending-manual-test
priority: P2
effort: 8.5h
branch: feat/practice-dictation-nested-routes
tags: [frontend, routing, practice, dictation, breadcrumbs]
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-09-29
phases:
  - { id: "00", name: "Data router + guard rời trang làm bài", status: done }
  - { id: "01", name: "Route lồng nhau /practice/:examId", status: done }
  - { id: "02", name: "Route lồng nhau /dictation/:examId", status: done }
  - { id: "03", name: "Nối route + breadcrumb + verify + docs", status: done }
---

# Route lồng nhau cho luyện tập và dictation

**Nguồn quyết định:** [brainstorm](../reports/brainstorm-260929-1409-route-long-nhau-luyen-tap-dictation.md) (#1, #3–#5;
**#2 đã ĐẢO theo user 2026-09-29**). **Luật:** [CLAUDE.md](../../CLAUDE.md) §2, §3, §6, §7; file < 200 dòng, kebab-case.

## Trục chung

1. **Chỉ frontend**, không dependency mới, không sửa `src/components/ui/*`. §7: route HS không chạm TanStack Query.
2. **Session KHÔNG vào `location.state`** (#1): `do` gọi lại `practiceStart` lúc mount; chỉ kết quả đã nộp đi qua state.
3. **Trang làm bài** = `/practice/:examId/do` + `/dictation/:examId/:groupId` (KHÔNG gồm `result`): không breadcrumb;
   rời bằng mọi cách → modal "Bạn có chắc muốn thoát? Bài làm sẽ không được lưu." (Ở lại / Thoát) qua `useBlocker`;
   đóng tab / F5 / gõ URL → `beforeunload` native (không đặt được chữ). Chặn LUÔN, không chỉ khi đã chọn câu.
4. **Không chặn:** nộp/tự nộp hết giờ → `allowLeave()` rồi `navigate(result, { replace: true, state })` (#3); setup → do; "Thoát".
5. **Data router bán kính nhỏ:** `createBrowserRouter([{ path: '*', element: <AppRoot/> }])`, cây `<Routes>` giữ nguyên.
6. Không tự `play()` lúc mount (nút "Bắt đầu" giữ nguyên); giữ nguyên ngữ nghĩa lỗi của các hook cũ (Red Team #1/#12).
7. Đường dẫn tuyệt đối, không `navigate('..')`. Commit conventional, KHÔNG `Co-Authored-By` (CLAUDE.md §11).

## Phases

| # | Phase | Effort | Phụ thuộc | Trạng thái |
|---|-------|--------|-----------|-----------|
| 00 | [Data router + guard rời trang làm bài](phase-00-data-router-and-leave-attempt-guard.md) | 1.5h | — | done |
| 01 | [Route lồng nhau `/practice/:examId`](phase-01-practice-nested-routes.md) | 2.5h | 00 | done |
| 02 | [Route lồng nhau `/dictation/:examId`](phase-02-dictation-nested-routes.md) | 2.5h | 00 | done |
| 03 | [Nối route + breadcrumb + verify + docs](phase-03-wire-routes-breadcrumbs-verify.md) | 2h | 00 + 01 + 02 | done (manual test pending) |

**Đồ thị:** `00 → (01 ∥ 02) → 03`. 01 và 02 KHÔNG chạm chung file (chỉ cùng IMPORT hook/dialog của 00, không sửa).
`app.tsx` qua tay 00 rồi 03 (tuần tự). Sau 01/02 app build được nhưng route mới chưa gắn — test runtime ở 03.

**Phase 03 manual test (human browser click-through checklist) PENDING.** Verify tự động xanh; phase status = done.

## Sở hữu file

| Phase | File |
|-------|------|
| 00 | `src/app.tsx` (chỉ đổi router), `src/hooks/use-leave-attempt-guard.ts`, `src/components/leave-attempt-confirm-dialog.tsx`, `src/lib/theme/theme-class-sync.tsx` (comment) |
| 01 | `src/routes/practice-exam*.tsx`, `src/features/practice/**` (chỉ file liệt kê trong phase) |
| 02 | `src/routes/dictation.tsx`, `src/routes/dictation-exam*.tsx`, `src/routes/dictation-group-*.tsx`, `src/features/dictation/**` |
| 03 | `src/app.tsx` (cây route), `src/routes/student-breadcrumbs.ts`, `src/components/app-shell/app-shell-header.tsx`, `resolve-breadcrumbs.ts` (comment), `scripts/verify-breadcrumbs.ts`, `CLAUDE.md` |

## Quyết định đã chốt thêm (2026-09-29)

- Brainstorm #2 đảo: có `useBlocker` + modal + `beforeunload` luôn bật ở trang làm bài (xem Trục chung #4–#6).
- Hub `/dictation` mất bộ lọc tag/q/page khi Back từ `/dictation/:examId` — **user CHẤP NHẬN**, không chuyển sang URL.
- Trang nghe điền `/dictation/:examId/:groupId` CŨNG có modal + `beforeunload` — **user chốt CÓ**.
- BỎ mọi nút back trong trang làm bài (dictation "Chọn đoạn khác" ở header, "Về trang đề" ở màn lỗi `do`) — **user chốt**.
- Bỏ extension breadcrumb `to` có `:param` (YAGNI — trang làm bài không còn breadcrumb; setup/result có nút về).

## Đo thành công

- Mỗi bước một URL; Back ngoài trang làm bài lùi đúng một bước; trang làm bài không có breadcrumb. Rời trang làm bài bằng Back/sidebar → modal; "Ở lại" giữ đáp án + audio + đồng hồ; "Thoát" → audio/ảnh unmount.
- Nộp tay / tự nộp hết giờ → kết quả, không modal. F5 `do` full test → đồng hồ theo server, không reset 120'.
- Xanh: `tsc -b`, `eslint .`, `build`, `verify:breadcrumbs`, `verify:student-bundle`, `verify:offline`, `verify:practice-flow`.

## Rollback

Frontend thuần, một PR: `git revert` merge commit → Vercel prod về bản cũ, không dữ liệu phải di chuyển. Không revert
riêng 00 khi 01/02 còn (`useBlocker` ném lỗi ngoài data router).

## Câu chưa giải quyết

Không còn.
