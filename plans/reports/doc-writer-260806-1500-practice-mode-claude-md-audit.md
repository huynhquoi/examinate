# Audit: CLAUDE.md + HANDOFF.md vs code thật (Chế độ Luyện tập)

Phạm vi: đối chiếu mọi câu CLAUDE.md nói về luyện tập (§2 NEVER #1/#8, §4 schema, §6, §8, §9, §10)
với migration `20260805180000_practice_mode.sql`, 4 Edge Function `practice-*`, `src/routes/practice.tsx`,
`src/features/practice/**`, phần GV trong `src/features/teacher/**` + `src/routes/teacher/**`. Và
HANDOFF.md mục 103/104.

## Kết quả: KHÔNG cần sửa gì. Mọi điểm đối chiếu đều KHỚP code thật.

### Đối chiếu chi tiết

| CLAUDE.md nói | Code thật | Khớp? |
|---|---|---|
| §2 NEVER#1 (dòng 37-40): `practice-start` đi qua ĐÚNG cổng `fetchExamForClient` | `practice-start/index.ts:20,123` import và gọi `fetchExamForClient` | ✓ |
| §2 NEVER#8 (dòng 62-76): route `/practice`, không UUID, credential = họ tên, 3 giảm nhẹ (form không liệt kê/gợi ý, noindex, chỉ đề `practice_enabled` mới lộ) | `App.tsx:83` route `/practice`; `identify-form.tsx` không placeholder ví dụ, `autoComplete="off"`; `index.html:7` `noindex,nofollow`, `robots.txt` `Disallow: /`; `practice-hub/index.ts:41` filter `.eq('practice_enabled', true)` | ✓ |
| §4 schema: `exams.practice_enabled` độc lập `is_published` | migration dòng 41-44 | ✓ |
| §4 schema: `practice_identity_tokens` (token PK, student_id UNIQUE, last_seen_at) | migration dòng 49-58 | ✓ |
| §4 schema: `practice_attempts` (scope/part/self_timer_seconds/CHECK `practice_part_matches_scope`/`practice_scaled_only_for_full`, partial unique) | migration dòng 63-100, tên constraint khớp chữ | ✓ |
| §4 schema: `practice_answers.is_correct NOT NULL` | migration dòng 108-116 | ✓ |
| §4: "3 bảng riêng, không phải cột `mode`" + lý do (clamp/grace/stall/trigger) | migration header comment dòng 4-10 lặp lại nguyên văn lý do | ✓ |
| §6: "Luyện tập tái dùng `useSequentialAudio`, offset CLIENT" | `use-listening-playback.ts:25,41` import + gọi `useSequentialAudio`, `offsetAt` tính từ `Date.now() - startedAtRef` (không server) | ✓ |
| §8: gate luyện tập = `practice_enabled` (lúc mở) + `submitted_at` (trong `practice-submit`) + lọc scope (`filterToParts`) | `practice_start_attempt` kiểm `practice_enabled` (migration dòng 248); `grade_practice_attempt` KHÔNG kiểm lại (đúng ý "đúng lúc mở lượt", không phải lúc nộp); `practice-submit/index.ts:144` gọi `filterToParts` | ✓ (không mâu thuẫn với comment "4 điều kiện" trong code — code liệt kê thêm 2 bước xác thực identity/ownership, CLAUDE.md chỉ nói phần THAY THẾ `review_unlocked_at`, phạm vi khác nhau, không phải sai) |
| §9: cảnh báo có điều kiện lúc bật + badge ở danh sách đề | `practice-toggle.tsx` xác nhận ở chiều BẬT, câu cảnh báo rẽ theo `isPublished`; `exams.tsx:73` `{exam.practice_enabled && (...)}` | ✓ |
| §10 dòng 447: route `/practice`, 4 Edge Function, 3 bảng riêng | `supabase/functions/practice-{join,hub,start,submit}/index.ts` tồn tại đúng 4 tên; `config.toml:493-500` đúng 4 entry `verify_jwt = false` | ✓ |
| §10 "Chế độ luyện tập — không đụng đường thi thật": liệt kê đúng 4 function + 3 bảng, "5 edge function thi + `grade_attempt` + cron KHÔNG bị đụng" | Không tìm thấy sửa đổi nào ở `start-attempt`/`sync-answers`/`submit-attempt`/`start-listening`/`report-stall`/`grade_attempt` liên quan luyện tập | ✓ |
| Không còn route `/luyen-tap` nào sót lại trong CLAUDE.md | `grep -n "luyen-tap" CLAUDE.md` → 0 kết quả | ✓ đã đổi hết sang `/practice` |

### HANDOFF.md — 2 mục mới (103, 104)

**Mục 103** (dòng 302-315): claim `practice-mode.sql` từng insert PLAIN vào `score_conversion`
ăn theo tiền đề "bảng luôn RỖNG", sửa bằng `on conflict (section, raw_correct) do update set scaled
= excluded.scaled`.

→ Đối chiếu `supabase/tests/practice-mode.sql` dòng 243-246: đúng y nguyên
`on conflict (section, raw_correct) do update set scaled = excluded.scaled`, kèm comment giải thích
transaction-rollback tự phục hồi giá trị thật. **Khớp 100%, không lỗi thời.**

**Mục 104** (dòng 316-321): claim `verify-grade-attempt.ts` có phép thử clamp biên `deadline − 29s`
trong grace 30s, flaky khi chạy trong `verify:all` đầy đủ nhưng luôn pass khi chạy riêng.

→ Đối chiếu `scripts/verify-grade-attempt.ts` dòng 116, 124: `at(-29)` và message
`'trong grace (deadline−29s) → TÍNH'` — đúng y nguyên con số và mô tả. **Khớp 100%, không lỗi thời.**

## Điểm phụ đã kiểm (không phải yêu cầu chính nhưng liên quan)

- `plan.md` link tới `CLAUDE.md`, `HANDOFF.md`, brainstorm report, 6 phase file — tất cả file đích
  đều tồn tại (`ls plans/260805-2037-che-do-luyen-tap/` ra đủ 6 phase + plan.md).
- Quyết định #7/#3 trong plan.md ("tắt `practice_enabled` giữa lúc đang làm dở vẫn nộp được") khớp
  code: `grade_practice_attempt` không kiểm `practice_enabled`, và comment trong `practice-toggle.tsx`
  nói thẳng điều này.
- Câu hỏi chưa giải quyết #3 trong plan.md ("đề đã luyện thì KHÔNG xoá được, `scripts/delete-exam.ts`
  sẽ từ chối") — khớp code: `delete-exam.ts` dòng 89-116 đã có logic đếm + chặn xoá khi
  `practiceAttempts > 0`.

## Không tìm thấy

Không có câu nào trong CLAUDE.md mô tả sai hành vi thật, không có tên hàm/bảng/route lỗi thời, không
có route `/luyen-tap` sót lại. Không cần chỉnh sửa `CLAUDE.md` hay `HANDOFF.md`. Đây là bước rà soát
cuối trước khi đóng plan — kết luận: tài liệu đã khớp code, có thể đóng plan.

**Status:** DONE
**Concerns/Blockers:** Không.
