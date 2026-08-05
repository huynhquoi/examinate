# Phase 04 — Client GV: quản link, xoá đường cũ

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 01

Trang GV: tạo nhiều link cho một đề (hạn riêng, cap riêng, gán lớp), copy, rút, xoá. Đường "chọn HS + sinh 30 link" bị bỏ hẳn.

## Context

- [plan.md](plan.md) · [phase 01](phase-01-migration-exam-links-and-rpc.md) (RLS cho `exam_links`)
- Mẫu để bắt chước: `src/features/teacher/use-attempts.ts` (TanStack Query + RLS, không Edge Function) · `src/features/teacher/attempt-display-status.ts` (module thuần có suite chạy bằng `tsx`)
- Trang sẽ mổ: `src/routes/teacher/exam-attempts.tsx`
- Comment phải sửa: `src/features/teacher/use-students.ts` — khối "CỐ Ý KHÔNG có `useUpdateStudent`"

## Key Insights

**Không cần Edge Function.** GV là `authenticated`, RLS phase 01 cho toàn quyền trên link thuộc đề của mình. Thêm một function ở đây là một lớp không làm gì — cùng lý do đã ghi ở đầu `use-attempts.ts`.

**Rút ≠ xoá.** "Rút link" = `revoked_at = now()`; link chết, bài đang làm vẫn sống. Xoá cứng chỉ đi được khi link chưa sinh attempt nào — FK `on delete restrict` tự cưỡng chế, client chỉ cần dịch `23503` thành câu tiếng Việt. Cùng khuôn `useDeleteAttempt` dịch lỗi trigger.

**`max_uses` auto-fill theo lớp đã chọn, GV sửa được.**
Dữ liệu đã nằm sẵn ở trang này (`useStudents`). Lỗi thường gặp nhất khi tự gõ cap là đặt nhỏ hơn lớp, và nó chỉ lộ ra lúc em cuối cùng bị chặn — giữa buổi thi. Auto-fill chặn đúng lỗi đó mà không lấy đi quyền quyết định.

**`useUpdateStudent` — lý do hẹp nhưng thật.**
`use-students.ts` đang ghi rằng gõ sai tên thì xoá rồi thêm lại, và điều đó **đúng** với em chưa có attempt. Nó hỏng khi em đó đã có attempt ở đề trước: FK `student_id ... on delete restrict` chặn xoá. Lớp thi nhiều đề mock là chuyện thường, nên cần đổi tên tại chỗ. Sửa luôn comment cũ để nó không còn nói sai.

**`rejoin_count` vào bảng theo dõi.** Ba điểm chạm: cột trong query, ô trong bảng, `+1` ở RPC (phase 01). Đây là tín hiệu duy nhất mô hình link lớp cho về việc "có người gõ tên em này trên máy khác" — rủi ro đã chấp nhận ở quyết định #2. Chấp nhận mà không nhìn thấy thì khác với chấp nhận có nhìn thấy.

**Giữ mọi file dưới 200 dòng.** `exam-attempts.tsx` đang 176 dòng; thay khối cũ bằng khối mới mà viết inline là vượt. Tách thành component riêng ngay từ đầu, đừng để phải tách sau.

## Requirements

### `src/features/teacher/exam-link-status.ts` (module THUẦN, không import gì)

```ts
type LinkRow = { id, slug, label, class_label, expires_at, max_uses, uses, revoked_at, created_at }
linkState(l: LinkRow, now: number): 'usable' | 'revoked' | 'expired' | 'full'
suggestMaxUses(students: Student[], classLabel: string | null): number
```

Tách khỏi hook vì cùng lý do `attempt-row.ts`: suite chạy bằng `tsx` từ Node không kéo được `@/lib/supabase-client`.

### `src/features/teacher/use-exam-links.ts`

| Hook | Việc |
|---|---|
| `useExamLinks(examId)` | list theo `created_at desc` |
| `useCreateLink(examId)` | insert 1 hàng; `slug` để DB tự sinh |
| `useBlockLink(examId)` | `update { revoked_at: now }` |
| `useReopenLink(examId)` | `update { revoked_at: null, expires_at: now + hours }` — xem ghi chú dưới |
| `useDeleteLink(examId)` | `delete`; dịch `23503` → "Link này đã có lượt thi, chỉ chặn được chứ không xoá được" |

**ĐỔI SAU KHI GV DÙNG THỬ (2026-08-05): "rút" → "chặn", và chặn ĐẢO ĐƯỢC.**

Bản đầu rút là một chiều, và ẩn luôn ô địa chỉ của link đã rút. GV chỉ ra vấn đề thật:
*"lỡ sau này cần link để gửi lại thì không có"* — cái URL đã phát cho 30 em thành không
lấy lại được, buộc phải phát URL mới cho cả lớp.

Ba thay đổi:
- **URL luôn hiện và luôn copy được**, kể cả link đã chặn / hết hạn / hết lượt.
- **`useReopenLink` gộp gỡ chặn + gia hạn trong MỘT lần ghi.** Chỉ gỡ chặn thì link hết
  hạn vẫn chết — mà hết hạn là cách link chết phổ biến nhất (mặc định 1 giờ). Hai nút
  riêng thì GV bấm cái đầu, thấy vẫn không vào được, rồi tưởng nút hỏng.
- **`canReopen(l) = uses < max_uses`** tắt nút "Mở lại" ở link HẾT LƯỢT: gia hạn không
  thêm được lượt nào, nên một cái nút ở đó là hứa hão. Hàng đó nói thẳng "cần tạo link mới".

`expires_at` mới KHÔNG cộng giờ làm bài cho ai — hạn link chỉ gác việc VÀO, deadline từng
section tính từ mốc của chính attempt (`attempt_deadlines`).

`EXPIRY_PRESETS` (1 giờ / 6 giờ / 1 ngày) **chuyển từ `use-attempts.ts` sang đây** — nó là thuộc tính của link, không phải của attempt. Mặc định vẫn NGẮN NHẤT (§9).

### UI

**`components/create-link-form.tsx`** — label (tuỳ chọn) · lớp (select từ `class_label` distinct, hoặc "cả lớp") · hạn (preset) · `max_uses` (auto-fill `suggestMaxUses`, sửa được) · nút Tạo link.

**`components/exam-link-list.tsx`** + **`components/exam-link-row.tsx`** — **BẢNG**, cùng khuôn
`attempt-status-table.tsx`. Cột: Trạng thái · Tên link · Lớp · Lượt (`uses/max_uses`) · Hạn vào ·
Link gửi học sinh (ô địa chỉ + Copy) · thao tác (Chặn *(link sống)* / chọn hạn + Mở lại *(link
chết còn lượt)* / Xoá).

**Bảng chứ không phải thẻ xếp dọc** (đổi sau khi GV xem bản đầu): mỗi link ba dòng thì năm link
đã thành một bức tường. Việc GV làm ở đây là SO SÁNH theo cột — "link nào còn sống, link nào còn
lượt". Ghi chú giải thích dồn xuống DƯỚI bảng và chỉ hiện khi có link tương ứng; nhắc lại trên
từng hàng là phá đúng cái làm bảng đáng dùng.

Hiện **cả** link đã chặn/hết hạn/hết lượt, và **giữ nguyên URL của chúng** — đó là thứ GV cần
để gửi lại. Tách `exam-link-row.tsx` vì mỗi hàng có state riêng (đã copy chưa, chọn hạn nào),
và vì gộp cả vào một file sẽ vượt 200 dòng.

Cột Hạn vào tự format **ngày trước, giờ sau**: `toLocaleString('vi-VN', {...})` cho ra
`21:07 05-08` (giờ trước ngày), và trong một cột hạn thì đọc ngược như vậy làm GV nhìn nhầm.

**`exam-attempts.tsx`** — thay khối `StudentPicker` + select hạn + nút "Sinh N link" + `TokenLinkList` bằng `CreateLinkForm` + `ExamLinkList`. Giữ nguyên: `PublishToggle`, cảnh báo chưa mở đề, `AttemptStatusTable`, link Bảng điểm.

Cảnh báo "chưa có học sinh nào" giữ lại và **mạnh hơn**: roster giờ là điều kiện để join được, không còn là bước tuỳ chọn.

### `useUpdateStudent` + đổi tên tại chỗ

`use-students.ts`: thêm hook `update { full_name, student_code, class_label }`; xoá comment "CỐ Ý KHÔNG có `useUpdateStudent`" và thay bằng lý do mới. `students.tsx`: nút Sửa mở input inline.

## Related Code Files

**Tạo:** `exam-link-status.ts` · `use-exam-links.ts` · `components/create-link-form.tsx` · `components/exam-link-list.tsx` · `scripts/verify-link-status.ts`

**Sửa:** `routes/teacher/exam-attempts.tsx` · `use-attempts.ts` (bỏ `useCreateAttempts` + `EXPIRY_PRESETS`) · `attempt-row.ts` (+`rejoin_count`, +`link: {id,label} | null`) · `use-attempts.ts` query (thêm 2 field) · `components/attempt-status-table.tsx` (ô rejoin) · `use-students.ts` (+`useUpdateStudent`, sửa comment) · `routes/teacher/students.tsx` (đổi tên inline) · `package.json`

**Xoá:** `components/token-link-list.tsx` · `components/student-picker.tsx`

## Implementation Steps

1. `exam-link-status.ts` + `scripts/verify-link-status.ts` trước — logic thuần, test được ngay
2. `use-exam-links.ts` (4 hook), chuyển `EXPIRY_PRESETS` sang
3. `create-link-form.tsx` + `exam-link-list.tsx`
4. Mổ `exam-attempts.tsx`; xoá `token-link-list.tsx` + `student-picker.tsx`; bỏ `useCreateAttempts`
5. `attempt-row.ts` + query + ô `rejoin_count` trong bảng theo dõi
6. `useUpdateStudent` + đổi tên inline ở `students.tsx`; sửa comment cũ
7. `npm run typecheck && npm run lint && npm run verify:link-status && npm run verify:results-csv`

## Todo List

- [ ] `exam-link-status.ts` (`linkState`, `suggestMaxUses`) + verify script + npm script
- [ ] `use-exam-links.ts` — 4 hook, dịch `23503`
- [ ] `EXPIRY_PRESETS` chuyển sang `use-exam-links.ts`
- [ ] `create-link-form.tsx` — auto-fill `max_uses` theo lớp
- [ ] `exam-link-list.tsx` — copy `/j/:slug`, rút, xoá, hiện cả link đã chết (làm mờ)
- [ ] Mổ `exam-attempts.tsx`, giữ dưới 200 dòng
- [ ] Xoá `token-link-list.tsx` + `student-picker.tsx` + `useCreateAttempts`
- [ ] `rejoin_count` + `link.label` vào `attempt-row.ts`, query, bảng theo dõi
- [ ] `useUpdateStudent` + UI đổi tên + sửa comment cũ trong `use-students.ts`
- [ ] typecheck, lint, `verify:link-status`, `verify:results-csv`

## Success Criteria

- [ ] Tạo 2 link cho cùng một đề, hạn khác nhau → cả hai hoạt động độc lập
- [ ] `max_uses` tự điền đúng số HS của lớp đã chọn; sửa tay được
- [ ] Copy → ra `${origin}/j/${slug}`, dán vào browser mở được trang nhập tên
- [ ] Rút link → `linkState = 'revoked'`, mất nút Copy, **bài đang làm vẫn thi được**
- [ ] Xoá link đã có lượt thi → báo tiếng Việt, không phải mã Postgres
- [ ] Xoá link chưa có lượt → mất khỏi danh sách
- [ ] `uses/max_uses` khớp số attempt thật sau khi HS join
- [ ] Bảng theo dõi hiện `rejoin_count` và tên link mỗi lượt thi
- [ ] Đổi tên HS đã có attempt ở đề trước → thành công (đường mà xoá-rồi-thêm-lại không đi được)
- [ ] `grep -rn "useCreateAttempts\|TokenLinkList\|StudentPicker" src/` → không còn kết quả
- [ ] Mọi file sửa/tạo đều dưới 200 dòng

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Xoá đường cũ làm hỏng thi lại | Tạo link mới = attempt mới (phase 01, quyết định #6). Có test ở phase 01 |
| `exam-attempts.tsx` phình quá 200 dòng | Tách component ngay ở bước 3, không viết inline |
| `max_uses` nhỏ hơn lớp → em cuối bị chặn | Auto-fill theo lớp; `uses/max_uses` hiện ngay trên danh sách |
| `attempt-row.ts` đổi type làm vỡ `export-results-csv` | Chỉ THÊM field. `verify:results-csv` canh |

## Security Considerations

- Mọi ghi đi qua PostgREST + RLS `exams.created_by = auth.uid()`, **không** service_role ở client
- `linkFor` dùng `window.location.origin` như `token-link-list.tsx` cũ — không thêm biến môi trường để cấu hình sai
- Trang GV vẫn nằm trong subtree `/teacher` (lazy) → không kéo TanStack Query vào bundle trang thi

## Next Steps

Phase 05: E2E trên browser thật + docs.
