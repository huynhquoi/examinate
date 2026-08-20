# Phase 01 — Design token + cô lập `/t/:token`

## Context Links

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260818-1100-ui-pastel-redesign.md)
- [CLAUDE.md](../../CLAUDE.md) §2 (NEVER), §6 (audio: ẩn native controls), §7 (TanStack Query), §9
- File chạm: `src/index.css`, `src/app.tsx`, `src/components/ui/*`, `scripts/verify-exam-theme-isolation.ts`, `package.json`
- Sản phẩm phụ: `design-usage.md` (cùng thư mục plan) — bảng công thức look cho phase 02–06

## Overview

- **Priority:** P1 — chặn toàn bộ 5 phase còn lại
- **Status:** ⚪ chưa
- **Effort:** M (~3h)

Đặt bộ token pastel vào `:root`, dựng **scope `.theme-exam-neutral`** giữ nguyên bộ token cũ cho
`/t/:token`, thêm 6 shadcn primitive, chốt quy ước icon, và viết guard cưỡng chế cả bộ.

**Không sửa một file route/feature nào ở phase này.** Sau phase này toàn app đã đổi màu (vì token
đổi), nhưng layout chưa đổi — đó là trạng thái trung gian có chủ đích, và `/t/:token` phải KHÔNG đổi
gì ngay từ lúc đó.

## Key Insights

**1. `@theme inline` (đã có sẵn ở `index.css` dòng 6) là thứ làm cho việc cô lập khả thi.**
Với `inline`, Tailwind sinh `background-color: var(--primary)` tại chỗ dùng, chứ không nướng giá trị
lúc build. Nghĩa là ghi đè `--primary` ở một phần tử tổ tiên **có hiệu lực lúc chạy** cho cả cây con
— đúng cơ chế `.dark` đang dùng. Đổi `@theme inline` thành `@theme` là phá hỏng phase này; đừng.

**2. `/t/:token` dùng CHÍNH những token sắp đổi.** Đo được, không phải phỏng đoán:

| File trong đóng bao `/t/:token` | Token nó tiêu thụ |
|---|---|
| `answer-options.tsx` | `bg-primary` ← **đáp án ĐANG CHỌN**, `bg-accent`, `border-border`, `ring-ring`, `rounded-lg` |
| `question-group.tsx` | `bg-card`, `bg-muted`, `border-border`, `rounded-xl` |
| `listening-start-screen.tsx` | `bg-card`, `bg-muted`, `bg-primary`, `rounded-lg/xl/full` |
| `review-question-card.tsx` | `bg-destructive`, `bg-muted`, `border-border`, `rounded-lg` |
| `button.tsx` | `bg-primary`, `bg-accent`, `bg-secondary`, `ring-ring`, `rounded-md` |

Đổi `--primary` sang xanh pastel mà không cô lập = **ô đáp án đang chọn trong bài thi thật đổi từ
gần-đen sang xanh**. Đó là đúng thứ phạm vi loại trừ cấm.

**3. Cô lập theo hướng NGƯỢC lại mới đúng: mặc định là pastel, `/t/:token` là ngoại lệ.**
Bọc theme mới vào 5 wrapper cho 5 nhánh route cũng chạy, nhưng ngoại lệ khi đó là **im lặng**: trang
mới thêm sau này quên wrapper thì ra màu xám mà không ai biết. Đảo lại thì trang mới mặc định đúng,
còn ngoại lệ duy nhất nằm ở **một** chỗ trong `app.tsx` và có guard canh.

**4. 8 file dùng chung KHÔNG cần sửa gì — và đó là kết quả, không phải sự né tránh.**
Chúng nằm trong cả đóng bao `/t/:token` lẫn đường đi của `/practice`:

```
src/components/ui/button.tsx
src/features/exam/components/answer-options.tsx      ← practice-session, practice-two-phase-session (gián tiếp)
src/features/exam/components/passage-panel.tsx
src/features/exam/components/question-group.tsx      ← practice-session, practice-two-phase-session, listening-playback-view
src/features/result/components/answer-review.tsx     ← practice-review
src/features/result/components/review-group-card.tsx
src/features/result/components/review-navigator.tsx
src/features/result/components/review-question-card.tsx
```

Vì chúng chỉ dùng token, cùng một file render **pastel bo 14px** trong `/practice` và **xám bo 10px**
trong `/t/:token`. Không `if`, không prop `variant`, không bản sao. Đây là DRY đúng nghĩa.

**Hệ quả kèm theo, phải chấp nhận có ý thức:** `review-question-card.tsx` và
`review-navigator.tsx` đang hardcode `emerald-*` / `red-*` cho đúng/sai. Chúng **giữ nguyên** →
`/practice` review sẽ dùng emerald cũ chứ không dùng token `--success` pastel mới. Mục tiêu
"không còn hex/palette hardcode ngoài `index.css`" của brainstorm có **ngoại lệ 8 file này**, được
ghi ở đây thay vì để phase 07 phát hiện rồi phá băng.

**5. Bề rộng viền 1.5px không có utility Tailwind sẵn.** Nướng `border-[1.5px]` vào **base class của
`Card`** — một chỗ duy nhất. Đừng rải `border-[1.5px]` ra 59 file.

**6. `lucide-react` sẽ vào bundle trang thi.** `main.tsx` import TĨNH `JoinExam`/`PracticeShell`/
`Practice`/`Dictation`. Tree-shake theo từng icon (~0.5–1 kB/icon) nên không đáng lo, nhưng
`verify:student-bundle` in ra kB chunk trang thi — **ghi lại con số trước khi bắt đầu** để phase 07
đối chiếu.

## Requirements

### Functional
- `:root` mang bộ token pastel (bảng ở §Architecture).
- `.theme-exam-neutral` khai lại **đủ mọi custom property mà `:root` khai**, với **giá trị y hệt
  `index.css` hiện tại** (git `HEAD` lúc bắt đầu phase).
- `app.tsx` render `/t/:token` bên trong phần tử mang class đó.
- 6 primitive mới: `card`, `badge`, `input`, `label`, `textarea`, `table`.
- `npm run verify:exam-theme-isolation` chạy được, đưa vào `verify:offline` + `verify:all`.

### Non-functional
- Không thêm dependency (`lucide-react`, `radix-ui`, `class-variance-authority`, `tailwind-merge` đã có).
- Không đụng `.dark` block (app chưa dùng dark mode; giữ nguyên, đừng "dọn").
- Không đổi `@theme inline` thành `@theme`.

## Architecture

### Bảng token `:root` mới

Chuyển đổi hex → oklch theo ramp Tailwind v4 (nhất quán với `baseColor: slate` ở `components.json`).

| Token | Giá trị mới | Cũ | Vai trò |
|---|---|---|---|
| `--radius` | `0.875rem` | `0.625rem` | 14px. Kéo theo `sm/md/lg/xl` = 10/12/14/18px |
| `--background` | `oklch(1 0 0)` | *(giữ)* | |
| `--foreground` | `oklch(0.208 0.042 265.755)` | `oklch(0.145 0 0)` | slate-900, ngả xanh rất nhẹ |
| `--card` / `--popover` | `oklch(1 0 0)` | *(giữ)* | card LUÔN trắng — trục của phong cách |
| `--card-foreground` / `--popover-foreground` | `oklch(0.208 0.042 265.755)` | | |
| `--primary` | `oklch(0.623 0.214 259.815)` | `oklch(0.205 0 0)` | #3B82F6 blue-500 — CTA, Listening |
| `--primary-foreground` | `oklch(0.985 0 0)` | *(giữ)* | |
| `--primary-soft` | `oklch(0.932 0.032 255.585)` | *(mới)* | #DBEAFE — nền tag/badge Listening |
| `--primary-soft-border` | `oklch(0.882 0.059 254.128)` | *(mới)* | #BFDBFE |
| `--primary-soft-foreground` | `oklch(0.488 0.243 264.376)` | *(mới)* | blue-700 — chữ trên nền soft |
| `--accent-pink` | `oklch(0.656 0.241 354.308)` | *(mới)* | #EC4899 — CTA phụ, Reading |
| `--accent-pink-soft` | `oklch(0.948 0.028 342.258)` | *(mới)* | #FCE7F3 |
| `--accent-pink-soft-border` | `oklch(0.899 0.061 343.231)` | *(mới)* | #FBCFE8 |
| `--accent-pink-soft-foreground` | `oklch(0.525 0.223 3.958)` | *(mới)* | pink-700 |
| `--success-soft` | `oklch(0.962 0.044 156.743)` | *(mới)* | #DCFCE7 |
| `--success-soft-border` | `oklch(0.871 0.15 154.449)` | *(mới)* | #86EFAC |
| `--success-soft-foreground` | `oklch(0.527 0.154 150.069)` | *(mới)* | green-700 |
| `--secondary` / `--muted` | `oklch(0.984 0.003 247.858)` | `oklch(0.97 0 0)` | slate-50 |
| `--accent` | `oklch(0.968 0.007 247.896)` | `oklch(0.97 0 0)` | slate-100 — hover |
| `--secondary-foreground` / `--accent-foreground` | `oklch(0.208 0.042 265.755)` | | |
| `--muted-foreground` | `oklch(0.554 0.046 257.417)` | `oklch(0.556 0 0)` | slate-500 |
| `--border` / `--input` | `oklch(0.884 0.021 255.5)` | `oklch(0.922 0 0)` | tương phản cao hơn — viền gánh vai shadow |
| `--ring` | `oklch(0.623 0.214 259.815)` | `oklch(0.708 0 0)` | focus ring xanh |
| `--destructive` | `oklch(0.577 0.245 27.325)` | *(giữ nguyên)* | §CLAUDE giữ semantic đỏ |

9 token mới (`*-soft*`) phải được đăng ký trong `@theme inline` để sinh utility:
`--color-primary-soft`, `--color-primary-soft-border`, … → dùng được `bg-primary-soft`,
`border-primary-soft-border`, `text-primary-soft-foreground`.

### Khối cô lập

```css
/* index.css, ngay sau :root */
.theme-exam-neutral {
  display: contents;   /* KHÔNG sinh box → zero delta layout (sticky header, min-h-svh giữ nguyên) */
  /* … khai lại NGUYÊN VĂN 20 property của :root ở commit trước phase này … */
}
```

`display: contents` xoá box nhưng phần tử **vẫn nằm trong cây thừa kế**, nên custom property vẫn
truyền xuống. Nếu vì lý do nào đó gặp bất thường: bỏ `display: contents`, để `<div>` block thường —
`min-h-svh` và `sticky top-0` của `exam-header`/`listening-header` không bị ảnh hưởng vì div thường
không tạo scroll container hay containing block mới. **Ghi lại lựa chọn nếu phải đổi.**

```tsx
// app.tsx — thay đổi DUY NHẤT ở file này
<Route
  path="/t/:token"
  element={<div className="theme-exam-neutral"><TakeExam /></div>}
/>
```

### Luồng dữ liệu (CSS cascade)

```
:root  ── token pastel ──► mọi route
                            └── /t/:token: gặp .theme-exam-neutral
                                             └── token xám cũ ghi đè ──► 21 file đóng bao
                                                                          (kể cả 8 file dùng chung)
```

### 6 primitive — và 4 thứ CỐ Ý KHÔNG thêm

Thêm (con số biện minh, đo từ codebase):

| Primitive | Vì sao | Ghi chú base class |
|---|---|---|
| `card.tsx` | trục của cả phong cách | `rounded-xl border-[1.5px] border-border bg-card` — **không `shadow-*`** |
| `badge.tsx` | trạng thái link/publish/part/đúng-sai | variant: `default`, `listening`, `reading`, `success`, `destructive`, `muted` |
| `input.tsx` | 26 `<input>` thô | |
| `label.tsx` | 13 `<label>` thô | |
| `textarea.tsx` | 6 `<textarea>` thô (trang sửa đề) | |
| `table.tsx` | 10 `<table>` thô, toàn khu GV | |

**KHÔNG thêm** — và lý do, để phiên sau không "bổ sung cho đủ bộ":
- `select` — shadcn Select là combobox Radix đầy đủ, thay 5 `<select>` native = **đổi hành vi bàn
  phím/mobile**. Plan này cấm đổi hành vi. Style `<select>` native bằng class là đủ.
- `dialog` — chỉ 2 chỗ modal, một trong số đó (`submit-confirm.tsx`) nằm trong vùng đóng băng.
  Chuyển sang Radix Dialog đổi focus trap + scroll lock = đổi hành vi.
- `separator` — `border-t border-border` là đủ. YAGNI.
- `tabs` — không có UI tab nào trong app.

### Quy ước icon

- `strokeWidth` thống nhất qua **một dòng CSS**, không rải prop: `svg.lucide { stroke-width: 1.75; }`
  trong `@layer base` (lucide-react gắn class `lucide` cho mọi icon).
- Size: `size-4` (16px, trong nút/badge/dòng bảng) · `size-5` (20px, nav + tiêu đề section) ·
  `size-6` (24px, trạng thái rỗng/màn hình lớn).
- `button.tsx` đã có sẵn `[&_svg:not([class*='size-'])]:size-4` — icon trong nút không cần class size.
- **Không emoji làm icon chức năng.**

### `design-usage.md` — hợp đồng nhất quán cho 5 phase song song

Viết cùng phase này, ngắn (≤ 60 dòng), là thứ 5 phase kia đọc thay vì tự chế:
công thức Card / Section header / Badge theo ngữ cảnh (Listening→xanh, Reading→hồng,
đúng→success, cảnh báo→destructive) / nhịp spacing 4-8px (`gap-2`/`gap-4`/`p-4`/`p-6`, cấm
`p-3`/`gap-3` lẻ nhịp) / bảng icon gợi ý theo hành động.

## Related Code Files

**Sửa:** `src/index.css` · `src/app.tsx` (1 dòng) · `package.json` (2 dòng script)
**Tạo:** `src/components/ui/{card,badge,input,label,textarea,table}.tsx` ·
`scripts/verify-exam-theme-isolation.ts` · `plans/260818-1120-ui-pastel-redesign/design-usage.md`
**Xoá:** không có

## Implementation Steps

1. `git rev-parse HEAD` → ghi vào comment đầu `verify-exam-theme-isolation.ts` làm mốc "bộ token cũ".
2. Chạy `npm run verify:student-bundle`, **ghi lại kB chunk trang thi** vào phase 07.
3. Chép nguyên khối `:root` hiện tại thành `.theme-exam-neutral { display: contents; … }` **trước
   khi** sửa `:root`. Làm ngược thứ tự là chép nhầm giá trị mới.
4. Sửa `:root` theo bảng token; thêm 9 token `*-soft*`.
5. Đăng ký 9 `--color-*` mới trong `@theme inline`; thêm `svg.lucide { stroke-width: 1.75 }` vào `@layer base`.
6. Sửa `app.tsx`: bọc `<TakeExam />`.
7. `npx shadcn@latest add card badge input label textarea table` → sửa `card.tsx` bỏ `shadow-*`,
   đặt `border-[1.5px]`; thêm variant vào `badge.tsx`.
8. Viết `scripts/verify-exam-theme-isolation.ts` (§Success Criteria liệt kê 5 phép kiểm), theo khuôn
   `scripts/lib/verify-harness.ts` như `verify-client-regression-guards.ts`.
9. Thêm `verify:exam-theme-isolation` vào `verify:offline` **và** `verify:all` trong `package.json`.
10. Viết `design-usage.md`.
11. `npm run typecheck && npm run lint && npm run build`.
12. Mở `/t/:token` bằng token thật, đối chiếu với ảnh chụp trước bước 3.

## Todo List

- [ ] Ghi mốc commit + kB bundle trang thi
- [ ] Chép `:root` cũ → `.theme-exam-neutral` (TRƯỚC khi sửa `:root`)
- [ ] Viết bộ token pastel vào `:root` + 9 token soft
- [ ] Đăng ký `--color-*` mới trong `@theme inline` + rule `svg.lucide`
- [ ] Bọc `/t/:token` trong `app.tsx`
- [ ] Thêm 6 primitive; sửa `card.tsx` (không shadow, viền 1.5px) + variant `badge.tsx`
- [ ] `scripts/verify-exam-theme-isolation.ts` + nối vào `verify:offline`/`verify:all`
- [ ] `design-usage.md`
- [ ] typecheck + lint + build xanh
- [ ] Đối chiếu ảnh `/t/:token` trước/sau

## Success Criteria

`npm run verify:exam-theme-isolation` phải kiểm **đủ 5 điều** (kèm đối chứng — HANDOFF §6: mọi phép
thử "không có X" phải đi cùng một phép "có Y", bằng không payload rỗng cũng PASS):

1. `index.css` có block `.theme-exam-neutral`. *(đối chứng: block `:root` cũng đọc được)*
2. **Tập tên** custom property trong `.theme-exam-neutral` ⊇ tập tên trong `:root`. Bắt được ca
   "phiên sau thêm token vào `:root` mà quên khối exam".
3. **Giá trị** của từng property trong `.theme-exam-neutral` khớp bảng snapshot hardcode trong
   chính script (20 cặp, chép từ `index.css` @ mốc bước 1). Đây là phép chốt "màn thi hôm nay
   trông y như hôm qua".
4. `app.tsx` có `/t/:token` nằm trong phần tử mang `theme-exam-neutral`. *(đối chứng: đọc được đủ
   ≥5 khai báo `<Route path=`)*
5. 21 file trong đóng bao `/t/:token` (danh sách hardcode trong script) **không chứa** utility
   palette mới: `blue-|sky-|indigo-|violet-|pink-|rose-|fuchsia-|cyan-|teal-` và không chứa
   `primary-soft|accent-pink|success-soft`. *(đối chứng: đọc được cả 21 file, mỗi file > 0 byte)*

Ngoài ra: `npm run build`, `npm run lint`, `npm run typecheck` xanh · `verify:all` giữ nguyên số
suite xanh · `/t/:token` mở bằng mắt không thấy khác biệt.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Chép `:root` **sau** khi đã sửa → khối exam mang luôn màu mới, cô lập thành hình thức | Trung bình | **Rất cao** (hỏng cả mục tiêu) | Bước 3 đặt trước bước 4; phép kiểm #3 so với bảng snapshot hardcode nên bắt được ngay |
| `display: contents` gây bất thường layout ở trình duyệt học sinh | Thấp | Trung bình | Đường lùi có sẵn: `<div>` block thường; đã kiểm `sticky`/`min-h-svh` không phụ thuộc box wrapper |
| `@theme inline` bị đổi thành `@theme` ở phiên sau → token runtime thành hằng số build → cô lập chết im lặng | Thấp | Cao | Ghi lý do ngay trong comment `index.css` cạnh `@theme inline`; phép kiểm #3 vẫn xanh (nó đọc CSS text) — **đây là lỗ đã biết của guard**, ghi ở đây thay vì giả vờ không có |
| shadcn CLI ghi đè `button.tsx` khi thêm primitive | Trung bình | Cao (file vùng đóng băng) | Chạy `git diff src/components/ui/button.tsx` ngay sau bước 7, `git checkout` nếu bị đụng |
| `--border` đậm hơn làm viền hiện rõ ở chỗ trước đây chìm | Cao | Thấp | Đúng ý đồ (viền thay shadow). Phase 02–06 xử lý từng chỗ |

## Security Considerations

Không có bề mặt bảo mật mới: phase này chỉ chạm CSS, 1 dòng JSX, và các file primitive thuần
trình bày. Ba điều phải **không** xảy ra và được cưỡng chế ở phép kiểm #5 + phase 07:
- Không component mới nào nhận/hiển thị `correct_answer`, `explanation`, `transcript` (NEVER #1, §8).
- Không đụng `QueryClientProvider` — nó nằm trong `teacher-app.tsx`, không phải file của phase này (§7).
- Không thêm route nào vào `app.tsx`; chỉ bọc route đã có (NEVER #8).

## Next Steps

Mở khoá **02, 03, 04, 05, 06 chạy song song**. Mỗi phase đó đọc `design-usage.md` trước khi viết
dòng đầu tiên.
