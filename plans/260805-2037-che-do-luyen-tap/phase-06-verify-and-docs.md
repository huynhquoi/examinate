# Phase 06 — Verify E2E + browser thật + docs

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** S · **Phụ thuộc:** 02, 03, 04, 05

Chạy trọn đường học sinh đi một lần thật, rồi cập nhật `CLAUDE.md` — §2, §4, §9, §10 sẽ nói sai sau phase 01–05.

## Context

- [plan.md](plan.md) · các phase 01–05
- Mẫu E2E: `scripts/verify-join-flow.ts` (đi trọn chuỗi function thật, gom mọi response rồi grep bí mật một lần ở cuối) · `scripts/verify-no-answer-leak.ts`
- Fixture dùng lại: `scripts/lib/exam-fixtures.ts` (`buildExam`, `cleanupExam`, `getTeacherId`, `postFunction`) · `scripts/lib/verify-harness.ts`
- Docs phải sửa: `CLAUDE.md` §2 (NEVER #1 + NEVER #8) · §4 (schema) · §9 (checklist) · §10 (bước mới)
- `plans/260728-1303-toeic-test-platform/HANDOFF.md` — thêm bẫy mới nếu gặp

## Key Insights

**Không có `docs/` trong repo này. `CLAUDE.md` LÀ tài liệu**, và là thứ mọi phiên sau đọc đầu tiên. Để nó nói sai về schema thì phiên sau sẽ code theo cái sai đó. Không phải bước dọn dẹp cho đẹp.

**Cái các suite phase 01–05 KHÔNG phủ: đường nối, và ranh giới phạm vi.**
`test:practice` test 5 RPC. `verify:practice-fn` test từng function. Không suite nào chứng minh hai điều quan trọng nhất:

1. Token định danh từ `practice-join` **thật sự** dùng được để mở lượt, nộp, và nhận đáp án.
2. Luyện Part 5 rồi nhận **đúng 30 câu** — không phải 200. Đây là rủi ro Cao duy nhất của plan (`filterToParts` theo scope, phase 02), và nó chỉ hỏng ở **đường nối** giữa RPC và function.

Phép thử phải **ĐẾM**, không chỉ `grep`. Grep tìm `correct_answer` sẽ xanh cả khi payload có 200 câu — vì `correct_answer` là thứ đường này *được phép* trả.

**Ba việc chỉ browser thật làm được:** `beforeunload` confirm có thật sự hiện, audio 54 đoạn phát liền mạch không khe hở, và `<audio controls>` ở trang xem lại nghe lại được. Không mô phỏng được bằng script.

**NEVER #1 KHÔNG bị sửa, §8 thì có.** Câu chữ trong `CLAUDE.md` phải nói đúng chỗ đó — viết "NEVER #1 có ngoại lệ" là mở một cái cửa rộng hơn thực tế cho phiên sau. Xem bảng Docs.

## Requirements

### `scripts/verify-practice-flow.ts` → `npm run verify:practice-flow`

Chạy trên stack local, dựng dữ liệu rồi dọn (kể cả khi fail):

```
 1. Seed: 1 đề đủ 200 câu + audio (buildExam), practice_enabled = true, is_published = FALSE
          2 HS trong roster
 2. practice-join HS A → identityToken; gọi LẠI → CÙNG token, bảng vẫn 1 hàng
 3. practice-hub → đề CÓ trong danh sách dù is_published = false
 4. practice-start scope=part part=5 → ĐẾM: questions.length === 30, mọi part === 5
 5. grep response bước 4 → KHÔNG correct_answer / explanation / transcript
 6. practice-submit lượt đó, gửi kèm cả đáp án Part 6 (cố tình)
      → ĐẾM: questions.length === 30, mọi part === 5
      → rawTotal === 30, câu Part 6 KHÔNG có trong practice_answers
      → có correct_answer + explanation (đúng thiết kế)
 7. practice-submit lại lượt đó → cùng số, submittedAt KHÔNG đổi
 8. practice-start scope=part part=5 lần nữa → practiceAttemptId KHÁC (làm lại vô hạn)
 9. practice-start scope=full → 200 câu; submit → total là số tra bảng, rawTotal === 200
10. practice-submit bằng identityToken của HS B lên lượt của HS A → 403
11. practice-start trên đề practice_enabled = FALSE → lỗi practice_closed
12. Tắt practice_enabled giữa lúc lượt đang dở → practice-submit VẪN nộp được
13. practice-join với tên không trong roster → name_not_in_roster
14. Đếm hàng: practice_identity_tokens === 1 (không phình theo số lần gọi)
15. Đường thi thật KHÔNG bị đụng: start-attempt bằng token attempt thật vẫn chạy,
    exam_attempts / attempt_answers không có hàng nào mới từ đường luyện tập
```

Bước 12 và 15 là hai bước quan trọng nhất mà không suite nào khác có. Bước 12 chốt rằng `grade_practice_attempt` cố ý **không** kiểm `practice_enabled` (tắt cờ không được cắt bài em đang làm). Bước 15 chốt trục thiết kế.

### `scripts/verify-practice-scope.ts` → `npm run verify:practice-scope`

Tách riêng vì nó là rủi ro **Cao** và phải đỏ rất ồn ào nếu vỡ. Vòng qua **cả 7 part** của một đề đủ: luyện part N → payload review phải có **đúng** `PART_SPEC[N].count` câu, và mọi câu phải thuộc part N. Rồi `scope='full'` → 200.

Dùng `PART_SPEC` từ `src/lib/toeic-constants.ts` làm số kỳ vọng — không gõ tay 6/25/39/30/30/16/54 vào script.

### Browser thật (chạy 2026-08-06, Puppeteer trên dev server local — kết quả thật, không phải suy từ code)

| Mục | Kỳ vọng | Kết quả |
|---|---|---|
| Mở `/practice` tab sạch → nhập tên → hub → luyện Part 5 → nộp | Thấy đáp án + giải thích ngay | ✅ Đúng — review hiện "đúng/sai" + "bạn chọn"/"đúng" + "Giải thích:" ngay sau khi nộp, không cần GV làm gì |
| F5 trên `/practice` | Không hỏi tên lại | ✅ Đúng — reload vào thẳng hub, không hỏi tên |
| Xoá localStorage → nhập tên lại | Vào hub như cũ | ✅ Đúng — gõ lại đúng tên, lịch sử luyện tập (số lượt) còn nguyên |
| GV xoá em đó khỏi roster → mở lại `/practice` | **Hiện form nhập tên**, không màn hình lỗi treo | ✅ Đúng — xoá `Phạm Thị D` bằng SQL rồi reload với token cũ, `practice-hub` 403 → tự quên token → hiện form nhập tên trong một bước |
| DOM + Network trang nhập tên | Không tên nào trong roster xuất hiện; 0 request trước khi bấm | ✅ Đúng — grep HTML không có tên nào; network capture xác nhận 0 request tới `55321` trước khi bấm "Vào luyện tập" |
| Luyện Part 3 → nghe | 13 đoạn liền mạch, mỗi lúc đúng 3 câu, **không tua được** | ⚠️ CHƯA KIỂM — cần audio thật (fixture test dùng path giả, không phát được). Để người dùng tự nghe với đề thật khi có |
| Trang xem lại Part 3 | `<audio controls>` nghe lại từng đoạn + có transcript | ⚠️ CHƯA KIỂM — cùng lý do trên |
| Full test → phần Nghe xong sang phần Đọc | Part 1–4 biến khỏi UI | ✅ Đúng — dựng đề 200 câu (`duration_listening=6s` để lưới an toàn hết-giờ chạy nhanh không cần audio phát được), xác nhận: phần Nghe hiện đúng nhóm câu Part 1-4, sau ngưỡng tự chuyển "Phần Đọc" (đồng hồ 1:14:58 ≈ 75'), Part 1-4 **biến hẳn khỏi UI**, hiện đúng 100 câu (30+16+54) bắt đầu từ câu 101 |
| Đang làm dở, bấm reload | Confirm hiện; xác nhận → về hub | ✅ Đúng — test cả 2 nhánh: CHƯA chọn câu nào → reload **không** hiện confirm; đã chọn 1 câu → reload **có** hiện `beforeunload` dialog, dismiss thì vẫn ở màn làm bài (không mất gì) |
| GV bật luyện tập cho đề **đang mở thi** | Hộp `destructive`, nhãn "Tôi hiểu, vẫn bật" | ✅ Đúng — nguyên văn: *"Đề này đang mở thi. Bật luyện tập là phát đáp án cho lớp trong lúc còn có em chưa nộp. Đóng đề trước, hoặc chọn đề khác."* + nút "Tôi hiểu, vẫn bật" / "Thôi" |
| GV tắt luyện tập trong lúc em đang làm | Em ấy vẫn nộp được, vẫn thấy đáp án | ✅ Đã xác nhận ở tầng script (`verify-practice-flow.ts` bước 12, nằm trong `verify:all` xanh) — không lặp lại ở browser vì đã phủ đủ |
| Badge trên `/teacher/exams` | Hiện/mất đúng theo cờ | ✅ Đúng — "Luyện tập: đang mở" hiện khi bật, biến mất khi tắt (xác nhận cả hai chiều) |
| `/teacher/students/:id/practice` | Lượt bỏ dở hiện mờ; lượt part hiện "—" ở cột Điểm | ✅ Đúng — 1 lượt "bỏ dở" (từ chính test reload-confirm phía trên, dismiss = bỏ dở thật) hiện đúng nhãn, "—" ở Đúng/Tổng/Điểm/Thời gian; lượt đã nộp hiện "0/3" nhưng Điểm vẫn "—" (đúng — `scope=part` không có quy đổi). "Câu hay sai" lọc theo 1 đề cụ thể (không phải "Tất cả") — đúng fix M2 |

**Ghi chú:** hai mục ⚠️ (Part 3 nghe liền mạch, `<audio controls>` xem lại) là hai việc **chỉ tai người mới xác nhận được** (âm thanh có liền mạch/có nghe được không) — không có audio thật trong môi trường dev (chỉ path giả để test cấu trúc). Cơ chế kỹ thuật bên dưới (offset, ẩn/hiện part, chuyển phase) đã được xác nhận đúng qua mục "Full test" ở trên, dùng chung code với luyện Part 3 lẻ. Khi có đề thật kèm audio, nghe thử 1 lần là đủ đóng hai mục này.

DB sau khi test đã `npm run db:reset && npm run seed:scores` để về đúng trạng thái sạch ban đầu (2 HS, 2 đề seed, 0 lượt luyện tập).

### Docs — `CLAUDE.md`

| Chỗ | Sửa gì |
|---|---|
| §2 NEVER #1 | Thêm một câu, **chính xác về phạm vi**: `correct_answer`/`explanation` vẫn KHÔNG bao giờ về client *trong lúc làm bài* — kể cả luyện tập (`practice-start` đi qua đúng cổng `fetchExamForClient`). Thứ luyện tập nới là gate `review_unlocked_at` của **§8**, không phải NEVER #1 |
| §2 NEVER #8 | Route thứ BA không auth: `/practice`. Nói thẳng nó **không có UUID gác** — credential là họ tên trong roster; ba thứ giữ nó ở mức chấp nhận được (không liệt kê tên · `noindex` · chỉ đề GV chủ động bật) |
| §4 schema | Thêm `practice_enabled` trên `exams`; thêm `practice_identity_tokens` / `practice_attempts` / `practice_answers`; ghi lý do bảng TÁCH BIỆT (clamp/cron/trigger của `exam_attempts` không áp dụng) và lý do `is_correct` là `not null` |
| §4 | Ghi rõ `practice_enabled` **độc lập** `is_published` — hai cờ, hai cửa. Đề đã đóng vẫn luyện được, và đó là ca dùng chính |
| §8 | Thêm cột/đoạn: ở luyện tập, ba điều kiện thay `review_unlocked_at` — `practice_enabled` + `submitted_at` + **lọc theo scope** |
| §9 checklist | Thêm: **đề đang mở thi KHÔNG được `practice_enabled`**; sau kỳ thi bật luyện tập là việc bình thường (không phải rủi ro) |
| §10 | Thêm bước 10 "Chế độ luyện tập" + cột verify: luyện Part 5 nhận đúng 30 đáp án, không phải 200 |
| §10 | Ghi ghi chú trục: 5 edge function thi + `grade_attempt` + cron KHÔNG bị đụng; phiên nào thấy mình sửa chúng vì luyện tập là đã đi chệch |
| §6 | Một dòng: luyện tập dùng lại `useSequentialAudio` với offset **client**, KHÔNG stall credit, KHÔNG resume-by-offset |
| HANDOFF.md | Thêm bẫy mới nếu gặp |

### Chạy hết

`npm run verify:all` phải xanh trọn — gồm `test:practice`, `verify:practice-fn`, `verify:practice-flow`, `verify:practice-scope`.

## Related Code Files

**Tạo:** `scripts/verify-practice-flow.ts` · `scripts/verify-practice-scope.ts`
**Sửa:** `package.json` (2 script + nối `verify:all`) · `CLAUDE.md` · `plans/260728-1303-toeic-test-platform/HANDOFF.md` (nếu có bẫy mới)

## Implementation Steps

1. `verify-practice-flow.ts` theo 15 bước; dọn dữ liệu ở `finally`
2. `verify-practice-scope.ts` — vòng 7 part, số kỳ vọng lấy từ `PART_SPEC`
3. npm scripts + nối `verify:all`
4. `npm run verify:all` — sửa tới khi xanh trọn
5. Chạy checklist browser thật, ghi kết quả vào phase này
6. Sửa `CLAUDE.md` theo bảng trên
7. Đánh dấu 🟢 các phase trong `plan.md`

## Todo List

- [ ] `verify-practice-flow.ts` (15 bước, có dọn dữ liệu)
- [ ] `verify-practice-scope.ts` (7 part + full, số từ `PART_SPEC`)
- [ ] 2 npm script + nối `verify:all`
- [ ] `npm run verify:all` xanh trọn
- [ ] Checklist browser thật — 13 mục, ghi kết quả vào file này
- [ ] `CLAUDE.md` §2 (×2) · §4 (×2) · §6 · §8 · §9 · §10 (×2)
- [ ] HANDOFF.md nếu có bẫy mới
- [ ] Cập nhật trạng thái phase trong `plan.md`

## Success Criteria

- [ ] `npm run verify:all` xanh, không skip mục nào
- [ ] Token từ `practice-join` đi được trọn đường: hub → start → submit → có đáp án
- [ ] Luyện part N → **đúng** `PART_SPEC[N].count` câu ở CẢ `practice-start` và `practice-submit`, với cả 7 part
- [ ] `practice-start` không response nào chứa `correct_answer` / `explanation` / `transcript`
- [ ] `practice_identity_tokens` có **1 hàng** sau 5 lần `practice-join` cùng tên
- [ ] Tắt `practice_enabled` giữa lúc đang làm → vẫn nộp được
- [ ] `exam_attempts` / `attempt_answers` **không có hàng nào mới** sau khi chạy trọn suite luyện tập
- [ ] `git diff` trên `supabase/functions/{start-attempt,sync-answers,submit-attempt,start-listening,report-stall}/` → **rỗng**
- [ ] `git diff` trên `supabase/migrations/20260731100000_*` và `20260731160000_*` → **rỗng**
- [ ] `grep -rn "review_unlocked_at" supabase/functions/practice-*/` → rỗng (luyện tập không mượn gate đó)
- [ ] 13 mục browser thật đều đạt
- [ ] `CLAUDE.md` §4 khớp schema thật (đọc §4 rồi đối chiếu `\d practice_attempts`, `\d practice_answers`, `\d exams`)
- [ ] `CLAUDE.md` §2 nói ĐÚNG rằng nới là §8 chứ không phải NEVER #1

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Suite xanh nhưng HS nhận đáp án cả đề | `verify-practice-scope` **đếm** số câu ở cả 7 part; grep một mình không bắt được |
| Suite xanh nhưng HS không vào được | Bước 2–4 của `verify-practice-flow`: token phải qua được `practice-start` thật |
| `CLAUDE.md` nói NEVER #1 "có ngoại lệ" → phiên sau nới rộng hơn thật | Câu chữ đã soạn sẵn trong bảng Docs; Success Criteria kiểm đúng câu đó |
| Đường thi thật bị đụng mà không ai thấy | Hai phép thử `git diff` rỗng trong Success Criteria |
| `verify:all` phình, chạy chậm rồi bị bỏ qua | 4 script mới đều nhẹ; không thêm bước cần build |
| Bẫy môi trường mất thời gian lần hai | Ghi vào HANDOFF ngay khi gặp, không để cuối |

## Security Considerations

Thêm vào checklist §9 hai dòng, và cả hai đều là công tắc GV phải nhớ:

- **Đề đang mở thi (`is_published = true`) KHÔNG được `practice_enabled = true`.** Phase 05 cảnh báo lúc bấm và hiện badge ở danh sách đề, nhưng cái cuối cùng chặn vẫn là GV.
- Sau kỳ thi: `is_published = false` **và** chặn hết link (§9 cũ). Bật `practice_enabled` cho đề vừa đóng là việc **đúng**, không phải rủi ro — đó là ca dùng chính của tính năng này.

## Next Steps

Xong phase này là hết plan. Nếu phiên sau thấy cần gộp luyện tập vào `exam_attempts`, hoặc cần `sync-answers` cho luyện tập, hoặc cần resume-by-offset: đọc quyết định #3 và #7 trong [biên bản](../reports/brainstorm-260805-2037-che-do-luyen-tap.md) và mục "Bốn câu để ngỏ" trong [plan.md](plan.md) trước.
