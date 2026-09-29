# Phase 03 — Nối route + breadcrumb + verify + docs

## Context Links
- [plan.md](plan.md) · [phase 00](phase-00-data-router-and-leave-attempt-guard.md) · [phase 01](phase-01-practice-nested-routes.md) · [phase 02](phase-02-dictation-nested-routes.md)
- `src/components/app-shell/app-shell-header.tsx` (dòng 48 render breadcrumb), `resolve-breadcrumbs.ts`,
  `scripts/verify-breadcrumbs.ts`, `scripts/verify-student-bundle.ts` (mỏ neo `routes/practice-shell.tsx` — không đổi)

## Overview
- Priority: P2 · Status: pending · Phụ thuộc cứng 00 + 01 + 02.
- Gắn cây route vào `AppRoot` (`app.tsx`), breadcrumb cho 5 route mới (2 trang làm bài = ẨN thanh breadcrumb),
  cập nhật `verify:breadcrumbs`, CLAUDE.md §7, chạy verify + manual test.

## Key Insights
1. **Ẩn breadcrumb trên trang làm bài — cách đơn giản nhất khớp bảng hiện có:** hàng `{ pattern, crumbs: [] }` trong
   `student-breadcrumbs.ts` = "trang này không có thanh breadcrumb" (tường minh, khác "quên cấu hình" → `null`).
   `app-shell-header.tsx` chỉ render `<div className="px-4 py-3">` khi `crumbs` có ≥1 phần tử (hiện đang render div
   rỗng có padding khi `null`). Không flag mới, không route handle (data router ở đây không có `useMatches` dùng được).
2. **Bỏ extension `to` có `:param` + crumb động có link (YAGNI).** Lý do tồn tại duy nhất là "từ trang làm bài bấm
   crumb về trang đề" — giờ trang làm bài không có breadcrumb. `setup`/`result` đã có nút về (PartPicker "Quay lại",
   "Luyện lại"/"Về danh sách", "Chọn đoạn khác") + nút Back trình duyệt. Tên đề ở crumb giữa là TEXT (đúng quy ước cũ
   "crumb giữa không `to` → text"). → `resolve-breadcrumbs.ts` KHÔNG đổi logic; verify nhóm 3 KHÔNG đổi.
3. `resolveBreadcrumbs` khớp `.find()` tuần tự → `/dictation/:examId/:groupId` (ẩn) khớp NHẦM `/dictation/history/a1`
   nếu đứng trước — hậu quả giờ là MẤT HẲN breadcrumb trang lịch sử. Hàng mới PHẢI đứng SAU hai hàng `/dictation/history*`.
4. `<Routes>` react-router tự xếp hạng (tĩnh > động) → `/dictation/history/:attemptId` thắng `/dictation/:examId/:groupId`.
5. `verify:student-bundle` đi đồ thị import TĨNH từ `main.tsx`; route mới + `radix-ui` AlertDialog import tĩnh là đúng
   (HS cần ngay); chỉ cần không file nào import `@tanstack/react-query`. Script KHÔNG sửa.
6. `vercel.json` rewrite `/(.*)` → `index.html`, asset tuyệt đối → deep link `/practice/x/do` chạy trên prod.

## Requirements
Breadcrumb (nhãn động = tên đề, set ở layout; crumb giữa không link):

| Pattern | Crumbs |
|---------|--------|
| `/practice/:examId/setup` | Luyện tập thi → `/practice` · {tên đề} · Chọn part |
| `/practice/:examId/do` | `[]` — ẩn thanh breadcrumb |
| `/practice/:examId/result` | Luyện tập thi → `/practice` · {tên đề} · Kết quả |
| `/dictation/:examId/:groupId` | `[]` — ẩn thanh breadcrumb |
| `/dictation/:examId/:groupId/result` | Luyện nghe điền từ → `/dictation` · {tên đề} · Kết quả |

## Architecture
```
router = createBrowserRouter([{ path: '*', element: <AppRoot/> }])     (phase 00)
AppRoot → <Routes>
  <Route element={<RequireIdentity><PracticeShell/></RequireIdentity>}>
    /practice                     Practice
    /practice/:examId             PracticeExamPage (layout) → index | setup | do* | result
    /dictation                    DictationHub
    /dictation/history            DictationHistoryPage
    /dictation/history/:attemptId DictationAttemptPage
    /dictation/:examId            DictationExamLayout → index | :groupId* | :groupId/result
    /history, /history/:attemptId (không đổi)
  /teacher/* (lazy, không đổi) · * ExamNotFound
(* = trang làm bài: guard + không breadcrumb)
```

## Related Code Files
**Sửa**
- `src/app.tsx` — cây route lồng nhau trong `AppRoot`; import route mới; viết lại comment "doing/review KHÔNG có URL riêng"
- `src/routes/student-breadcrumbs.ts` — 5 hàng mới, đúng thứ tự (practice sau `/practice/:examId`; dictation sau history); comment nghĩa `crumbs: []`
- `src/components/app-shell/app-shell-header.tsx` — render dòng breadcrumb chỉ khi `crumbs && crumbs.length > 0`
- `src/components/app-shell/resolve-breadcrumbs.ts` — CHỈ doc-comment: `crumbs: []` = ẩn thanh; câu "app dùng `<BrowserRouter>`" → "data router splat + `<Routes>` con cháu, `useMatches` vẫn không thấy route thật" (logic không đổi)
- `scripts/verify-breadcrumbs.ts` — xem Steps
- `CLAUDE.md` §7 — 2–3 câu: mỗi bước có URL; F5 ở `/practice/:examId/do` tự gọi lại `practice-start` (cùng hàng, đồng
  hồ server); rời trang làm bài (practice + dictation) luôn qua modal xác nhận / `beforeunload` native; kết quả qua
  `history.state`; app dùng data router (`createBrowserRouter` splat + `<Routes>` con cháu) chỉ để có `useBlocker`.

**Không sửa:** `verify-student-bundle.ts`, `verify-practice-flow.ts`, `docs/deployment.md`, `docs/journals/*`.

## Implementation Steps
1. `student-breadcrumbs.ts`: thêm 5 hàng như bảng.
2. `app-shell-header.tsx`: điều kiện render dòng breadcrumb (không đổi markup khác).
3. `verify-breadcrumbs.ts`:
   - Nhóm 1 thêm ca: `/practice/e1/setup` (null + nhãn), `/practice/e1/result` (nhãn), `/dictation/e1/g1/result` (nhãn),
     `/practice/e1/do` → `[]`, `/dictation/e1/g1` → `[]`; giữ ca `/dictation/history/a1` → nhãn lịch sử (chống sai thứ tự).
   - Cập nhật số ca đối chứng `CASES.length` + câu mô tả.
   - Nhóm 2: bỏ qua hàng `crumbs.length === 0` (không có crumb cuối để kiểm), ĐỐI CHỨNG vẫn đòi mọi hàng khác khớp probe.
   - Nhóm 4 giữ: path lạ → `null` (khác `[]` — kiểm thêm `'/practice/e1/do'` trả mảng rỗng, KHÔNG phải `null`).
4. `app.tsx`: gắn cây route trong `AppRoot`; xoá import `Dictation`.
5. `CLAUDE.md` §7.
6. Chạy verify + manual test.

## Todo List
- [x] student-breadcrumbs.ts (5 hàng, đúng thứ tự, `[]` cho do/:groupId)
- [x] app-shell-header.tsx ẩn dòng breadcrumb khi rỗng
- [x] verify-breadcrumbs.ts (ca mới, nhóm 2 bỏ qua hàng rỗng, số đếm)
- [x] app.tsx cây route + comment
- [x] CLAUDE.md §7
- [x] Verify tự động xanh
- [ ] Manual test đủ checklist (human-only)

## Success Criteria — lệnh verify
```
npx tsc -b
npx eslint .
npm run build
npm run verify:breadcrumbs
npm run verify:student-bundle
npm run verify:offline            # gồm client-key, timer-math, listening-timeline, dark-mode-isolation, …
npm run verify:practice-flow      # cần local Supabase; hợp đồng không đổi — chạy để chắc
git diff --name-only main -- src | xargs wc -l   # mọi file tạo/sửa < 200 (trừ practice-two-phase-session.tsx vốn 223, chỉ giảm)
```

### Manual test (`npm run dev`, local Supabase)
**URL / Back**
- [ ] Bookmark/mở tab mới được: `/practice/:id`, `/setup?parts=5`, `/do`, `/do?parts=5&timer=900`, `/result` (không state →
      trang đề), `/dictation/:id`, `/dictation/:id/:groupId`, `/:groupId/result` (không state → chọn đoạn).
- [ ] Back ngoài trang làm bài lùi đúng một bước: setup → index; result → setup/index (KHÔNG về bài đã nộp); chọn đoạn → hub.
- [ ] Query sai → về trang đề: `parts=0`, `parts=8`, `parts=abc`, `timer=123`, `do?timer=900`, `parts=1&timer=900`, part không có trong đề.

**Trang làm bài (`do` + `:groupId`)**
- [ ] Không có thanh breadcrumb (cả dòng, không còn padding rỗng); `setup`/`result` vẫn có.
- [ ] Back trình duyệt → modal "Bạn có chắc muốn thoát? Bài làm sẽ không được lưu."; "Ở lại" → URL giữ nguyên, đáp án
      còn, audio vẫn phát đúng vị trí, đồng hồ chạy tiếp; "Thoát" → lùi, audio DỪNG, `<audio>`/`<img>` gỡ khỏi DOM.
- [ ] Bấm link sidebar (desktop + drawer mobile) → modal; tương tự hai nút.
- [ ] Trang làm bài (`do` mọi trạng thái, dictation `:groupId`) KHÔNG có nút back trong trang, không breadcrumb.
- [ ] F5 / đóng tab / gõ URL khác → hộp thoại NATIVE của trình duyệt (sau khi đã bấm vào trang ít nhất 1 lần), kể cả khi CHƯA chọn câu nào.
- [ ] F5 → chọn "Tải lại" ở `do` full test sau ~2 phút → đồng hồ tiếp tục (~117'), không về 120'.
- [ ] Nộp tay → trang kết quả, KHÔNG modal, KHÔNG hộp thoại native. Dictation nộp → kết quả, không modal.
- [ ] `do` đang "Đang bắt đầu…" hoặc màn lỗi `practice-start` (vd GV ẩn đề sau khi mở trang đề) → Back/sidebar rời NGAY, không modal, không hộp thoại native.
- [ ] F5 / Back rồi Forward ở `result` → kết quả HIỆN LẠI (state nằm trong `history.state`); chỉ bookmark/tab mới mới về trang đề.
- [ ] Hết giờ tự nộp (part Đọc `timer=900`, hoặc hạ tạm hằng số ở local) → kết quả, KHÔNG modal; lặp lại khi modal đang mở → modal đóng, sang kết quả.
- [ ] Mount `do` phần Nghe → KHÔNG tự phát; phải bấm "Bắt đầu". Network: 1 `practice-start`/mount (prod build).
- [ ] setup → "Bắt đầu" → `do` không modal; result → "Luyện lại"/"Làm lại" → trang làm bài mới không modal.

**Hồi quy**
- [ ] Dictation: đề ẩn → lỗi nguyên văn không "Thử lại"; tắt mạng → có "Thử lại"; xoá token tab khác → về `/`.
- [ ] URL audio hết hạn/hỏng → refresh 1 lần, không vòng lặp request; answers giữ nguyên.
- [ ] `/dictation/history`, `/dictation/history/:id` đúng trang + breadcrumb.
- [ ] `/teacher/*` (lazy) chạy như cũ: đăng nhập, sửa đề (beforeunload của editor GV vẫn chạy), học sinh.

## Risk Assessment
| Rủi ro | Khả năng | Tác động | Đối sách |
|--------|----------|----------|----------|
| Thứ tự hàng sai → trang lịch sử mất breadcrumb | TB | TB | ca `/dictation/history/a1` trong verify |
| `[]` bị hiểu nhầm là "quên cấu hình" | Thấp | Thấp | comment ở bảng + ca verify `[]` ≠ `null` |
| TanStack lọt bundle HS | Thấp | Cao | `verify:student-bundle` |
| Modal không bật với Back trên một trình duyệt | Thấp | TB | manual test Chrome + Safari + Firefox |

## Security Considerations
- Không route public mới: mọi route con dưới `RequireIdentity` (NEVER #5). `noindex` không đổi.
- URL chỉ mang `examId`, `groupId`, `parts`, `timer` — không token, không đáp án.

## Next Steps
- PR `feat/practice-dictation-nested-routes` → `main`; deploy Vercel prod sau merge (không cần Supabase).
- Docs impact: minor (CLAUDE.md §7).
