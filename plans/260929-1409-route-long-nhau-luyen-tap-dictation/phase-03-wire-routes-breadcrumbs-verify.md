# Phase 03 — Nối route + breadcrumb + verify + docs

## Context Links
- [plan.md](plan.md) · [phase 01](phase-01-practice-nested-routes.md) · [phase 02](phase-02-dictation-nested-routes.md)
- `src/components/app-shell/resolve-breadcrumbs.ts`, `app-shell-breadcrumb.tsx`, `scripts/verify-breadcrumbs.ts`,
  `scripts/verify-student-bundle.ts` (mỏ neo `routes/practice-shell.tsx` — không đổi)

## Overview
- Priority: P2 · Status: pending · Phụ thuộc cứng 01 + 02 (đã merge vào nhánh).
- Gắn cây route vào `app.tsx`, breadcrumb cho 5 route mới (tên đề là LINK về trang đề/chọn đoạn), cập nhật
  `verify:breadcrumbs`, CLAUDE.md §7, chạy verify + manual test.

## Key Insights
1. `BreadcrumbSegment.to` hiện là chuỗi tĩnh, crumb động luôn là text → không link được `/practice/:examId` từ
   `do`. **Refinement (không đảo quyết định):** `to` được chứa `:param` của pattern, resolver thay bằng
   `generatePath(to, match.params)`; crumb động được có `to` KHI KHÔNG phải crumb cuối. Bảng GV không đổi.
2. `resolveBreadcrumbs` khớp `.find()` tuần tự → `/dictation/:examId/:groupId` khớp NHẦM `/dictation/history/a1`
   nếu đứng trước. Hàng mới PHẢI thêm SAU hai hàng `/dictation/history*`.
3. `<Routes>` react-router tự xếp hạng (segment tĩnh > động) → `/dictation/history/:attemptId` thắng
   `/dictation/:examId/:groupId`; giữ cùng thứ tự trong JSX cho khỏi rối.
4. `verify:student-bundle` đi đồ thị import TĨNH từ `main.tsx` → file route mới import tĩnh trong `app.tsx` là
   đúng (HS cần ngay); chỉ cần không file nào import `@tanstack/react-query`. Script KHÔNG cần sửa.
5. `vercel.json` rewrite `/(.*)` → `index.html`, asset tuyệt đối (`/theme-init.js`, `/src/main.tsx`) → deep link
   `/practice/x/do` chạy được trên prod. Không đổi config.

## Requirements
Breadcrumb (nhãn động = tên đề, set ở layout):

| Pattern | Crumbs |
|---------|--------|
| `/practice/:examId/setup` | Luyện tập thi → `/practice` · {tên đề} → `/practice/:examId` · Chọn part |
| `/practice/:examId/do` | … · {tên đề} → `/practice/:examId` · Làm bài |
| `/practice/:examId/result` | … · {tên đề} → `/practice/:examId` · Kết quả |
| `/dictation/:examId/:groupId` | Luyện nghe điền từ → `/dictation` · {tên đề} → `/dictation/:examId` · Nghe điền |
| `/dictation/:examId/:groupId/result` | … · {tên đề} → `/dictation/:examId` · Kết quả |

## Architecture
```
<Route element={<RequireIdentity><PracticeShell/></RequireIdentity>}>
  /practice                     Practice
  /practice/:examId             PracticeExamPage (layout)
    index | setup | do | result
  /dictation                    DictationHub
  /dictation/history            DictationHistoryPage
  /dictation/history/:attemptId DictationAttemptPage
  /dictation/:examId            DictationExamLayout
    index | :groupId | :groupId/result
  /history, /history/:attemptId (không đổi)
```
Resolver: `matchPath` → `params` → mỗi segment `to` → `generatePath(to, params)`.

## Related Code Files
**Sửa**
- `src/app.tsx` — route lồng nhau; import route mới; viết lại comment "doing/review KHÔNG có URL riêng"
- `src/routes/student-breadcrumbs.ts` — 5 hàng mới, đúng thứ tự (practice sau `/practice/:examId`; dictation sau history)
- `src/components/app-shell/resolve-breadcrumbs.ts` — `to` có `:param` + dynamic có `to` tuỳ chọn; doc-comment
- `scripts/verify-breadcrumbs.ts` — ca mới + nhóm kiểm link (xem Steps); sửa số đếm ĐỐI CHỨNG `CASES.length === 25`
- `CLAUDE.md` §7 — thêm 1–2 câu: mỗi bước có URL; F5 ở `/practice/:examId/do` tự gọi lại `practice-start`
  (cùng hàng, đồng hồ server); kết quả qua `history.state`. §10 không thêm hàng (không thuộc plan pivot).

**Không sửa:** `scripts/verify-student-bundle.ts`, `verify-practice-flow.ts` (hợp đồng HTTP), `docs/deployment.md`
(deploy frontend như cũ), `docs/journals/*` (lịch sử).

## Implementation Steps
1. `resolve-breadcrumbs.ts`: giữ `match` từ `matchPath`, thay `to` qua `generatePath`; type dynamic `{ kind: 'dynamic'; to?: string }`.
2. `student-breadcrumbs.ts`: thêm 5 hàng như bảng.
3. `verify-breadcrumbs.ts`:
   - Nhóm 1 thêm ca: `/practice/e1/setup` (null + nhãn), `/practice/e1/do` (nhãn), `/practice/e1/result` (nhãn),
     `/dictation/e1/g1` (nhãn), `/dictation/e1/g1/result` (nhãn); giữ ca `/dictation/history/a1` → nhãn lịch sử (chống sai thứ tự).
   - Cập nhật số ca đối chứng + câu mô tả.
   - Nhóm 3: đổi thành "crumb động CUỐI không có `to`"; crumb động giữa được có `to`.
   - Nhóm 5 MỚI: `/practice/e1/do` crumb[1].to === `/practice/e1`; `/dictation/e1/g1/result` crumb[1].to ===
     `/dictation/e1`; mọi `to` sau resolve không còn `:`; ĐỐI CHỨNG: một pattern cố ý thiếu param → phép kiểm bắt được.
4. `app.tsx`: gắn cây route; xoá import `Dictation`, thêm route mới.
5. `CLAUDE.md` §7.
6. Chạy verify (dưới) + manual test.

## Todo List
- [ ] resolve-breadcrumbs.ts (param trong `to`)
- [ ] student-breadcrumbs.ts (5 hàng, đúng thứ tự)
- [ ] verify-breadcrumbs.ts (ca mới, nhóm 3 sửa, nhóm 5 mới, số đếm)
- [ ] app.tsx cây route + comment
- [ ] CLAUDE.md §7
- [ ] Verify tự động xanh
- [ ] Manual test đủ checklist

## Success Criteria — lệnh verify
```
npx tsc -b
npx eslint .
npm run build
npm run verify:breadcrumbs
npm run verify:student-bundle
npm run verify:offline            # gồm client-key, timer-math, listening-timeline, dark-mode-isolation, …
npm run verify:practice-flow      # cần local Supabase; hợp đồng không đổi — chạy để chắc
find src -name '*.ts*' -newer plans/260929-1409-route-long-nhau-luyen-tap-dictation/plan.md | xargs wc -l   # mọi file < 200
```

### Manual test (`npm run dev`, local Supabase)
- [ ] Mỗi URL bookmark/mở tab mới được: `/practice/:id`, `/setup?parts=5`, `/do`, `/do?parts=5&timer=900`,
      `/result` (không state → về trang đề), `/dictation/:id`, `/dictation/:id/:groupId`, `/:groupId/result` (→ chọn đoạn).
- [ ] Back lùi đúng một bước: setup → index; do → setup (part) / index (full); result → setup/index (KHÔNG về bài đã nộp);
      `:groupId` → chọn đoạn; `:groupId/result` → chọn đoạn; chọn đoạn → hub `/dictation`.
- [ ] Rời `do` (Back/breadcrumb/sidebar) giữa lúc nghe → audio DỪNG, DevTools không còn `<audio>`/`<img>` của bài.
- [ ] Rời `:groupId` giữa lúc phát → audio dừng, ảnh Part 1 gỡ khỏi DOM.
- [ ] F5 ở `do` full test sau ~2 phút → đồng hồ tiếp tục (~117'), không về 120'; Network: 1 `practice-start`/mount (prod build).
- [ ] Mount `do` phần Nghe → KHÔNG tự phát; phải bấm "Bắt đầu".
- [ ] Bấm crumb tên đề từ `do`/`setup`/`result` → về `/practice/:id` (tab Thông tin); từ `:groupId` → chọn đoạn.
- [ ] Query sai → về trang đề: `parts=0`, `parts=8`, `parts=abc`, `timer=123`, `do?timer=900`, `parts=1&timer=900`, part không có trong đề.
- [ ] `beforeunload` hiện khi F5 ở `do` đã chọn ≥1 câu; không hiện khi chưa chọn.
- [ ] Nộp → kết quả; "Luyện lại" → `do` mới; `/dictation` "Làm lại" → ô trống.
- [ ] Dictation: đề ẩn (`is_disabled`) → lỗi nguyên văn không có "Thử lại"; tắt mạng → có "Thử lại"; xoá token tab khác → về `/`.
- [ ] Để tab dictation quá hạn URL (hoặc sửa path hỏng) → refresh 1 lần, không vòng lặp request.
- [ ] `/dictation/history` và `/dictation/history/:id` vẫn đúng trang + breadcrumb.

## Risk Assessment
| Rủi ro | Khả năng | Tác động | Đối sách |
|--------|----------|----------|----------|
| Thứ tự hàng breadcrumb sai → history hiện nhãn đề | TB | TB | ca `/dictation/history/a1` trong verify |
| `generatePath` ném khi thiếu param | Thấp | TB | nhóm 5 probe mọi pattern |
| Đổi quy ước "crumb động không link" làm vỡ bảng GV | Thấp | Thấp | GV không dùng `to` có param; verify chạy cả 2 bảng |
| TanStack lọt bundle HS | Thấp | Cao | `verify:student-bundle` |

## Security Considerations
- Không route public mới: mọi route con nằm dưới `RequireIdentity` (NEVER #5). `noindex` không đổi.
- Không thêm dữ liệu nhạy cảm vào URL (chỉ `examId`, `groupId`, `parts`, `timer`).

## Next Steps
- PR `feat/practice-dictation-nested-routes` → `main`; deploy Vercel prod sau merge (không cần Supabase).
- Docs impact: minor (CLAUDE.md §7). Nếu user không chấp nhận mất bộ lọc hub dictation → phase phụ `useSearchParams`.
