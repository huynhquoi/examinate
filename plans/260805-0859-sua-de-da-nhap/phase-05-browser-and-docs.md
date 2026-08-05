# Phase 05 — Browser thật + docs

**Ưu tiên:** Trung bình · **Trạng thái:** ⚪ chưa làm · **Effort:** S · **Phụ thuộc:** 04

Suite offline cho logic thuần, kiểm bằng Chrome thật, rồi ghi lại những gì phiên sau cần biết.

## Context

- [plan.md](plan.md) · [phase 03](phase-03-client-data-layer.md) · [phase 04](phase-04-client-ui-trang-sua-de.md)
- Mẫu suite offline: `scripts/verify-answer-storage.ts`, `scripts/verify-timer-math.ts`
- Mẫu browser thật: `scripts/verify-browser-audio-cut.ts` (puppeteer-core, Chrome hệ thống)
- Harness: `scripts/lib/verify-harness.ts` → `harnessCountsFailures()`
- HANDOFF phải cập nhật: `plans/260728-1303-toeic-test-platform/HANDOFF.md`

## Key Insights

**Typecheck + unit test KHÔNG bắt được bug treo màn hình.** Đã sập ở `take-exam.tsx`: typecheck, lint và 13 suite đều xanh trong khi trang không bao giờ render (HANDOFF §2). Chỉ browser thật thấy.

**Chrome đã có ở `/Applications/Google Chrome.app`.** Dùng `puppeteer-core` cài trong thư mục TẠM, **đừng** thêm vào `package.json` — không kéo Chromium 200MB vào repo.

**Suite e2e phải tự dọn, hoặc `db:reset` trước khi chạy.** Attempt seed dùng chung giữ `attempt_answers` qua các lần chạy → kỳ vọng vỡ vì trạng thái sót, không vì code sai.

## Requirements

### `verify:edit-dirty-state` — offline, không cần DB

Unit test `group-dirty-state.ts`:

- Sửa rồi hoàn tác → `isGroupDirty` = `false`
- Gõ `transcript` rồi xoá sạch (`''` vs `null`) → `false`
- Đổi 1 ký tự trong `option_b` → `true`, và `changedQuestionIds` trả đúng 1 id
- Đổi `correct_answer` → `answerChanged` = `true`
- Đổi chỉ `explanation` → `answerChanged` = `false`
- Thêm/bớt phần tử `passages` → `true`
- **ĐỐI CHỨNG:** hai object giống hệt → `false` (thiếu case này thì hàm `return true` luôn cũng pass hết case trên)
- **Kiểm harness:** `harnessCountsFailures()`

### `verify:edit-exam-browser` — Chrome thật

Kịch bản đầy đủ trên local stack:

1. Đăng nhập GV → `/teacher/exams`
2. Bấm **Xem & sửa** trên đề đã import
3. Trang render đủ 200 câu, lưới bên trái đủ ô, **không treo ở "Đang tải…"**
4. Sửa `explanation` một câu → nút Lưu bật, ô trong lưới đổi màu "chưa lưu"
5. Bấm Lưu → toast xanh, ô đổi "vừa lưu", F5 thấy nội dung mới
6. Đổi `correct_answer` → dialog xác nhận hiện, nói đúng số bài sẽ chấm lại
7. Xác nhận → toast báo `regraded` / `changed`; mở trang kết quả thấy điểm đã đổi
8. Thay ảnh một group → preview đổi, Lưu, F5 vẫn thấy ảnh mới
9. Bật `is_published` ở trang Đề thi → quay lại trang sửa: banner khoá hiện, **không nút Lưu nào bấm được**
10. Sửa một nhóm rồi bấm rời trang → cảnh báo chưa lưu

### Docs

- `plans/260728-1303-toeic-test-platform/HANDOFF.md`: thêm mục kiểm tay cho trang sửa đề (mẫu: §10 "Kiểm trang nhập đề bằng tay"), cập nhật số suite của `verify:all`
- `plans/260805-0859-sua-de-da-nhap/plan.md`: đánh dấu phase xong
- `docs/project-changelog.md` (nếu có): một dòng cho tính năng này
- **CLAUDE.md**: thêm dòng ở §10 — cơ chế sửa đề, và ghi rõ `edit-exam` là **lối ra thứ hai** của `correct_answer` bên cạnh `get-result`

## Related Code Files

**Tạo:**
- `scripts/verify-edit-dirty-state.ts`
- `scripts/verify-edit-exam-browser.ts`

**Sửa:**
- `package.json` — `verify:edit-dirty-state` → nối vào `verify:all` **và** `verify:offline`
- `plans/260728-1303-toeic-test-platform/HANDOFF.md`
- `CLAUDE.md` — §10 và ghi chú lối ra của `correct_answer`

`verify:edit-exam-browser` **không** vào `verify:all` — nó cần Chrome và local stack đang chạy. Giống `verify:browser-audio-cut`, chạy tay.

## Implementation Steps

1. `verify-edit-dirty-state.ts` — offline, nhanh, chạy trước.
2. Nối vào `verify:all` + `verify:offline`.
3. `npm run db:reset` → import lại đề mẫu (web hoặc CLI).
4. `verify-edit-exam-browser.ts` — mẫu `verify-browser-audio-cut.ts`.
5. Chạy 10 bước kịch bản. Bug nào cũng quay lại sửa ở phase tương ứng, không vá tại đây.
6. `npm run verify:all` → phải xanh, đếm lại số suite.
7. Cập nhật HANDOFF + CLAUDE.md.

## Todo List

- [ ] `scripts/verify-edit-dirty-state.ts` + đối chứng + `harnessCountsFailures()`
- [ ] `package.json`: nối vào `verify:all` và `verify:offline`
- [ ] `scripts/verify-edit-exam-browser.ts`
- [ ] Chạy đủ 10 bước kịch bản browser
- [ ] `npm run verify:all` xanh, ghi lại số suite mới
- [ ] HANDOFF: mục kiểm tay + số suite
- [ ] CLAUDE.md: §10 + ghi chú `edit-exam` là lối ra thứ hai của `correct_answer`
- [ ] `plan.md`: đánh dấu 5 phase xong

## Success Criteria

- [ ] `npm run verify:all` exit 0, số suite tăng đúng 4 (`test:edit-exam-group`, `verify:edit-exam`, `verify:edit-dirty-state`, + `:remote` của SQL test vào `verify:all:remote`)
- [ ] `npm run verify:offline` exit 0
- [ ] `npm run verify:student-bundle` xanh — bundle trang thi **không** chứa code trang sửa
- [ ] 10 bước kịch bản browser đều đạt
- [ ] Chèn kỳ vọng cố tình sai vào `verify-edit-dirty-state` → FAIL, exit ≠ 0
- [ ] HANDOFF đọc xong là dựng lại được môi trường và kiểm tay được trang này

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Suite browser xanh giả vì trang chưa render xong | Chờ selector cụ thể, không `setTimeout`. Kiểm đếm ô trong lưới = 200 |
| `verify:all` fail hàng loạt với 503 | Edge container chết. `docker ps \| grep edge` TRƯỚC khi nghi code (HANDOFF §2) |
| Quên cập nhật HANDOFF → phiên sau mò lại từ đầu | Là một mục trong Todo, không phải việc dọn sau |

## Security Considerations

- `verify:student-bundle` là phép kiểm cuối rằng `correct_answer` không rò sang bundle HS. Phải xanh, không được bỏ qua.
- Suite browser đăng nhập bằng tài khoản GV seed của local stack. Không hardcode mật khẩu remote.

## Next Steps

Xong plan. Việc còn lại nằm ngoài phạm vi: deploy `edit-exam` lên remote (`supabase functions deploy edit-exam`) + chạy migration remote — làm cùng lượt deploy tiếp theo, không phải việc riêng của plan này.
