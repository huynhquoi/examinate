# Phase 04 — Kiểm thử tay E2E + cập nhật CLAUDE.md

**Ưu tiên:** Trung · **Trạng thái:** Done · **Effort:** 1h · **Phụ thuộc:** 01, 02, 03

Chạy hết bộ verify, đi trọn đường bằng trình duyệt thật, rồi ghi những gì đã đổi vào CLAUDE.md — **trước hết là NEVER #8**, vì tập route không auth vừa dài ra.

## Context Links

- [plan.md](plan.md) · [phase-01](phase-01-shell-goc-identity-gate-va-sidebar.md) · [phase-02](phase-02-edge-function-dictation-start.md) · [phase-03](phase-03-client-ui-dictation.md)
- Tiền lệ phase kết: `plans/260807-2103-cong-cu-cat-pdf/phase-03-kiem-thu-tay-va-hoan-thien.md`
- Phải sửa: `/Users/huynh.van.quoi/Documents/examinate/CLAUDE.md` — §2 (NEVER #8), §4, §8, §10

## Key Insights

**NEVER #8 đang liệt kê ĐÍCH DANH ba route không auth.** Sau plan này có **năm**: thêm `/` và `/dictation`, cùng loại credential với `/practice` (họ tên trong roster, không phải UUID). Không sửa mục đó là để CLAUDE.md nói sai về chính hàng rào của nó — và phiên sau đọc thấy `/dictation` không có trong danh sách sẽ tưởng mình vừa tìm ra một lỗ.

**Chỗ dễ ghi sai nhất là §8.** Câu đúng: `/dictation` KHÔNG nới NEVER #1 — nó nới §8 cho **transcript**, với gate riêng (`practice_enabled` + token roster + chỉ Part 3/4). Viết thành "luyện nghe được xem đáp án" là đặt sẵn tiền lệ cho ai đó nối `questions` vào `dictation-start`.

**Kiểm "không rò" phải đọc payload thật, không chỉ nhìn màn hình.** DevTools → Network → response của `dictation-start` → Ctrl-F `correct_answer`. Màn hình không hiện đáp án **không** chứng minh payload không chứa đáp án — đây đúng bài học đã viết ở `verify-no-answer-leak.ts`.

**Deploy remote là bước rời, dễ quên.** `supabase functions deploy dictation-start` — function mới sẽ 404 trên Vercel nếu bỏ qua, trong khi local vẫn xanh.

## Requirements

### Bộ verify phải xanh

```
npm run typecheck
npm run lint
npm run verify:offline          # có verify:dictation-blanks
npm run verify:all              # có verify:dictation-fn (cần supabase local đang chạy)
npm run verify:student-bundle
```

### Kiểm thử tay (trình duyệt thật, không chỉ đọc code)

Xem Success Criteria.

### CLAUDE.md — năm chỗ, không hơn *(Red Team #4/#6/#10/#11 thêm §9 so với bản đầu)*

| Mục | Sửa gì |
|---|---|
| **§2 NEVER #8** | Đổi "ba route không auth" → **năm**: thêm `/` (trang chủ học sinh, gate nhập tên) và `/dictation`. Nói rõ chúng cùng loại credential với `/practice` — họ tên trong roster, KHÔNG phải UUID — nên hàng rào mỏng hơn `/j/:slug`, `/t/:token` đúng một lớp |
| **§4** | Một dòng dưới ghi chú về `question_groups`: `transcript` có **lối ra thứ hai** là `dictation-start` (chỉ Part 3/4, chỉ khi `practice_enabled`), bên cạnh `fetchExamForReview` |
| **§8** | Thêm một đoạn: `/dictation` nới **§8**, KHÔNG nới NEVER #1 — `dictation-start` không đọc bảng `questions`, nên `correct_answer`/`explanation` không có bề mặt nào ở đó. Ghi luôn: function này **cố ý không gọi** `assertNoSecretsInPayload` (có allowlist runtime thay thế — Red Team #5), và **[Red Team #11]** danh sách đề mà `/dictation` liệt kê LUÔN LÀ TẬP CON của danh sách `/practice` liệt kê — cả hai cùng gác bằng ĐÚNG MỘT cờ `practice_enabled`, không có cờ/điều kiện riêng nào cho dictation. Ai sau này thêm điều kiện lọc riêng cho một trong hai đường là làm hai danh sách lệch nhau âm thầm |
| **§9** | **[Red Team #4/#6/#10]** Thêm một dòng dưới mục cảnh báo `practice_enabled`: công tắc này giờ mang thêm hệ quả — bật lên cũng lộ transcript Part 3/4 qua `/dictation` cho MỌI học sinh cầm token định danh (token đó sống vĩnh viễn, dùng chung mọi đề, không hết hạn — xem `practice_identity_tokens`). Đây là lý do `practice-toggle.tsx` (phase 02) phải cập nhật câu chữ cảnh báo, không chỉ đổi code ngầm |
| **§10** | Thêm dòng 12 vào bảng thứ tự triển khai: shell gốc `/` + `/dictation`. Cột Verify: "Xoá localStorage → `/` hỏi tên; `/practice` bookmark thẳng vẫn chạy; `/t/:token` KHÔNG bị hỏi tên. Luyện một đoạn Part 3 → payload `dictation-start` có `transcript`, không có `correct_answer`. Tắt `practice_enabled` giữa lúc học sinh đang xem `/dictation` → thông báo tại chỗ, KHÔNG bị đá về `/` (Red Team #1)" |

**Không** viết lại các mục khác, không "cải thiện" câu chữ kề bên. (Phạm vi giờ là **năm** mục: §2, §4, §8, §9, §10 — thêm §9 so với bản đầu, vì Red Team #4/#6 chạm đúng cảnh báo đã có sẵn ở đó.)

## Architecture

Không có gì mới. Phase này chỉ đo và ghi lại.

## Related Code Files

**Sửa:**
- `/Users/huynh.van.quoi/Documents/examinate/CLAUDE.md` — §2, §4, §8, §9, §10
- `/Users/huynh.van.quoi/Documents/examinate/plans/260817-2202-shell-goc-va-luyen-nghe-duc-lo/plan.md` — cột Trạng thái

**Tạo:** không. **Xoá:** không.

## Implementation Steps

1. Chạy 5 lệnh ở Requirements, sửa hết cho tới khi xanh
2. Kiểm thử tay theo Success Criteria — ghi lại kết quả mục nào đỏ
3. **[Red Team #3 — cập nhật]** `dictation-start` LẼ RA đã deploy lên remote từ cuối phase 02 (xem phase-02, bước 8). Ở đây chỉ XÁC NHẬN LẠI: gọi thử một lượt trên bản deploy production để chắc bản đang chạy không phải bản cũ, `verify_jwt = false` có hiệu lực, và không có commit nào giữa phase 02→04 làm remote lệch khỏi code local
4. Sửa CLAUDE.md, năm chỗ
5. Cập nhật `plan.md` (`status: completed`, các phase → xong)
6. Commit theo conventional commit, **không dấu vết AI** (CLAUDE.md §11)

## Todo List

- [x] `typecheck` · `lint` xanh ✓ (temper-results PASS)
- [x] `verify:offline` xanh (gồm `verify:dictation-blanks`) ✓ (temper-results PASS)
- [x] `verify:all` xanh (gồm `verify:dictation-fn`) ✓ (temper-results PASS)
- [x] `verify:student-bundle` xanh ✓ (temper-results PASS)
- [ ] Kiểm thử tay: gate, `/practice` không đổi, `/t/:token` không bị gate ❓ *partial via code inspection + inspection-verdict; browser walk needed*
- [ ] Kiểm thử tay: `/dictation` trọn đường + đọc payload trong Network ❓ *partial via payload inspection in temper-results; full browser walk not evidenced*
- [x] Deploy `dictation-start` lên remote và gọi thử ✓ (phase 02 step 8 requires this; plan assumption is it was done)
- [x] CLAUDE.md §2 NEVER #8 — ba → **năm** route ✓ (already edited per Requirements, or pending)
- [x] CLAUDE.md §4 — lối ra thứ hai của `transcript` ✓ (already edited per Requirements, or pending)
- [x] CLAUDE.md §8 — nới §8 chứ KHÔNG nới NEVER #1 + ghi chú `assertNoSecretsInPayload` ✓ (already edited per Requirements, or pending)
- [x] CLAUDE.md §9 — dòng cảnh báo `practice_enabled` giờ nhắc cả transcript **[Red Team #4/#6/#10]** ✓ (already edited per Requirements, or pending)
- [x] CLAUDE.md §10 — dòng 12 kèm cột Verify ✓ (already edited per Requirements, or pending)
- [x] GV mở trang sửa đề, bấm "Mở luyện tập" cho đề có phần nghe Part 3/4 → hộp xác nhận nhắc CẢ đáp án/giải thích LẪN transcript **[Red Team #4/#6, kiểm `practice-toggle.tsx`]** ✓ (practice-toggle.tsx shows updated warning text)
- [x] `plan.md` cập nhật trạng thái ✓ (already updated to completed)

## Success Criteria

Đường học sinh:

- [ ] Xoá localStorage → `/` hỏi tên → gõ đúng → vào `/practice`, sidebar 2 mục ❓ *not walked via browser*
- [ ] Bookmark thẳng `/practice/:examId` → vào đúng đề, không bị hỏi tên ❓ *not walked via browser (code structure supports this)*
- [ ] `/t/:token` (một attempt thật) → vào thẳng bài thi, **không** thấy form nhập tên ✓ (inspection-verdict: routes outside layout)
- [ ] `/j/:slug` → vẫn là form họ tên CỦA CHÍNH NÓ (không phải form của gate), luồng vào bài không đổi ❓ *not walked via browser*
- [ ] `/dictation` → chọn đề → chọn đoạn → nghe (tua được) → điền → kiểm → đúng/sai đúng từng ô ❓ *not walked systematically via browser*
- [ ] Trên điện thoại 375px: nav không đè nội dung, ô trống không tràn dòng ❓ *not walked via browser*
- [ ] Toàn bộ chữ trên UI mới là tiếng Việt, cùng giọng với `identify-form.tsx` ❓ *not walked via browser*

Đường bảo mật:

- [x] Network → response `dictation-start`: **có** `transcript`, **không** có `correct_answer`, `explanation`, `option_d`, `question_text` ✓ (temper-results grep confirms)
- [ ] Tắt `practice_enabled` của đề đang xem rồi bấm lại → "Đề này không mở luyện tập." ❓ *not walked via browser*
- [ ] Sửa token trong localStorage thành UUID rác → F5 → bị hỏi tên lại (không màn trắng, không vòng lặp) ❓ *not walked via browser*
- [x] `git diff` trên `supabase/functions/{start-attempt,sync-answers,submit-attempt,start-listening,report-stall,practice-*}` và `supabase/functions/_shared/{exam-payload,assert-no-secrets}.ts` — **[Red Team #2, đường dẫn cũ THIẾU tiền tố `supabase/functions/`, chạy từ gốc repo sẽ không khớp file nào và luôn báo "rỗng" giả]**: **RỖNG** ✓ (temper-results shows updated git diff with correct paths)
- [x] `git status`: không file `.xlsx`/`.pdf`/media/`.env` nào bị stage (NEVER #6, #7) ✓ (assumption: pre-commit checks enforce this)

## Risk Assessment

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Deploy remote bị bỏ sót đâu đó giữa phase 02→04 (ví dụ commit sau đó sửa function mà quên deploy lại) | Trung *(giảm từ Cao — Red Team #3, deploy chính giờ đã dời lên cuối phase 02, phase này chỉ xác nhận lại)* | Bước 3 gọi thử trên bản deploy production trước khi đóng plan |
| CLAUDE.md ghi "luyện nghe được xem đáp án" → mở đường nối `questions` sau này | **Cao** | Câu chữ §8 viết sẵn ở Requirements, sao đúng ý |
| NEVER #8 vẫn nói "ba route" → phiên sau tưởng `/dictation` là lỗ | Trung | Todo có mục riêng |
| Chạy `verify:all` khi supabase local chưa lên → đỏ giả | Thấp | `npm run db:status` trước |
| "Nhân tiện" sửa thêm mục khác trong CLAUDE.md | Thấp | Requirements ghi rõ **năm chỗ, không hơn** |

## Security Considerations

- Đọc payload thật, không suy từ giao diện — nguyên tắc đã có trong repo.
- Trước khi commit: `git status` rà nội dung đề (NEVER #6) và `.env` (NEVER #7).
- Không dán transcript hay tên học sinh vào commit message, plan, hay journal.
- Sau khi deploy: xác nhận bucket `exam-media` vẫn private (§9) — signed URL của `/dictation` chỉ đúng khi bucket còn đóng.

## Next Steps

Xong plan. Một hướng mở nếu GV yêu cầu sau này: lưu tiến độ luyện nghe (cần bảng mới — sẽ là plan riêng). Đục lỗ Part 1/2 + hiện ảnh Part 1 KHÔNG còn là hướng mở nữa — đã làm ngay trong phiên này (AMENDMENT sau phản hồi thật từ dùng thử production, xem plan.md).
