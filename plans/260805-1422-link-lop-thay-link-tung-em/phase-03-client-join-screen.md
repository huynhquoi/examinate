# Phase 03 — Client HS: route `/j/:slug` + màn nhập tên

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 02

Trang học sinh mở từ Zalo: nhập họ tên → nhận token → chuyển sang `/t/:token`. Đã có token trong máy thì bỏ qua bước nhập tên.

## Context

- [plan.md](plan.md) · [phase 02](phase-02-edge-function-join-exam.md) (hình dạng lỗi)
- Mẫu để bắt chước: `src/routes/take-exam.tsx` (vòng đời fetch thuần, `Centered`, `describe(err)`) và `src/features/exam/exam-api.ts` (`InvalidTokenError`, `MalformedPayloadError`)
- Khoá localStorage theo khuôn `src/features/exam/answer-storage.ts:29` — `examinate:answers:${attemptId}`
- Route table: `src/app.tsx` — NEVER #8 được cưỡng chế ở đây

## Key Insights

**KHÔNG TanStack Query ở route này** (CLAUDE.md §7). `QueryClientProvider` chỉ tồn tại trong subtree `/teacher`, nên route này về mặt cấu trúc không chạm tới nó được. `fetch` thuần, cùng khuôn `take-exam.tsx`.

**Nhớ token vào localStorage, và kiểm nó TRƯỚC khi hỏi tên.**
Cái học sinh có trong Zalo là `/j/:slug`, không phải `/t/:token` — nên em ấy sẽ mở lại đúng link đó. Không nhớ token thì mỗi lần mở lại là gõ tên lại, và `rejoin_count` (tín hiệu gian lận duy nhất mô hình này cho) đầy nhiễu tới mức vô dụng. Nhớ rồi thì `rejoin_count > 0` nghĩa là **thật sự** có người gõ tên trên một máy khác.

Khoá: `examinate:join:${slug}` → token. Không ghi tên vào localStorage.

**Màn hình này KHÔNG được liệt kê, gợi ý, hay autocomplete tên** (quyết định #2 — tên là credential vào lại bài). `autoComplete="off"` trên input, không có datalist, không có endpoint tìm tên. Đây là ràng buộc bảo mật, không phải lựa chọn UX.

**Nói rõ luật gõ tên ngay trên form**, không đợi lỗi: "Gõ đúng họ tên như giáo viên đã nhập, **có dấu**." Quyết định #5 chọn khớp chính xác để không bao giờ ghép sai người — cái giá là em ấy phải biết luật trước khi gõ.

**`/j/:slug` là route KHÔNG AUTH THỨ HAI của cả app.** Route đầu là `/t/:token`. NEVER #8 nói không có route public — route này gác bằng slug UUID không đoán được, đúng cùng loại với `/t/:token`. Comment trong `app.tsx` phải ghi điều đó, vì phiên sau sẽ đọc "route không auth" và tưởng là lỗ.

## Requirements

### `src/features/exam/join-api.ts`

```ts
joinExam(slug: string, name: string): Promise<{ token: string; rejoined: boolean }>
```

- `fetch` thẳng tới `join-exam`, không qua supabase-js (cùng lý do `exam-api.ts`)
- Lỗi 4xx → `JoinRejectedError` mang `message` tiếng Việt do server trả
- Lỗi mạng / 5xx → `Error` chung, message "thử lại"
- Payload thiếu `token` → `MalformedPayloadError` (dùng lại từ `exam-api.ts`)

### `src/routes/join-exam.tsx`

Vòng đời:

```
mount → đọc localStorage[`examinate:join:${slug}`]
  có token  → navigate(`/t/${token}`, {replace:true})   // không hỏi tên
  không có  → form nhập tên
submit → joinExam(slug, name)
  OK    → ghi localStorage → navigate(`/t/${token}`, {replace:true})
  4xx   → hiện message của server, giữ nguyên form, cho gõ lại
  5xx   → "Thử lại" + nút thử lại
```

- `slug` không phải UUID → màn "Link không hợp lệ", **không** gọi function
- Nút submit disabled khi tên rỗng hoặc đang gửi
- `replace: true`: em ấy bấm Back không quay về form nhập tên giữa lúc thi

### `src/app.tsx`

Thêm `<Route path="/j/:slug" element={<JoinExam />} />`. Import **tĩnh**, không `lazy` — cùng lý do `TakeExam` là tĩnh: đây là màn hình đầu tiên học sinh thấy trên mạng yếu, thêm một round-trip chunk là thêm chờ. Sửa comment đầu file để liệt kê **hai** route không auth.

## Related Code Files

**Tạo:**
- `src/features/exam/join-api.ts`
- `src/routes/join-exam.tsx`

**Sửa:**
- `src/app.tsx` — route + comment NEVER #8

## Implementation Steps

1. `join-api.ts` — `joinExam` + `JoinRejectedError`
2. `join-exam.tsx` — kiểm localStorage trước, rồi form
3. Route + comment trong `app.tsx`
4. `npm run typecheck && npm run lint`
5. `npm run verify:student-bundle` — bảo đảm không kéo code GV vào bundle trang thi

## Todo List

- [ ] `join-api.ts` + `JoinRejectedError`
- [ ] `join-exam.tsx`: localStorage-first → form → navigate
- [ ] `autoComplete="off"`, không datalist, không gợi ý tên
- [ ] Dòng hướng dẫn "gõ đúng như GV đã nhập, có dấu"
- [ ] Route `/j/:slug` (import tĩnh) + sửa comment `app.tsx`
- [ ] typecheck + lint + `verify:student-bundle`

## Success Criteria

- [ ] Nhập tên đúng → vào thẳng màn làm bài
- [ ] F5 trên `/j/:slug` sau khi đã join → **không hỏi tên lại**, vào thẳng bài
- [ ] Xoá localStorage → hỏi tên lại → nhập đúng → **đúng bài cũ**, không phải bài trắng
- [ ] Tên sai → thấy message, form vẫn ở đó, gõ lại được ngay
- [ ] Trang KHÔNG hiển thị / KHÔNG gợi ý bất kỳ tên nào trong roster (kiểm cả DOM và network)
- [ ] `slug` rác trong URL → không có request nào bay ra
- [ ] Bấm Back sau khi vào bài → không về form nhập tên
- [ ] `verify:student-bundle` xanh

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Gõ tên lại mỗi lần mở link → `rejoin_count` vô dụng | localStorage-first. Có test |
| Chiếm bài bằng tên bạn cùng lớp | Rủi ro **đã chấp nhận** (quyết định #2). Không liệt kê roster là điều kiện để nó không lan rộng |
| Học sinh không biết phải gõ có dấu | Nói trước trên form, không đợi lỗi |
| TanStack Query lọt vào route thi | Provider nằm trong subtree `/teacher`; `verify:student-bundle` canh |

## Security Considerations

- Không lưu tên vào localStorage — chỉ token (tên là credential, quyết định #2)
- Không có endpoint nào tra tên. Khớp tên chỉ xảy ra trong RPC phase 01
- `/j/:slug` gác bằng slug UUID: cùng loại phòng thủ với `/t/:token`, không phải route public (NEVER #8)

## Next Steps

Phase 05 chạy E2E thật trên browser. Phase 04 (trang GV) độc lập, chỉ cần phase 01.
