# Phase 00 — Data router + guard rời trang làm bài

## Context Links
- [plan.md](plan.md) · [brainstorm](../reports/brainstorm-260929-1409-route-long-nhau-luyen-tap-dictation.md) (#2 ĐÃ ĐẢO)
- Yêu cầu user (nguyên văn): "trang làm đề thi, luyện tập không có breadcrum để back về. Khi thoát ra khỏi trang
  đó phải có modal cảnh báo rằng bạn có chắc muốn thoát không, bài làm sẽ không được lưu. (thoát bằng bất cứ cách
  nào ví dụ như tắt trang, thoát page)"
- `src/app.tsx`, `src/components/ui/sheet.tsx` (mẫu dùng `radix-ui`), memory: `button.tsx` không `forwardRef`

## Overview
- Priority: P1 (01/02 import hook này) · Status: pending · Chạy TRƯỚC 01 ∥ 02.
- (a) Đổi `<BrowserRouter>` → data router bán kính tối thiểu để có `useBlocker`. (b) Hook + dialog dùng chung cho 2 trang làm bài.

## Key Insights
1. `useBlocker` CHỈ chạy trong data router. Bán kính nhỏ nhất: `createBrowserRouter([{ path: '*', element: <AppRoot/> }])`
   ở module scope + `<RouterProvider>`; `AppRoot` = `ThemeClassSync` + `ErrorBoundary` + cây `<Routes>` HIỆN TẠI giữ
   nguyên. `<Routes>` con cháu (kể cả `/teacher/*` lazy → `TeacherApp` có `<Routes>` riêng) được hỗ trợ trong splat route.
2. Grep `BrowserRouter|MemoryRouter|RouterProvider|createBrowserRouter|useBlocker` trong `src/ scripts/`: chỉ
   `src/app.tsx` dùng `BrowserRouter`; còn lại là doc-comment (`resolve-breadcrumbs.ts:2`, `theme-class-sync.tsx:7`).
   Không script/test nào mount router → không vỡ gì ngoài app.
3. `useMatches()`/`handle` vẫn KHÔNG dùng được (mọi route thật nằm trong `<Routes>` con cháu, `useMatches` chỉ thấy
   splat gốc) → bảng breadcrumb tĩnh + `matchPath` giữ nguyên. Doc-comment `resolve-breadcrumbs.ts` sửa ở phase 03.
4. `beforeunload` (đóng tab / F5 / gõ URL / `window.location.assign`): trình duyệt hiện hộp thoại NATIVE, KHÔNG đặt
   được chữ tùy biến. Chrome chỉ hiện khi trang đã có tương tác người dùng (sticky activation); iOS Safari gần như bỏ
   qua. Đây là giới hạn nền tảng, ghi rõ, không tìm cách lách.
5. Chặn LUÔN khi đang ở trang làm bài (không chỉ khi "dirty") — user nói "bất cứ cách nào".
6. Lối đi hợp lệ phải KHÔNG bị chặn: điều hướng sang `result` sau nộp (cả tự nộp khi hết giờ), "Thoát" đã xác nhận.
   Cơ chế: `allowLeave()` bật ref ngay trước `navigate`; predicate đọc ref. Predicate bỏ qua khi
   `currentLocation.pathname === nextLocation.pathname` (đổi search/hash tại chỗ không phải rời trang).
7. Hết giờ tự nộp TRONG LÚC modal đang mở: `allowLeave()` phải `blocker.reset()` nếu `state === 'blocked'` rồi mới để
   `navigate(result)` đi — tránh kẹt blocker cũ.
8. Modal: dùng `AlertDialog` của `radix-ui` (đã cài, `role="alertdialog"`, không đóng khi bấm ra ngoài); nút là
   `AlertDialog.Cancel`/`AlertDialog.Action` với `className={buttonVariants(...)}` — KHÔNG `asChild` + `<Button>`.
   Focus mặc định vào "Ở lại"; Esc = Ở lại.

## Requirements
- Hook `useLeaveAttemptGuard()` → `{ allowLeave, dialogProps }`:
  - `useBlocker(({ currentLocation, nextLocation }) => !allowRef.current && currentLocation.pathname !== nextLocation.pathname)`
  - effect gắn `beforeunload` (`preventDefault` + `returnValue = ''`) suốt thời gian mount, gỡ khi unmount.
  - `allowLeave()`: `allowRef.current = true`; nếu blocker `blocked` → `reset()`.
- `LeaveAttemptConfirmDialog` (`open` = `blocker.state === 'blocked'`): tiêu đề "Bạn có chắc muốn thoát?",
  mô tả "Bài làm sẽ không được lưu.", nút "Ở lại" (`reset()`) / "Thoát" (`proceed()`).
- "Ở lại" giữ nguyên mọi state (đáp án, audio đang phát, đồng hồ) — dialog chỉ là overlay, không unmount gì.
- `app.tsx`: data router như Key Insight #1; không đổi route nào ở phase này.

## Architecture
```
main.tsx → <App/> → <RouterProvider router={router}/>
router = createBrowserRouter([{ path: '*', element: <AppRoot/> }])     // module scope, tạo 1 lần
AppRoot = <ThemeClassSync/> + <ErrorBoundary><Routes>…cây hiện tại…</Routes></ErrorBoundary>

Trang làm bài ── useLeaveAttemptGuard() ──┬─ useBlocker(predicate: ref + so pathname)
                                          ├─ window 'beforeunload' (luôn)
                                          └─ <LeaveAttemptConfirmDialog {...dialogProps}/>
nộp / hết giờ → allowLeave() → navigate(result, { replace: true, state })   // không modal
```

## Related Code Files
**Tạo**
- `src/hooks/use-leave-attempt-guard.ts` (~50 dòng)
- `src/components/leave-attempt-confirm-dialog.tsx` (~50 dòng — NGOÀI `src/components/ui/`)

**Sửa**
- `src/app.tsx` — `BrowserRouter` → `createBrowserRouter` + `RouterProvider`; tách `AppRoot`; sửa comment `ThemeClassSync`
- `src/lib/theme/theme-class-sync.tsx` — CHỈ doc-comment ("trong router" thay "trong `BrowserRouter`")

## Implementation Steps
1. `app.tsx`: đưa JSX hiện tại (bỏ `<BrowserRouter>`) vào `function AppRoot()`; `const router = createBrowserRouter([{ path: '*', element: <AppRoot /> }])`; `App` trả `<RouterProvider router={router} />`.
2. Chạy `npm run dev`: mở `/practice`, `/dictation`, `/history`, `/teacher/exams`, `/teacher/students/x`, URL lạ → trang không tìm thấy. Không đổi hành vi.
3. Tạo hook + dialog theo Requirements. Dialog nhận `{ open, onStay, onLeave }` (presentational, không biết blocker).
4. Sửa doc-comment `theme-class-sync.tsx`. `npx tsc -b`, `npx eslint .`, `npm run build`, `npm run verify:student-bundle`.

## Todo List
- [x] app.tsx → data router, cây `<Routes>` không đổi
- [x] Smoke test route HS + GV + lazy `/teacher/*`
- [x] use-leave-attempt-guard.ts
- [x] leave-attempt-confirm-dialog.tsx (buttonVariants, không asChild+Button)
- [x] Doc-comment theme-class-sync
- [x] tsc/eslint/build/verify:student-bundle xanh

## Success Criteria
- Mọi route cũ chạy y như trước (smoke test bước 2); `verify:student-bundle` xanh (TanStack vẫn chỉ ở chunk GV).
- Hook/dialog compile; hành vi chặn kiểm ở phase 03 (khi 01/02 đã dùng).

## Risk Assessment
| Rủi ro | Khả năng | Tác động | Đối sách |
|--------|----------|----------|----------|
| Data router đổi hành vi route GV (`/teacher/*` con cháu) | Thấp | Cao | splat `*` + `<Routes>` con cháu là mẫu được hỗ trợ; smoke test GV |
| `router` tạo lại mỗi render | Thấp | TB | module scope |
| Lỗi render trong `ThemeClassSync` rơi vào error page mặc định của data router | Thấp | Thấp | trước đây cũng nằm ngoài `ErrorBoundary`; giữ nguyên |
| `beforeunload` không hiện (chưa tương tác / iOS) | TB | TB | giới hạn nền tảng — ghi rõ, chấp nhận |
| Blocker kẹt khi tự nộp lúc modal mở | Thấp | TB | `allowLeave()` gọi `reset()` |

## Security Considerations
- Không đổi gate nào; chỉ UX điều hướng. Không thêm dependency (`radix-ui` đã có).

## Rollback
- Revert `app.tsx` về `BrowserRouter` là đủ nếu data router gây lỗi — nhưng khi đó `useBlocker` ném lỗi runtime ở 01/02
  → revert cả PR (plan.md, Rollback).

## Next Steps
- 01 và 02 dùng `useLeaveAttemptGuard` ở trang làm bài.
