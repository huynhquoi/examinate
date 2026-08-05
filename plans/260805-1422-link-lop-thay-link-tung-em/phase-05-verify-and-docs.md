# Phase 05 — Verify E2E + browser thật + docs

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** S · **Phụ thuộc:** 02, 03, 04

Chạy trọn luồng thật một lần, rồi cập nhật `CLAUDE.md` — vì §4 và §10 sẽ nói sai sau phase 01–04.

## Context

- [plan.md](plan.md) · các phase 01–04
- Mẫu E2E: `scripts/verify-exam-import-e2e.ts`
- Docs phải sửa: `CLAUDE.md` §2 (NEVER #8) · §4 (schema) · §9 (checklist) · §10 (bước 7)
- `plans/260728-1303-toeic-test-platform/HANDOFF.md` — thêm bẫy mới nếu gặp

## Key Insights

**Không có `docs/` trong repo này.** `CLAUDE.md` LÀ tài liệu. Nó cũng là thứ mọi phiên sau đọc đầu tiên — để nó nói sai về schema thì phiên sau sẽ code theo cái sai đó. Đây không phải bước dọn dẹp cho đẹp.

**Cái các suite phase 01–02 KHÔNG phủ: đường nối.** Phase 01 test RPC, phase 02 test function, phase 03/04 test client. Không suite nào chứng minh **token do `join-exam` trả về thật sự dùng được để làm và nộp bài**. Đó là chỗ hỏng thầm lặng nhất: mọi test xanh mà học sinh vẫn không vào được.

**Ba việc chỉ browser thật làm được:** copy vào clipboard (cần HTTPS/quyền), `navigate(replace:true)` có thật sự chặn Back, và localStorage-first có thật sự bỏ qua form nhập tên. Không mô phỏng được bằng script.

## Requirements

### `scripts/verify-join-flow.ts` → `npm run verify:join-flow`

Chạy trên stack local, dựng dữ liệu rồi dọn:

1. Seed: 1 đề đã `is_published`, 2 HS trong roster, 1 link `max_uses = 2`
2. `join-exam` với HS A → token A → **`start-attempt` bằng token A phải trả đề**
3. `sync-answers` vài câu → `submit-attempt` → có điểm
4. `join-exam` lại HS A → **cùng token**, `uses` vẫn 2 chưa tăng, `rejoin_count = 1`
5. `join-exam` HS B → token khác, `uses = 2`
6. `join-exam` HS lạ (không trong roster) → `name_not_in_roster`
7. Link thứ 2 cho cùng đề, HS A join → attempt MỚI (thi lại được sau khi đã nộp)
8. `grep` mọi response ở bước 2–7 → không có `correct_answer`, không có `explanation`

### Browser thật (local, ghi lại kết quả vào plan)

- Tạo link ở trang GV → copy → mở tab ẩn danh → nhập tên → làm vài câu
- F5 trên `/j/:slug` → vào thẳng bài, **không** hỏi tên
- Xoá localStorage → mở lại `/j/:slug` → nhập tên → **đúng bài cũ**
- Bấm Back giữa lúc thi → không về form nhập tên
- Rút link ở trang GV → tab đang thi **vẫn làm và nộp được**
- Mở `/j/:slug` đã rút ở tab mới → "Link không dùng được"
- Xem DOM + tab Network trên trang nhập tên → **không có tên HS nào** ngoài tên tự gõ

### Docs

| Chỗ | Sửa gì |
|---|---|
| §2 NEVER #8 | Thêm một câu: `/j/:slug` là route thứ hai không auth, gác bằng slug UUID — cùng loại `/t/:token`, không phải route public |
| §4 schema | Thêm `exam_links`; thêm `link_id` + `rejoin_count` vào `exam_attempts`; ghi lý do khoá theo LINK không theo ĐỀ (trigger chặn xoá bài đã nộp) |
| §4 đoạn "Thi lại" | Viết lại: thi lại = **tạo link mới**, không phải GV bấm sinh attempt |
| §9 checklist | Thêm: mỗi link phải có cap + hạn; rút link sau kỳ thi |
| §10 bước 7 | "CRUD `students` + sinh token hàng loạt" → "CRUD `students` + link lớp"; cột verify: 1 link, 30 em join đồng thời, cap chặn em thứ 31 |
| §10 | Thêm ghi chú: đường sinh link từng em **đã bỏ**; đừng dựng lại |
| HANDOFF.md (plan v1) | Thêm bẫy mới nếu gặp trong lúc làm |

### Chạy hết

`npm run verify:all` phải xanh trọn — gồm cả `test:join-link`, `verify:join-exam`, `verify:link-status`, `verify:join-flow`.

## Related Code Files

**Tạo:** `scripts/verify-join-flow.ts`
**Sửa:** `package.json` (script + nối `verify:all`) · `CLAUDE.md` · `plans/260728-1303-toeic-test-platform/HANDOFF.md` (nếu có bẫy mới)

## Implementation Steps

1. `verify-join-flow.ts` theo 8 bước trên; dọn dữ liệu ở cuối kể cả khi fail
2. npm script + nối vào `verify:all`
3. `npm run verify:all` — sửa tới khi xanh trọn
4. Chạy checklist browser thật, ghi kết quả vào phase này
5. Sửa `CLAUDE.md` theo bảng trên
6. Đánh dấu 🟢 các phase trong `plan.md`

## Todo List

- [ ] `scripts/verify-join-flow.ts` (8 bước, có dọn dữ liệu)
- [ ] npm script + nối `verify:all`
- [ ] `npm run verify:all` xanh trọn
- [ ] Checklist browser thật — 7 mục, ghi kết quả
- [ ] `CLAUDE.md` §2 / §4 / §9 / §10
- [ ] HANDOFF.md nếu có bẫy mới
- [ ] Cập nhật trạng thái phase trong `plan.md`

## Success Criteria

- [ ] `npm run verify:all` xanh, không skip mục nào
- [ ] Token từ `join-exam` làm được trọn bài và nộp được điểm
- [ ] Bảy mục browser thật đều đạt
- [ ] `CLAUDE.md` §4 khớp schema thật (đọc §4 rồi đối chiếu `\d exam_links` và `\d exam_attempts`)
- [ ] `grep -rn "sinh link từng em\|sinh token hàng loạt" CLAUDE.md` → không còn mô tả đường đã bỏ
- [ ] Không response nào chứa `correct_answer` / `explanation`

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Suite xanh nhưng HS không vào được | Bước 2 của `verify-join-flow`: token phải qua được `start-attempt` thật |
| `CLAUDE.md` nói sai schema → phiên sau code theo cái sai | Đối chiếu trực tiếp với `\d` trong success criteria |
| `verify:all` phình, chạy chậm rồi bị bỏ qua | 4 script mới đều nhẹ; không thêm bước cần build |
| Bẫy môi trường mất thời gian lần hai | Ghi vào HANDOFF ngay khi gặp, không để cuối |

## Security Considerations

Bước cuối cùng của kỳ thi vẫn như §9: `is_published = false` **và** rút hết link. Hai công tắc, không phải một — đề đóng lại mà link còn sống thì lần mở đề sau là link cũ vào được ngay.

## Next Steps

Xong phase này là hết plan. Đường "sinh link từng em" đã bỏ — nếu phiên sau thấy cần lại thì đọc quyết định #4 và #6 trong [biên bản](../reports/brainstorm-260805-1422-class-join-links.md) trước khi dựng lại.
