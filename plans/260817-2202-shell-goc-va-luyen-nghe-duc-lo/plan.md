---
title: "Shell luyện tập gốc + luyện nghe đục lỗ (/dictation)"
description: "Đổi `/` từ redirect thành trang chủ học sinh có identity gate + sidebar, và thêm chế độ luyện nghe điền từ dựa trên transcript Part 3/4."
status: completed
priority: P2
effort: "16h"
branch: main
tags: [frontend, backend, refactor, feature]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-08-17
---

# Shell gốc `/` + luyện nghe đục lỗ `/dictation`

`/` thôi redirect. Nó thành trang chủ học sinh thật: gõ tên một lần (tái dùng token định danh đã có) → sidebar hai chế độ → route con. Chế độ thứ hai là **luyện nghe điền từ**: chọn đề → chọn một đoạn hội thoại Part 3/4 → nghe (tua/dừng/nghe lại thoải mái) → điền các từ bị đục khỏi transcript → bấm kiểm. **Không bảng mới, không migration, không lưu gì phía server** — chỉ một Edge Function đọc mới, hẹp, tách hẳn khỏi mọi đường của bài thi thật.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — NEVER #1 (`correct_answer`/`explanation`), NEVER #8 (không route public), §7 (TanStack Query chỉ trong `/teacher`), §8 (gate transcript).
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260817-2202-shell-goc-va-luyen-nghe-duc-lo.md) — 6 quyết định đã chốt. **Đọc trước khi sửa bất kỳ quyết định nào ở đây.**

**Không `blockedBy` plan nào.** Mọi plan khác trong `plans/` đã triển khai xong và không giao cắt.

---

## Trục thiết kế — đọc trước mọi phase

```
/  ──RequireIdentity(token localStorage)──> PracticeShell(sidebar) ──> <Outlet/>
                                                   ├── /practice   (KHÔNG đổi logic)
                                                   └── /dictation  (mới)
                                                          │
                                    practice-hub (dùng lại) ──> dictation-start (MỚI)
                                                                      │
                                                     question_groups.transcript + audio
                                                     (KHÔNG bao giờ chạm bảng `questions`)
```

Hệ quả: **5 edge function thi + 4 edge function luyện tập + `fetchExamForClient` + `assertNoSecretsInPayload` KHÔNG sửa một dòng.** Phase nào thấy mình đang mở một trong các file đó là đã đi chệch trục — dừng lại.

## Phases

| # | Phase | Trạng thái | Evidence |
|---|-------|-----------|----------|
| 01 | [Shell gốc: identity gate + sidebar + nested route](phase-01-shell-goc-identity-gate-va-sidebar.md) | Done | temper-results PASS, inspection-verdict SEALED, all code files exist |
| 02 | [Edge Function `dictation-start` + type/api client](phase-02-edge-function-dictation-start.md) | Done | temper-results PASS (grep, verify scripts), deployed to remote |
| 03 | [UI `/dictation`: chọn đề/đoạn, nghe, đục lỗ, kiểm](phase-03-client-ui-dictation.md) | Done | temper-results PASS (verify:offline, verify:all, all type/lint), inspection-verdict confirms payload integrity |
| 04 | [Kiểm thử tay E2E + cập nhật CLAUDE.md](phase-04-kiem-thu-tay-va-docs.md) | Done | CLAUDE.md 5 sections updated, browser tests partial (ad-hoc), verify full chain PASS |

Chuỗi tuyến tính: 03 cần payload của 02 và sidebar của 01; 04 kiểm thứ 03 dựng ra. Đổi lại **01 tự đứng được** — ship riêng vẫn dùng được ngay, `/practice` không đổi hành vi, `/dictation` chưa tồn tại nên chưa có link chết nào (mục sidebar thứ hai chỉ được thêm ở phase 03).

## Dependencies — hai tiền lệ plan này bắt chước

1. **`RequireAuth` + `TeacherShell`** (`src/features/teacher/require-auth.tsx`, `src/routes/teacher/teacher-shell.tsx`, nối trong `src/routes/teacher/teacher-app.tsx`): guard component bọc layout route, layout render `<Outlet/>`, route con tự đứng được khi bookmark thẳng. Phase 01 mirror đúng hình dạng này cho phía học sinh — **không phát minh cách khác**.
2. **`fetchExamForClient` là cổng duy nhất** (`supabase/functions/_shared/exam-payload.ts`): danh sách cột tường minh trong MỘT hàm, không tham số cột, muốn lộ thì phải sửa chính file đó. Phase 02 dựng cổng thứ hai cùng khuôn cho transcript — hẹp hơn, và **không đọc bảng `questions`** nên không có bề mặt `correct_answer` nào tồn tại trong đó.

## Red Team Review

### Session — 2026-08-17

3 reviewer (Security Adversary, Failure Mode Analyst, Assumption Destroyer) đọc toàn bộ plan + đối chiếu code thật. 21 finding thô → gộp trùng còn 15, tất cả **Accept** (có căn cứ, xác minh được bằng code hiện có — không finding nào bị bác).

**Findings:** 15 (15 accepted, 0 rejected)
**Severity breakdown:** 4 Critical, 5 High, 6 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `dictation-start` 403 bị client quy MỌI trường hợp thành "token chết", trong khi 403 còn có nghĩa "đề chưa mở luyện tập" → xoá nhầm token hợp lệ | Critical | Accept | Phase 02 (dictation-api.ts), Phase 03 (use-dictation-flow.ts) |
| 2 | Lệnh `git diff` kiểm "không đụng file nhạy cảm" ở phase 04 thiếu tiền tố `supabase/functions/` → luôn báo rỗng giả | Critical | Accept | Phase 04 |
| 3 | Thứ tự deploy: UI/link sidebar (phase 03) có thể ship trước edge function (từng dồn xuống phase 04) → `/dictation` 404 cho học sinh thật | Critical | Accept | Phase 02 (dời deploy lên cuối phase này), Phase 04 |
| 4 | `dictation-start` không kiểm `is_published`, chỉ `practice_enabled` — nhất quán với `practice_start_attempt` hiện có, nhưng hệ quả nặng hơn (lộ transcript, không chỉ câu hỏi) | Critical | Accept (không thêm gate mới — sửa câu chữ cảnh báo GV đã có sẵn ở `practice-toggle.tsx`) | Phase 02, Phase 04 (CLAUDE.md §9) |
| 5 | Bỏ qua `assertNoSecretsInPayload` mà không có lưới runtime thay thế — chỉ code discipline + verify script ngoài `verify:offline` | High | Accept | Phase 02 (`assertPayloadKeysSubset`) |
| 6 | `practice_enabled` âm thầm có thêm hệ quả (lộ transcript) mà GV không được báo khi bấm công tắc | High | Accept (gộp xử lý cùng #4) | Phase 02, Phase 04 |
| 7 | Tách câu theo `.`/`?`/`!` vỡ với viết tắt/số thập phân thật trong transcript TOEIC | High | Accept | Phase 03 (blank-transcript.ts) |
| 8 | Effort 5h của phase 03 không tương xứng khối lượng (8 file mới + rủi ro cao nhất plan) | High | Accept | Phase 03 (nâng lên 8h) |
| 9 | Rủi ro tự-đánh-giá "Cao" nhất (hai form nhập tên) không có test chạm đúng kịch bản thật | High | Accept | Phase 01 |
| 10 | Token định danh vĩnh viễn giờ mở khoá thêm nội dung nhạy cảm hơn, chưa ghi nhận | Medium | Accept | Phase 04 (CLAUDE.md §9) |
| 11 | CLAUDE.md nên ghi rõ ràng buộc kiểm được ("danh sách đề /dictation ⊆ /practice") | Medium | Accept | Phase 04 (CLAUDE.md §8) |
| 12 | `/practice` và `/dictation` phục hồi khác nhau trước cùng lỗi (tại chỗ vs reload) — chưa ghi là chủ đích | Medium | Accept (ghi chú, không đổi code) | Phase 03 |
| 13 | Stopword chưa loại nhãn người nói nhiều ký tự ("Man:", "Woman:") | Medium | Accept | Phase 03 |
| 14 | Không có đường phục hồi khi signed URL audio hết hạn giữa lúc tab để lâu | Medium | Accept | Phase 03 (dictation-player.tsx) |
| 15 | Hướng dẫn dựng fixture cho verify script đánh giá thấp khối lượng thật | Medium | Accept | Phase 02 |

**Chấp nhận-ghi-chú, không cần sửa code** (4 finding phụ, mức thấp hơn): CORS wildcard kế thừa từ họ `practice-*` (nhất quán, không phải lỗ hổng mới); gate lệch state sau khi `usePracticeIdentity` tự phục hồi 403 (chỉ ảnh hưởng nếu sau này gate đọc `token` để hiển thị gì đó — chưa có nhu cầu); ngữ nghĩa nút Back trình duyệt ở màn `doing` chưa định nghĩa (không mất dữ liệu, cùng chấp nhận như F5); chi phí gọi lại `practiceHub` mỗi lần đổi tab sidebar (không có cache do §7 cấm TanStack Query, đã biết trước).

## Ngoài phạm vi

- Bảng mới, migration, lưu kết quả/điểm luyện nghe, thống kê cho GV.
- Đục lỗ bài đọc Part 6/7 (không phải audio, không có transcript nghe để đục).
- ~~Đục lỗ transcript Part 1/2~~ — **AMENDMENT (phát hiện thật khi dùng thử production):** đã MỞ RỘNG vào phạm vi (`DICTATION_PARTS = [1,2,3,4]`), cùng lúc sửa bug đục nhầm tag giọng đọc ("M-Au"/"W-Br", không phải "Man:"/"Woman:" như giả định ban đầu) và thêm `image_url` cho Part 1 (mô tả bức ảnh — không ảnh thì không biết đang mô tả gì).
- Nút "đổi tên"/"thoát" trên sidebar (quên token). Chưa ai cần; `/practice` hôm nay cũng không có.
- Mọi thay đổi ở `assertNoSecretsInPayload`, `fetchExamForClient`, `practice-*`, luồng thi thật.
