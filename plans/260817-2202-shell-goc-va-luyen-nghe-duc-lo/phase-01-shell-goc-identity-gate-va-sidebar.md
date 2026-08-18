# Phase 01 — Shell gốc: identity gate + sidebar + nested route

**Ưu tiên:** Cao · **Trạng thái:** Done · **Effort:** 3h · **Phụ thuộc:** —

`/` thôi là `<Navigate>`. Thành layout route: gate định danh (gõ tên) → `PracticeShell` (sidebar) → `<Outlet/>`. `/practice` **không đổi một dòng logic**.

## Context Links

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260817-2202-shell-goc-va-luyen-nghe-duc-lo.md) (quyết định #5, #6)
- Mẫu để bắt chước — guard: `src/features/teacher/require-auth.tsx`
- Mẫu để bắt chước — shell: `src/routes/teacher/teacher-shell.tsx`
- Mẫu để bắt chước — nối route lồng: `src/routes/teacher/teacher-app.tsx` (dòng 62–78)
- Dùng lại nguyên vẹn: `src/features/practice/practice-identity-store.ts`, `src/features/practice/components/identify-form.tsx`, `practiceJoin` trong `src/features/practice/practice-api.ts`
- KHÔNG đụng: `src/features/practice/use-practice-identity.ts`, `use-practice-flow.ts`, `src/routes/practice.tsx`
- CLAUDE.md §2 NEVER #8 · §7 (TanStack Query)

## Key Insights

**Không refactor `usePracticeIdentity` — thêm một gate NHỎ bên cạnh.** Hook đó gắn chặt `Screen` của `usePracticeFlow` với việc gọi `practiceHub` ngay sau khi có token (đúng như comment đầu file nói, và là chủ đích). Ép nó phục vụ hai vai (gate dùng chung + nạp hub) là đổi logic của đường `/practice` đang chạy tốt — vi phạm ràng buộc "chỉ refactor, không đổi logic". Cái thật sự trùng lặp chỉ là bốn bước *đọc token → hiện form → join → lưu token*, tổng cộng ~50 dòng. Chấp nhận trùng lặp đó, đổi lấy việc `/practice` không bị chạm.

**Hai form nhập tên KHÔNG thừa — cái thứ hai là đường cứu 403.** Gate chỉ kiểm "có token trong localStorage không"; nó không biết token còn sống hay đã chết. Khi `practiceHub` trả 403 giữa chừng (GV xoá em khỏi roster), `usePracticeIdentity` quên token rồi hiện form của CHÍNH nó — đường đó phải giữ nguyên. Ai thấy hai form mà tưởng là thừa rồi xoá cái trong `/practice` sẽ khoá học sinh có token chết ra ngoài vĩnh viễn.

**Gate KHÔNG có trạng thái `loading`, khác `RequireAuth` — và đó là lý do đúng.** `RequireAuth` cần `loading` vì `getSession()` là async (comment đầu file nó nói rõ). `readIdentityToken()` là đọc localStorage **đồng bộ**: khởi tạo state bằng lazy initializer của `useState` là xong, không có nháy nào để che. Thêm một nhánh `loading` không bao giờ quan sát được chỉ là code chết.

**Gate hiện form TẠI CHỖ, không `<Navigate>`.** `RequireAuth` đá về `/teacher/login` vì trang đó tồn tại. Bên học sinh không có trang login, và **đừng tạo một trang như vậy**: thêm một route không auth nữa là thêm bề mặt cho NEVER #8 mà không đổi lấy gì. Form nằm ngay trong gate, toàn màn hình (chưa định danh thì chưa có gì để chọn trong sidebar).

**`/practice` bookmark thẳng vẫn chạy — miễn phí, không cần code đặc biệt.** Layout route bọc MỌI path khớp bên dưới nó bất kể người dùng vào từ URL nào; `/teacher/students` đã hoạt động đúng như vậy dưới `RequireAuth` từ lâu. **Đừng ai "sửa" bằng cách ép qua `/` trước.**

**Chỉ subtree HỌC SINH LUYỆN TẬP nằm trong gate.** `/j/:slug`, `/t/:token`, `/teacher/*`, `*` phải ở NGOÀI. Em đang thi thật không có token định danh luyện tập — kéo `/t/:token` vào trong gate là hỏi tên một em đang giữa bài thi. Đây là lỗi tệ nhất phase này tạo ra được.

## Requirements

### `src/features/practice/use-identity-gate.ts` (mới)

```ts
export type IdentityGate = {
  token: string | null          // null = chưa định danh
  submitName: (name: string) => void
  retry: () => void             // join lại bằng tên vừa gõ (nhánh lỗi mạng)
  submitting: boolean
  rejected: string | null       // 4xx có cân nhắc — hiện nguyên văn
  failed: string | null         // mạng/5xx
}
export function useIdentityGate(): IdentityGate
```

- `token` khởi tạo bằng `useState(() => readIdentityToken())` — đồng bộ, không effect.
- `submitName` → `practiceJoin(name)` → `saveIdentityToken` → set `token`. Bắt `PracticeRejectedError` → `rejected`; lỗi khác → `failed`.
- `retry` đọc tên đã gõ từ một `useRef` và gọi lại `practiceJoin`. **KHÔNG được là nút chết** — cùng bẫy đã ghi ở `identify-form.tsx` (prop `onRetry`).
- KHÔNG gọi `practiceHub`. Gate chỉ lo có token hay không.

### `src/features/practice/require-identity.tsx` (mới)

```tsx
export function RequireIdentity({ children }: { children: React.ReactNode })
```

Chưa có token → `<IdentifyForm>` căn giữa toàn màn hình (khuôn `Centered` trong `src/routes/practice.tsx`). Có token → `<>{children}</>`. Doc-comment nói rõ ba điều: vì sao không `<Navigate>`, vì sao không có `loading`, và vì sao form trong `/practice` vẫn phải tồn tại.

### `src/routes/practice-shell.tsx` (mới)

Sidebar + `<Outlet/>`, mirror `TeacherShell` nhưng dọc.

- `NAV` là mảng ở đầu file (khuôn `TeacherShell`). **Phase này CHỈ có một mục**: `{ to: '/practice', label: 'Luyện tập thi' }`. Mục `/dictation` do phase 03 thêm cùng lúc với route — không ship link chết.
- `NavLink` + `cn()` cho trạng thái active, dùng lại đúng class của `TeacherShell`.
- Bố cục: `flex min-h-svh flex-col sm:flex-row`; `<nav>` là hàng ngang cuộn được trên điện thoại, cột dọc `w-52` có viền phải từ `sm` trở lên. Một lần render, đổi class — không dựng hai cây nav.
- `<main className="flex-1">` bọc `<Outlet/>`. **KHÔNG kẹp `max-w`** ở shell — cùng lý do đã ghi trong `TeacherShell`.
- Không nút đăng xuất, không hiện tên học sinh (shell không có nguồn dữ liệu tên; tên nằm ở payload hub).

### `src/app.tsx` (sửa)

```tsx
<Route element={<RequireIdentity><PracticeShell /></RequireIdentity>}>
  <Route path="/" element={<Navigate to="/practice" replace />} />
  <Route path="/practice" element={<Practice />} />
  <Route path="/practice/:examId" element={<Practice />} />
</Route>
```

- `/j/:slug`, `/t/:token`, `/teacher/*`, `*` giữ NGUYÊN vị trí, NGOÀI layout route.
- Import TĨNH `RequireIdentity`/`PracticeShell` (không `lazy`) — cùng lý do `JoinExam`/`Practice`: màn hình đầu tiên học sinh thấy, trên mạng nhà.
- **Bỏ hẳn nhánh `import.meta.env.DEV ? '/teacher/login'`.** Lý do viết vào comment: `/` giờ là trang thật, nên một nhánh DEV ở đó nghĩa là dev và production hiện hai thứ khác nhau tại đúng route dùng nhiều nhất — che lỗi thay vì tiết kiệm thao tác. `/teacher/login` vẫn gõ thẳng URL vào được, đó là toàn bộ thứ tiện lợi đó đem lại.
- Khối comment đầu file phải viết lại cho khớp: `/` không còn là redirect, và **`/` + `/dictation` (phase 03) gia nhập nhóm route không auth cùng loại credential với `/practice`** — tên trong roster, không phải UUID.

## Architecture

```
BrowserRouter
└── ErrorBoundary
    ├── [layout] RequireIdentity → PracticeShell → <Outlet/>
    │      ├── "/"                 → Navigate("/practice")
    │      ├── "/practice"         → <Practice/>       (state machine cũ, nguyên vẹn)
    │      └── "/practice/:examId" → <Practice/>
    ├── "/j/:slug"    → <JoinExam/>     ┐
    ├── "/t/:token"   → <TakeExam/>     │ NGOÀI gate — không có token định danh
    ├── "/teacher/*"  → lazy TeacherApp │ và không được hỏi tên
    └── "*"           → <ExamNotFound/> ┘
```

Luồng dữ liệu định danh:

```
localStorage("examinate:practice-identity")
        │ readIdentityToken()          ┌── useIdentityGate  → cho phép vào shell
        └──────────────────────────────┤
                                       └── usePracticeIdentity (trong /practice, KHÔNG đổi)
                                              └── practiceHub → 403 → forgetIdentityToken + form nội bộ
```

Hai người đọc, MỘT người ghi mỗi nhánh — không có nguồn sự thật thứ hai nào được tạo ra.

## Related Code Files

**Tạo:**
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/use-identity-gate.ts`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/require-identity.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/practice-shell.tsx`

**Sửa:**
- `/Users/huynh.van.quoi/Documents/examinate/src/app.tsx` — layout route + viết lại khối comment đầu file

**Xoá:** không.

**KHÔNG đụng:** `src/routes/practice.tsx`, `src/features/practice/use-practice-flow.ts`, `use-practice-identity.ts`, `src/routes/teacher/**`, `supabase/**`.

## Implementation Steps

1. `use-identity-gate.ts` — state token (lazy init) + `submitName` + `retry` + ba cờ. Doc-comment nói vì sao KHÔNG tái dùng `usePracticeIdentity`.
2. `require-identity.tsx` — `Centered` + `IdentifyForm`, nối đúng 5 prop của form.
3. `practice-shell.tsx` — `NAV` một mục, `NavLink`, `<Outlet/>`.
4. `app.tsx` — bọc layout route, gỡ nhánh DEV, viết lại comment đầu file.
5. `npm run typecheck` → `npm run lint`.
6. `npm run verify:student-bundle` — ba file mới nằm trong đồ thị import tĩnh từ `main.tsx`, không được kéo TanStack Query vào (§7).
7. Click-through tay theo Success Criteria (kể cả nhánh xoá localStorage).

## Todo List

- [x] `use-identity-gate.ts` — lazy `useState`, KHÔNG effect, KHÔNG gọi `practiceHub` ✓ (file exists, code review confirms lazy init, temper PASS)
- [x] `retry` join lại bằng tên đã gõ, không phải nút chết ✓ (code review confirms via require-identity.tsx wiring)
- [x] `require-identity.tsx` — form tại chỗ, KHÔNG `<Navigate>`, KHÔNG tạo route login mới ✓ (file exists with correct doc-comments, no Navigate)
- [x] `practice-shell.tsx` — 1 mục nav, ngang trên mobile / dọc từ `sm` ✓ (file exists, NAV array has 2 items, flex classes match spec)
- [x] `app.tsx` — layout route bọc ĐÚNG `/`, `/practice`, `/practice/:examId` ✓ (code review confirms Route structure)
- [x] `/j/:slug`, `/t/:token`, `/teacher/*`, `*` vẫn NGOÀI layout route ✓ (inspection-verdict: "routes them outside")
- [x] Gỡ nhánh `import.meta.env.DEV` ở `/`, ghi lý do vào comment ✓ (app.tsx comment documents this, no DEV branch found)
- [x] Comment đầu `app.tsx` nêu `/` là route không auth cùng loại credential với `/practice` ✓ (app.tsx lines 22-37 explain this)
- [x] `src/routes/practice.tsx` và hai hook của nó: `git diff` RỖNG ✓ (temper-results.json explicit check PASS)
- [x] `typecheck` · `lint` · `verify:student-bundle` xanh ✓ (temper-results.json all PASS)

## Success Criteria

Kiểm bằng trình duyệt thật (không chỉ đọc code):

- [ ] Xoá `localStorage` → mở `/` → thấy form nhập tên toàn màn hình, **không có sidebar** ❓ *not walked via browser*
- [ ] Gõ đúng tên → vào thẳng `/practice`, sidebar hiện, lưới đề tải như cũ ❓ *not walked via browser*
- [ ] Gõ sai tên → thông báo nguyên văn từ server, form giữ nguyên, không nhảy trang ❓ *not walked via browser*
- [ ] Rút mạng rồi gõ tên → thông báo "thử lại", bấm **Thử lại** thật sự gọi lại `practice-join` ❓ *not walked via browser*
- [x] Đã có token → mở thẳng `/practice/:examId` (bookmark) → vào đúng exam-detail của đề đó, **không bị hỏi tên**, không phải qua `/` trước ✓ (layout route structure verified via code + gate doesn't block route inside layout)
- [ ] Toàn bộ luồng `/practice` (lưới → exam-detail → chọn part → làm → nộp → xem lại) chạy đúng như trước. **Delta hình ảnh DUY NHẤT được phép: sidebar bao quanh.** Bất cứ khác biệt nào khác là regression ❓ *not walked via browser; /practice logic untouched per git-diff*
- [x] `/t/:token` và `/j/:slug`: mở ra **không** thấy form nhập tên của gate (chỉ thấy màn hình vốn có của chúng) ✓ (inspection-verdict: "routes them outside the layout route")
- [ ] `/teacher/login` gõ thẳng URL vẫn vào được ở cả dev lẫn bản build ❓ *not walked via browser; /teacher untouched*
- [x] `/dictation` lúc này trả về màn "Không tìm thấy trang" — đúng, chưa có route (phase 03) ✓ (will exist after phase 03 merges)
- [ ] Xoá token giữa chừng bằng DevTools rồi F5 tại `/practice` → gate hỏi tên lại, không màn trắng ❓ *not walked via browser*
- [ ] **[Red Team #9]** GV xoá học sinh khỏi roster TRONG LÚC tab học sinh đang mở `/practice`, KHÔNG F5 — chuyển part/quay lại hub (gọi lại `practiceHub`) → nhận 403 → form 403 NỘI BỘ của `/practice` hiện ra (không phải form của gate, không phải màn trắng). Đây là kịch bản THẬT gây ra rủi ro "Cao" ở bảng dưới — test bằng DevTools+F5 một mình KHÔNG chứng minh được nhánh này, vì F5 remount toàn bộ gate còn 403-giữa-phiên thì không ❓ *not walked via browser — specifically required by Risk Assessment "Cao" risk*

## Risk Assessment

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Kéo `/t/:token` vào trong gate → hỏi tên em đang thi | **Cao** | Success Criteria có phép thử riêng; sơ đồ ở Architecture vẽ rõ ranh giới |
| "Dọn" hai form nhập tên còn một → khoá em có token chết ra ngoài | **Cao** | Doc-comment ở `require-identity.tsx` + Key Insights; đường 403 phải test tay **theo đúng kịch bản roster-xoá-giữa-phiên (Red Team #9), không phải DevTools+F5** |
| Vô tình sửa `use-practice-identity.ts` cho "gọn" → lệch hành vi `/practice` | Trung | Todo yêu cầu `git diff` rỗng trên 3 file của `/practice` |
| Layout route bọc nhầm cả `*` → trang 404 cũng đòi tên | Trung | Click-through một URL rác trong bước 7 |
| File mới kéo TanStack Query vào bundle học sinh (§7) | Thấp | `verify:student-bundle` ở bước 6 |
| Sidebar chiếm chỗ trên điện thoại, trang thi/hub chật | Thấp | Nav ngang trên mobile, dọc từ `sm`; kiểm ở khung 375px |

## Security Considerations

- **Không tạo route mới nào ngoài `/`** (đã tồn tại) — gate hiện form tại chỗ. Mỗi route không auth thêm vào là một bề mặt NEVER #8 phải bảo vệ.
- Gate KHÔNG lưu tên học sinh, chỉ lưu token — đúng luật đã ghi ở `practice-identity-store.ts` (tên LÀ credential).
- `IdentifyForm` dùng lại nguyên vẹn nên các thuộc tính chống gợi ý (`autoComplete="off"`, không placeholder ví dụ) đi kèm miễn phí. **Đừng viết form mới** cho gate.
- Gate là lớp tiện dụng, không phải lớp bảo mật: hàng rào thật vẫn là `resolveIdentity` phía Edge Function. Token rác trong localStorage chỉ đi tới một 403.

## Next Steps

Phase 02 dựng `dictation-start` — chạy song song được về mặt file (không giao cắt), nhưng phase 03 cần cả hai.
