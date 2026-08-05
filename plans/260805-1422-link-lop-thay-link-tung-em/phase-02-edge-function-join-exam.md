# Phase 02 — Edge Function `join-exam`

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 01

Cổng vào của link lớp. Nhận `{ slug, name }` không cần JWT, gọi RPC, trả `{ token }` hoặc lỗi đã dịch sang tiếng Việt.

## Context

- [plan.md](plan.md) · [phase 01](phase-01-migration-exam-links-and-rpc.md) (mã lỗi ASCII)
- Mẫu để bắt chước: `supabase/functions/start-attempt/index.ts` (verify_jwt = false, service_role, `rejectToken()` chung chung) và `supabase/functions/edit-exam/index.ts` (tách token lỗi ở `:` đầu rồi dịch)
- Dùng lại: `supabase/functions/_shared/http.ts` — `handlePreflight`, `json`, `UUID_RE`
- `supabase/config.toml:440-482` — khuôn khai báo `verify_jwt = false`

## Key Insights

**Đây là endpoint GHI đầu tiên mở cho người vô danh.**
Trước phase này, `anon` chỉ ghi được *trong* một attempt đã tồn tại. Giờ nó **tạo được hàng mới**. Mọi phanh đều nằm ở RPC phase 01 (`max_uses`, `expires_at`, `revoked_at`, `is_published`) — function này KHÔNG được thêm đường nào đi vòng qua chúng, và cũng KHÔNG tự kiểm lại (kiểm hai nơi thì hai nơi sẽ lệch nhau).

**Function này là một lớp mỏng có chủ đích.** Không logic nghiệp vụ. Việc duy nhất nó làm mà RPC không làm được: dịch mã lỗi ASCII sang tiếng Việt. Toàn bộ tính đúng ở phase 01.

**KHÔNG dùng `rejectToken()` cho mọi lỗi.** `start-attempt` từ chối chung chung vì ở đó mọi lỗi đều là "token sai". Ở đây `NAME_NOT_IN_ROSTER` phải nói được ra — em ấy cần biết là gõ lại tên, không phải gọi GV. Xem bảng dịch ở phase 01.

**Không log tên học sinh.** `console.error` chỉ nhận mã lỗi. Log tên = ghi credential (quyết định #2) vào log Supabase.

## Requirements

### Hợp đồng

`POST /functions/v1/join-exam` · `verify_jwt = false`

```jsonc
// body
{ "slug": "<uuid>", "name": "Nguyễn Văn A" }
// 200
{ "token": "<uuid>", "rejoined": false }
// 4xx
{ "error": "link_invalid" | "link_full" | "name_not_in_roster" | "name_ambiguous",
  "message": "<tiếng Việt>" }
```

### Luồng

1. `handlePreflight(req)`
2. Parse JSON. `slug` phải qua `UUID_RE`, `name` phải là string, `btrim` xong dài 1–120 → sai dạng: `link_invalid` (không nói rõ là slug sai hay name sai)
3. `createClient` với `SUPABASE_SERVICE_ROLE_KEY` (runtime tự cấp — NEVER #7)
4. `.rpc('join_exam_link', { p_slug, p_name })`
5. Lỗi → tách token trước dấu `:` đầu → map sang bảng dịch phase 01 → HTTP 403 (`link_*`) / 404 (`name_*`). Token lạ → `json({error:'server_error'}, 500)` + `console.error(mã)`
6. OK → trả nguyên `{ token, rejoined }`

### Cấu hình

```toml
[functions.join-exam]
verify_jwt = false
```

Đi kèm comment nói rõ vì sao: học sinh không có tài khoản; định danh là (slug, tên) trong body. Cùng lý do như `start-attempt`.

## Related Code Files

**Tạo:**
- `supabase/functions/join-exam/index.ts`
- `scripts/verify-join-exam.ts`

**Sửa:**
- `supabase/config.toml` — khối `[functions.join-exam]`
- `package.json` — `verify:join-exam`, nối vào `verify:all`

## Implementation Steps

1. `index.ts` theo 6 bước trên. Giữ dưới 120 dòng — không có logic nào để dài hơn
2. Bảng dịch mã lỗi thành một `const` map ở đầu file, không phải chuỗi `if`
3. Khối `config.toml` + comment lý do
4. `scripts/verify-join-exam.ts` cùng khuôn `scripts/verify-edit-exam.ts`: gọi function thật trên stack local
5. `npm run verify:join-exam`

## Todo List

- [ ] `join-exam/index.ts` — parse, validate dạng, gọi RPC, dịch lỗi
- [ ] Map mã lỗi ASCII → tiếng Việt (4 mã + fallback 500)
- [ ] `config.toml` + comment `verify_jwt = false`
- [ ] `scripts/verify-join-exam.ts`
- [ ] npm script + nối `verify:all`
- [ ] Restart edge runtime (HANDOFF) rồi chạy verify

## Success Criteria

- [ ] Tên khớp → 200, có `token`, gọi được `start-attempt` bằng token đó
- [ ] `grep` response 200 → **không có** `correct_answer`, không có `explanation`, không có tên HS nào ngoài tên vừa gửi
- [ ] slug không tồn tại → `link_invalid`; **cùng response** với slug đã rút / hết hạn / đề chưa mở
- [ ] Tên không khớp → `name_not_in_roster`, message **không chứa** tên nào trong roster
- [ ] Body rác (`slug` không phải UUID, `name` rỗng, body không phải JSON) → 4xx, không 500
- [ ] Gọi không JWT → chạy được (đúng thiết kế)
- [ ] `name` dài 5000 ký tự → từ chối ở bước 2, không tới DB

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Kiểm cap/hạn lặp ở EF rồi lệch với RPC | EF **không** kiểm nghiệp vụ. Chỉ kiểm dạng dữ liệu |
| Lộ lý do `LINK_INVALID` qua message khác nhau | Một chuỗi duy nhất cho cả bốn lý do. Có test |
| Ghi tên HS vào log | `console.error` chỉ nhận mã lỗi |
| Bơm request → tạo attempt rác | `max_uses` ở RPC. Không thêm rate-limit ở đây (YAGNI cho lớp 30 em) |

## Security Considerations

- `service_role` key chỉ đọc từ `Deno.env`, không hardcode (NEVER #7)
- Không trả nội dung đề. Function này chỉ trả token — đề vẫn đi qua `start-attempt` như cũ, nên NEVER #1 không có bề mặt mới
- Không phân biệt bốn lý do `LINK_INVALID`

## Next Steps

Phase 03 gọi function này từ route `/j/:slug`.
