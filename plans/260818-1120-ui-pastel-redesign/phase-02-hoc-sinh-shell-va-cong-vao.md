# Phase 02 — HS: shell gốc, `/j/:slug`, màn nhập tên

## Context Links

- [plan.md](plan.md) · [phase 01](phase-01-design-tokens-va-co-lap-exam.md) · **`design-usage.md`** (đọc trước khi viết dòng đầu)
- [CLAUDE.md](../../CLAUDE.md) §2.8 (5 route không auth — **form nhập tên KHÔNG được gợi ý/autocomplete tên nào**), §4 (khớp tên chính xác)
- `src/app.tsx` mô tả dài vì sao `/` không phải route public — đọc, **đừng sửa**

## Overview

- **Priority:** P2 · **Status:** ⚪ chưa · **Effort:** S (~2h)

Bốn file: khung sidebar học sinh, cổng `/j/:slug`, form nhập tên luyện tập, và gate định danh.
Đây là **màn hình đầu tiên** học sinh thấy — chuẩn look ở đây định giọng cho cả khu học sinh.

## Key Insights

1. **`join-exam.tsx` và `identify-form.tsx` gần như trùng nhau** (cùng khối "Nhập họ và tên", cùng
   ô cảnh báo `bg-muted`, cùng khối lỗi `bg-destructive/10`). Redesign xong chúng phải trông **giống
   hệt nhau** — hai cổng vào cùng một hành động. Đừng gộp thành một component: một cái đổi
   `join-exam` token, cái kia đổi `practice-join` token, và `join-exam.tsx` có thêm nhánh "link
   không hợp lệ" mà `identify-form` không có.
2. **`practice-shell.tsx` mirror `teacher-shell.tsx` (phase 05) có chủ đích.** Hai phase song song →
   cả hai phải theo cùng công thức nav trong `design-usage.md`, không phase nào tự chế.
3. **Ô nhập tên là credential.** Không `autoComplete`, không `list=`, không gợi ý. Nếu redesign
   thay `<input>` thô bằng `<Input>` primitive, kiểm lại `autoComplete="off"` còn nguyên.
4. Cả 4 file **chỉ dùng token**, không có palette hardcode → phase này không phải dọn màu, chỉ phải
   dựng cấu trúc Card + icon + nhịp spacing.

## Requirements

**Functional:** cả 4 file dùng `Card`/`Input`/`Label`/`Button` primitive; nav sidebar có icon; nhịp
spacing 4/8px; badge ngữ cảnh cho 2 mục nav (Luyện tập thi → xanh, Luyện nghe → hồng).
**Non-functional:** không đổi props, không đổi state, không đổi handler, không đổi `NAV` route target.

## Architecture

```
RequireIdentity (gate)  ──chưa định danh──►  IdentifyForm      (Card giữa màn, max-w-md)
        │
        └──đã định danh──►  PracticeShell  ──►  <Outlet/>   (phase 03/04)
                                 └── nav dọc sm+, ngang mobile, icon size-5

/j/:slug  ──►  JoinExam  (Card độc lập, KHÔNG nằm trong shell — đúng như hiện tại)
```

Không đổi cây component, chỉ đổi lớp trình bày của từng nút.

## Related Code Files

**Sửa (4, sở hữu độc quyền của phase này):**
- `src/routes/practice-shell.tsx` (56 dòng)
- `src/routes/join-exam.tsx` (188)
- `src/features/practice/components/identify-form.tsx` (102)
- `src/features/practice/require-identity.tsx`

**Tạo / Xoá:** không có.

## Implementation Steps

1. `practice-shell.tsx`: nav item → `rounded-lg` + icon lucide (`GraduationCap` cho Luyện tập thi,
   `Headphones` cho Luyện nghe); active dùng `bg-primary-soft text-primary-soft-foreground
   border-primary-soft-border` thay vì `bg-primary text-primary-foreground` (nền đặc quá nặng cho
   phong cách viền mảnh); viền sidebar `border-border`.
2. `identify-form.tsx`: bọc `Card`; ô cảnh báo → `bg-primary-soft border-primary-soft-border` +
   icon `Info`; khối lỗi → giữ `destructive`, thêm icon `AlertCircle`; `<input>` → `<Input>` +
   `<Label>`; **kiểm lại `autoComplete="off"`**.
3. `join-exam.tsx`: áp cùng công thức bước 2 để hai màn khớp nhau; nhánh "Link không hợp lệ" →
   Card với icon `Link2Off`, chữ `text-muted-foreground`.
4. `require-identity.tsx`: chỉ chỉnh khung căn giữa/nhịp padding nếu cần; **không chạm logic gate**.
5. `npm run typecheck && npm run lint && npm run build`.
6. Chạy mắt: `/` (chưa định danh → form), `/` (đã định danh → sidebar), `/j/:slug` hợp lệ + không hợp lệ.

## Todo List

- [ ] `practice-shell.tsx` — nav + icon + active state theo công thức
- [ ] `identify-form.tsx` — Card + Input/Label + icon, giữ `autoComplete="off"`
- [ ] `join-exam.tsx` — khớp `identify-form`, thêm nhánh link hỏng
- [ ] `require-identity.tsx` — nhịp khung
- [ ] typecheck + lint + build
- [ ] Chạy mắt 4 trạng thái màn hình

## Success Criteria

- 4 file không còn `rounded-xl border border-border bg-card` viết tay — dùng `Card`.
- `/j/:slug` và màn nhập tên `/` trông **giống nhau** khi đặt cạnh.
- `grep -n "autoComplete\|list=" src/routes/join-exam.tsx src/features/practice/components/identify-form.tsx`
  → không có gợi ý tên nào (CLAUDE.md §2.8).
- Không file nào ngoài 4 file trên bị `git status` báo đổi.
- `npm run verify:join-flow` và `verify:practice-flow` vẫn xanh (chúng đọc source — nếu đỏ thì đã
  đổi thứ không được đổi).

## Risk Assessment

| Rủi ro | KN | TĐ | Đối sách |
|---|---|---|---|
| Thay `<input>` thô bằng `<Input>` làm rơi `autoComplete="off"` → trình duyệt gợi ý tên bạn cùng lớp | Trung bình | **Cao** (credential rò) | Bước riêng trong checklist; grep ở Success Criteria |
| `verify:join-flow`/`verify:practice-flow` đọc source theo chuỗi class/cấu trúc → đỏ oan | Thấp | Trung bình | Chạy 2 suite này TRƯỚC khi sửa để biết baseline; nếu đỏ, đọc thông điệp, khôi phục đúng chuỗi nó cần |
| `display: contents` của phase 01 tương tác lạ với `min-h-svh` của `join-exam` | Rất thấp | Thấp | `/j/:slug` **không** nằm trong scope exam — không liên quan |

## Security Considerations

- **NEVER #8:** không thêm route, không thêm danh sách đề/tên nào lên `/` hay `/j/:slug`. Hàng rào
  duy nhất của `/` là họ tên trong roster — mọi thứ giúp đoán tên đều là lỗ.
- Không đụng `join-token-store.ts` / `practice-identity-store` (không thuộc phase này).
- Không hiển thị thêm dữ liệu nào chưa có sẵn trong payload hiện tại.

## Next Steps

Không mở khoá phase nào (03–06 đã mở từ phase 01). Kết quả nạp vào phase 07.
