# Phase 02 — Dark/light mode

## Context Links

- [plan.md](plan.md) · [brainstorm §2](../reports/brainstorm-260923-1330-typography-shell-dark-mode.md)
- `src/index.css` (`@custom-variant dark`, `.dark` ~dòng 158, `.theme-exam-neutral`, comment `@theme inline`)
- `vite.config.ts` `cspPlugin` (~dòng 57–71): `script-src 'self'` → **inline script bị chặn ở build**
- `scripts/verify-exam-theme-isolation.ts` (288 dòng — đã quá 200, KHÔNG nhồi thêm)

## Overview

- **Priority:** P2 · **Status:** ✅ hoàn thành · **Effort:** 3h · **Commit:** 97041ba
- Mặc định theo `prefers-color-scheme`; lựa chọn lưu localStorage; class `.dark` lên `<html>` trước first paint.
- Ship: store + hook + `<ThemeToggle/>` + `<ThemeClassSync/>`. Toggle chưa mount — phase 03 đặt vào khối tài khoản.

## Key Insights

1. **CSP chặn inline script** (`script-src 'self'`, chèn ở `apply: 'build'`). Hướng CSP-safe: file
   classic `public/theme-init.js` + `<script src="/theme-init.js"></script>` trong `<head>`, TRƯỚC
   module script. Cùng origin → `'self'` cho qua; classic (không `type=module`, không `defer`) → chặn
   render tới khi chạy xong → không nháy. Không dùng hash (phải tính lại mỗi lần sửa, dễ trôi).
2. **`.dark` hiện tại là bản xám shadcn gốc**: `--primary` gần trắng, THIẾU toàn bộ token `*-soft*`,
   `accent-pink*`, `success-soft*` → ở dark, active nav/badge sẽ vẫn dùng giá trị sáng của `:root`
   (nền cam nhạt trên nền tối). Phải khai đủ bộ, giữ họ cam thương hiệu.
3. **`dark:` ĐÃ rò được vào màn thi**: `ui/button.tsx` (đóng bao) có `dark:bg-input/30`,
   `dark:bg-destructive/60`…; `review-*` có `dark:text-emerald-*`. `.theme-exam-neutral` khai lại
   token nên MÀU NỀN token ổn, nhưng `dark:` utility vẫn bật vì selector `&:is(.dark *)` khớp mọi
   hậu duệ `<html class="dark">`. Cộng thêm `body` (`bg-background`) nằm NGOÀI wrapper → nền quanh bài thi tối.
4. Hai rào, cùng mục tiêu "màn thi luôn sáng":
   - **Route**: không gắn `.dark` khi `pathname` bắt đầu `/t/` — ở `theme-init.js` (lần tải đầu) và
     ở `<ThemeClassSync/>` (điều hướng SPA, vd `/j/:slug` → `/t/:token`). Lo được nền `body` + `color-scheme`.
   - **CSS cấu trúc**: `@custom-variant dark (&:is(.dark *):not(.theme-exam-neutral *))` — `dark:`
     không bao giờ khớp trong cây thi, kể cả khi rào route hỏng. Selector `:not()` phức hợp: Chrome 88+,
     Safari 9+, Firefox 84+ — đủ.
5. Hardcode màu (audit): chỉ 8 file. `review-*` đã có `dark:` variant; `text-white` trên nền
   destructive/avatar ổn cả hai mode; `dev-skip-listening-button` chỉ dev. Chart dùng `var(--color-border)`/
   `--chart-*` alias token → tự đổi. **Rủi ro thật nằm ở token `.dark`, không ở class hardcode.**
6. `theme-init.js` không đi qua bundler → không import được hằng số TS. Key `examinate:theme` lặp ở
   2 nơi; guard mới kiểm hai chuỗi khớp nhau (DRY bằng máy, không bằng trí nhớ).

## Requirements

- Functional: 2 trạng thái lưu (`light`|`dark`); không có key → theo OS và nghe `matchMedia` change.
  Reload giữ mode; xoá localStorage → theo OS. `/t/:token` luôn sáng.
- Non-functional: localStorage bọc try/catch (tái dùng `safeLocalStorage` ở `features/exam/use-answer-store`
  hoặc tự try/catch — KHÔNG sửa file exam). Không nháy màu lúc tải. Không dependency mới.

## Architecture

```
localStorage['examinate:theme'] ─┐
matchMedia(prefers dark) ────────┼─> resolve() ─> isExamRoute(pathname)? light : resolved
                                 │                 └─> <html>.classList.toggle('dark'), style.colorScheme
public/theme-init.js (lần đầu) ──┘   src/lib/theme/theme-class-sync.tsx (mỗi lần location/pref đổi)
ThemeToggle ─> setThemePreference() ─> ghi store + notify (useSyncExternalStore)
```

Dark token đề xuất (implementer chỉnh bằng mắt, kiểm tương phản chữ ≥ 4.5:1):
`--background oklch(0.17 0.015 260)`, `--card/--popover oklch(0.21 0.015 260)`, `--primary oklch(0.7 0.17 45)`
+ `--primary-foreground oklch(0.18 0.02 40)`, `--primary-soft oklch(0.3 0.07 40)` / `-border oklch(0.42 0.1 40)` /
`-foreground oklch(0.88 0.08 50)`; tương tự cho `accent-pink-soft*` (họ 85–90) và `success-soft*` (họ 155);
`--ring` = `--primary`. `:root { color-scheme: light }`, `.dark { color-scheme: dark }`,
`.theme-exam-neutral { color-scheme: light }`.

## Related Code Files

- Create: `public/theme-init.js` (~15 dòng, classic, try/catch toàn bộ)
- Create: `src/lib/theme/theme-preference-store.ts` (key, read/write try/catch, subscribe, `resolveTheme`, `isExamRoute`)
- Create: `src/lib/theme/theme-class-sync.tsx` (`useLocation` + store → áp class; render `null`)
- Create: `src/components/theme-toggle.tsx` (nút icon `Sun`/`Moon` lucide, `aria-label`, `aria-pressed`)
- Create: `scripts/verify-dark-mode-isolation.ts` + script `verify:dark-mode-isolation` trong `package.json`, thêm vào `verify:offline` VÀ `verify:all`
- Modify: `index.html` (1 thẻ script trong `<head>`), `src/index.css` (`@custom-variant`, `.dark` đủ bộ, `color-scheme`),
  `src/app.tsx` (mount `<ThemeClassSync/>` trong `BrowserRouter`, NGOÀI `<Routes>` — không chạm khối `/t/:token`), `package.json`
- Delete: không

## Implementation Steps

1. Viết `theme-preference-store.ts` (thuần, không React ngoài `useSyncExternalStore` wrapper `useThemePreference`).
2. Viết `public/theme-init.js` theo cùng luật (`/t/` → không gắn); comment trỏ về store TS.
3. `index.html`: `<script src="/theme-init.js"></script>` ngay sau `<meta robots>`.
4. `index.css`: đổi `@custom-variant`; bổ sung `.dark` đủ MỌI token `:root` trừ `--radius`, `--border-width-card`; `color-scheme` 3 chỗ. KHÔNG sửa giá trị trong `.theme-exam-neutral` (chỉ thêm `color-scheme`, không phải `--*`).
5. `theme-class-sync.tsx` + mount ở `app.tsx`. `theme-toggle.tsx` (dùng `buttonVariants` nếu cần Button-look; không bọc Radix).
6. `verify-dark-mode-isolation.ts` (dùng `scripts/lib/verify-harness.ts`), các phép kiểm:
   a. `@custom-variant dark` chứa `:not(.theme-exam-neutral *)`;
   b. tập tên `.dark` ⊇ tập tên `:root` (trừ 2 token hình học);
   c. `public/theme-init.js` và store TS cùng chứa key `examinate:theme` và luật `/t/`;
   d. `index.html` nạp `/theme-init.js` KHÔNG có `type="module"`/`defer`/`async`, và đứng trước `/src/main.tsx`;
   e. ĐỐI CHỨNG: mỗi regex tự thử trên một chuỗi sai mẫu (đúng phong cách guard hiện có).
7. Tạm mount toggle ở một trang dev để thử tay (gỡ trước commit) HOẶC thử bằng `localStorage.setItem` + reload.
8. `npm run build && npm run lint && npm run verify:offline`; build xong mở `dist/index.html` qua `vite preview`
   (CSP thật chỉ có ở build) — Console không có lỗi CSP.

## Todo List

- [x] Store + hook
- [x] `theme-init.js` + `index.html`
- [x] `index.css`: variant, `.dark` đủ bộ, color-scheme
- [x] `ThemeClassSync` mount ở `app.tsx`
- [x] `ThemeToggle`
- [x] Guard mới + đưa vào verify:offline/all
- [x] Preview build: CSP OK, `/theme-init.js` HTTP 200, đứng trước script module
- [ ] Soát tay dark: `/practice`, `/history/:id`, `/teacher/exams`, `/teacher/exams/:id/results`, chart dashboard — tương phản ≥4.5:1

## Success Criteria

- `vite preview`: set `dark` → reload → tối ngay khung đầu, Console sạch CSP.
- Xoá key → đổi OS theme → app đổi theo không cần reload.
- `/practice` dark → mở `/t/:token` (gõ URL và điều hướng SPA từ `/j/:slug`): `<html>` không có `.dark`, bài thi sáng y hệt.
- `verify:exam-theme-isolation` + `verify:dark-mode-isolation` xanh.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Inline script bị CSP chặn ở prod, dev vẫn chạy (lỗi chỉ thấy sau deploy) | Cao nếu làm inline | Cao | File `public/` + phép kiểm (d) + thử `vite preview` |
| `dark:` rò vào màn thi | TB | Cao | Hai rào (route + variant) + phép kiểm (a) |
| Token `.dark` thiếu → chữ vô hình/tương phản kém | TB | TB | Phép kiểm (b) + soát tay danh sách trang |
| `/j/:slug` tối rồi sang `/t/` sáng → giật | TB | Thấp | Q4 (đề xuất: `/j/` cũng giữ sáng — thêm `/j/` vào `isExamRoute`) |

## Security Considerations

Không thêm `unsafe-inline` vào CSP — đó là rào duy nhất chặn script lạ đọc localStorage (comment `cspPlugin`).
localStorage chỉ chứa `light|dark`, không dữ liệu học sinh.

## Next Steps

Phase 03 mount `<ThemeToggle/>` trong khối tài khoản sidebar (GV + HS).
