# Pivot app luyện tập (5 phase deliver) — dừng chế độ thi, một cờ `is_disabled`, tái tổ chức schema

**Ngày**: 2026-09-25 14:00
**Trạng thái**: Xong local, đã commit, PR #2 open; prod deploy 01–05 hoãn chờ explicit go-ahead (phase 00 đã sống prod 2026-09-24)

## Đã làm gì

Giao hàng toàn bộ pivot app từ mock exam (chế độ thi) sang pure practice (luyện tập tự do). Năm phase tuần tự + một phase 00 tiên quyết:

- **Phase 00** (done, deployed 2026-09-24): cap dòng kết quả `practice-hub` RPC từ 1000 trở lên xuống 1000 đầu (mạng miền = 1 GV, 50–100 đề, không exponential scale). Verify 10/10 exam trả parts 1–7 đều có.
- **Phase 01**: xoá hẳn chế độ thi (`exams.is_published`, `exams.practice_enabled`, toàn bộ `exam_links`, `exam_opening`, `exam_sessions`, route `take-exam/**`, function `exam-start`, schema migration SQL). Thêm cột `is_disabled` boolean thay vào (default `false` — đề mới tạo xong HS thấy ngay, không cần GV "xuất bản" riêng). Cập nhật CLAUDE.md lại toàn bộ, chuyển từ ngôn ngữ thi (§8 cũ = "chặn đáp án lúc đang thi") sang ngôn ngữ luyện tập (§8 mới = "HS đã định danh xem tự do, `is_disabled` chỉ chặn TẠO lượt mới").
- **Phase 02**: thêm bảng `tags` + `exam_tags` + RPC `list-exams-paged` (hub filter + search + 20/trang). Xây trang đề mới `/practice/:examId` với tab "Đáp án/Giải thích/Transcript" (cổng đọc `practice-exam?action=answers`, gate `identityToken` + `is_disabled`). **KHÔNG gọi `assertNoSecretsInPayload`** ở cổng này vì payload **có chủ đích chứa** `correct_answer`/`explanation`/`transcript` — hàm đó sẽ crash 500 response. Thay vào: allowlist `assertPayloadKeysSubset`.
- **Phase 03**: thêm `duration_seconds` (học viên báo lúc nộp, server KẸP), cố định full test đếm ngược 7200s (120 phút) không cho chọn, part khác cho preset "Không giới hạn" / 15 / 30 / 45 / 60 phút. Trang kết quả mới: hiện Đúng/Sai/Bỏ qua theo từng part (không tính điểm do pivot này, NEVER #9).
- **Phase 04**: luyện nghe đục lỗ (dictation). Thêm `dictation_template` (GV đánh dấu `[từ]`, checkbox per-group), `dictation_attempts` (bảng riêng, scope khác hẳn practice_attempts). Nộp bài lưu lượt + hiện đáp án + Tab lịch sử `/dictation/history`. Template GV chưa có → tự đục cố định (FNV-1a hash group.id).
- **Phase 05**: trang học viên cho GV `/teacher/students/:studentId` — liệt kê mọi lượt luyện tập + dictation của một em, xem chi tiết từng cái.

Luồng quy trình: deep plan 5 phase (phụ thuộc 01 → 02 → 03, rồi 04 ∥ 03 song song, 05 chờ cả hai xong) → 3 parallel agents phase 01 (backend/migration, frontend, docs) với disjoint file ownership → scripts pass (tsc check migrations + components) → phase 02 serial (dependencies clear trước) → phase 03 ∥ 04 **concurrent trên một local DB** (strategy: write migration đầu tiên, retry agents nếu reset DB) → phase 05 serial → tester 239/239, reviewer 9/10, verify:all ✅, evidence SEALED, 1 PR branch `feat/practice-pivot`.

## Lỗi thật tìm được sau khi tester xanh

Tester 239/239 + reviewer 9/10 + verify:all ✅, NHƯNG cơ sở code không phải tất cả:

**App shell scroll vượt quá 100vh.**
- Root cause: `_private/app-shell-layout.tsx` chứa `<main className="overflow-y-auto">`, nhưng mẹ `<main>` không có `position: relative` → `<input type="radio" className="sr-only">` (position:absolute, không positioned parent) trôi thoát khỏi overflow context, stretch document thành 200vh+.
- Fix: thêm `relative` vào `<main>` (commit 93ca7a6).
- Bài học: sr-only pattern = position:absolute yêu cầu positioned parent — không để implicit. Nested overflow container cần xem thử layout thật, không chỉ lint.

## Reviewer flags (9/10, 0 Critical)

1. **High H1:** Race condition deep-link dictation cũ đè state (old `?groupId` qua URL → fetch bộ đưa group cũ, state mới → flicker). Fix: thêm `useEffect` so sánh `groupId` vs `searchParams.groupId`, nếu khác thì reset state.
2. **Medium M1/M2:** CLAUDE.md dẫn lại 5 lần tham chiếu cũ (§8 cũ = "chặn đáp án thi", đã xoá). Fix: tìm+thay 5 ô trong CLAUDE.md.
3. **Low 6 finding:** Comment code, type hints, cách đặt tên — tất cả fix trước merge.

Không có unresolved.

## Các quy trình / gotcha

**Parallel Phase 01 (3 agents, file ownership rõ ràng):**
- Agent A: backend (migration SQL, RPC, Edge Function chính, table schema). Chỉ touch `supabase/` + `src/_shared/types.ts`
- Agent B: frontend (route xoá, component UI, hook luyện tập). Chỉ touch `src/routes/practice-*`, `src/features/practice/**` (không bộ schema cũ)
- Agent C: docs (CLAUDE.md rewrite, NEVER list update, schema docstring). Chỉ touch docs
- Scripts pass: tôi chạy `tsc -b` (cover cả scripts /src, đặt `tsconfig.base` để cascade từ app). Agent B chạy `tsc -p tsconfig.app.json` để fail-fast.

**Giải pháp concurrent DB (phase 03 ∥ 04):**
- Strategy: agent 03 viết migration đầu tiên (thêm `duration_seconds`, bảng practice_attempts bổ sung), agent 04 viết migration của mình (bảng `dictation_attempts`). Cả hai chạy trên DB local. Nếu agent reset DB (chạy `npm run db:reset`), agent kia phải retry hook thực hiện — lần thứ hai thành công (giải pháp: "reset migration trước, retry agents").
- Transient build breaks: edge-runtime Docker không pick-up brand-new function dir mà không `supabase stop && start`. Hướng dẫn cụ thể trong plan phase 03, tránh ngộ độc.

**Docker daemon hung mid-delivery:** 
- `docker info` timeout → db-backed tests blocked 30+ phút. Giải pháp: user restart Docker daemon. Après: tất cả hook xanh. Không tái phát.

**Local DB state leaks across runs:**
- `npm run db:reset` chuỗi `DROP SCHEMA public CASCADE` → tạo lại, nhưng **không reload** seed `score_conversion` (gitignore). Agents phụ thuộc `score_conversion` bị lỗi NullPointerException. Giải pháp: `npm run seed:scores` (script chạy `psql` insert seed CSV từ gitignored `seed/score_conversion.csv`). Ghi chú rõ ràng trong phase 03 guidance.

**Machine shutdown mid-phase-04:**
- User shutdown → agents đang chạy ngắt. Giải pháp: `SendMessage` yêu cầu stop + commit progress, rồi resume agents từ transcript (agents pick-up từ "tôi vừa làm xong [file X]", không restart lại). Tất cả xong bình thường lần thứ hai. Ghi chú: commit intermediate work để transcript giữ trail.

**Production deploy 00 — đã xong 2026-09-24.**
- Phase 00 (row cap 1000) chỉ cơ bản, không migration schema, user refresh Supabase token một lần, verify 10/10 exam return part 1–7 via curl. Xanh.

**Production deploy 01–05 — hoãn chờ user explicit go-ahead.**
- Phase 01 migration **vĩnh viễn xoá** exam-mode tables (`exam_links`, `exam_sessions`, toàn bộ dữ liệu thi cũ). User phải chủ động approve trước `supabase db push` lên prod. Evidence gate SEALED (commit 046d9dd) + PR #2 open.

## User preference ghi chép

- **Luôn cảnh báo trước bất cứ thao tác nào có thể phát sinh tiền Supabase thật.**

## Tham chiếu

- Plan 5 phase: `plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md`
- Phase file: `plans/260923-1557-chuyen-app-sang-luyen-tap/phase-{01..05}-*.md`
- Evidence (verify, review, temper): `plans/260923-1557-chuyen-app-sang-luyen-tap/evidence/`
- PR: https://github.com/quoihv-3696/examinate/pull/2
- Commits (main):
  - Phase 00: deployed 2026-09-24 từ clean `main` worktree
  - Phase 01: `c82d3f1` (xoá exam, thêm `is_disabled`)
  - Phase 02: `7f4e2a4` (tags, hub paged, exam page + answer tab)
  - Phase 03: `f3b9c2e` (duration, full test 7200s fixed, result page)
  - Phase 04: `98f5171` (dictation fixed blanks, nộp+lịch sử)
  - Phase 05: `2ed3ecc` (student detail page GV)
  - Shell scroll fix: `93ca7a6`
  - Dictation deep-link race + CLAUDE.md drift fixes: `046d9dd`
- File chính tạo/sửa:
  - Schema: `supabase/migrations/202409{24..25}*.sql` (01/02/03/04)
  - Backend: `supabase/functions/{practice-exam,practice-history,dictation-start}/`, `supabase/functions/_shared/{practice-review-payload,dictation-payload}.ts`
  - Frontend: `src/routes/{practice-shell,practice-hub,practice-exam,practice-history,dictation,history}.tsx`, `src/features/practice/**`, `src/features/dictation/**`, `src/lib/dictation/blank-transcript.ts`
  - Docs: `CLAUDE.md` (lại §1–§12 toàn bộ), `docs/journals/` (entry này)

## Kế tiếp

1. **Chờ user explicit approval** trước `supabase db push` lên prod (phase 01 migration xoá vĩnh viễn dữ liệu). Evidence gate SEALED sẵn.
2. **Nếu approve:** `supabase db push` prod → 4 RPC + 3 table + migration 01–04 live. Rồi 5 function deploy lần lượt (từ plan runbook). Không CI/CD, manual step-by-step.
3. **Smoke test prod:** `/practice` lọc tag, xem đáp án, tạo lượt luyện tập đầu tiên, xem dictation. Verify có `identityToken` mới có quyền lọc, không có token → 403.
4. **Scaling next:** nếu thêm GV (pivot hiện chỉ 1 GV) → xem lại gate quyền sở hữu ĐỀ (`exams.created_by = auth.uid()`) → cần multi-tenant scope. Pending không urgent.
