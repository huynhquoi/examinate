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
| `useRevokeLink(examId)` | `update { revoked_at: now }` |
| `useDeleteLink(examId)` | `delete`; dịch `23503` → "Link này đã có lượt thi, chỉ rút được chứ không xoá được" |

`EXPIRY_PRESETS` (1 giờ / 6 giờ / 1 ngày) **chuyển từ `use-attempts.ts` sang đây** — nó là thuộc tính của link, không phải của attempt. Mặc định vẫn NGẮN NHẤT (§9).

### UI

**`components/create-link-form.tsx`** — label (tuỳ chọn) · lớp (select từ `class_label` distinct, hoặc "cả lớp") · hạn (preset) · `max_uses` (auto-fill `suggestMaxUses`, sửa được) · nút Tạo link.

**`components/exam-link-list.tsx`** — mỗi link một hàng: label · lớp · `uses/max_uses` · hạn · trạng thái từ `linkState` · nút Copy (`${origin}/j/${slug}`) · Rút · Xoá.
Hiện **cả** link đã rút/hết hạn (GV cần biết mình đã phát gì), nhưng làm mờ và bỏ nút Copy.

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
