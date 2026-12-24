# Tester report: Cập nhật từ Excel (branch feat/xlsx-content-update, uncommitted)

Scope: temper stage, local stack only. No implementation file edited, no commit, no remote/prod touched, no `db reset`.
Test data: local exam `ab9b608f-f86d-4aa7-ae8c-bba439b0641d` ("[QA temper]" title, a real 200-question package, imported from the original package) left in place. Test learner `HS QA temper 01` (local only) left in place. Scratch artifacts in `/private/tmp/claude-357639058/s/770705770547/scratchpad/temper-xlsx/`.

## 1. Test results overview

| Suite | Result |
|---|---|
| `npm run verify:all` (functions served) | exit 0. 1977 PASS, 0 FAIL, 0 npm errors. Wall time 1:39.8 |
| `verify:edit-exam-xlsx` x2 (rerun) | exit 0, 0 / 2 failures (no flake) |
| `verify:xlsx-update-logic` x2 (rerun) | exit 0, 0 / 2 failures (no flake) |
| Real-data API QA (steps 2a–2f) | all PASS, with one expectation deviation (2c, see below) |
| Targeted checklist variants (API preview) | 9 / 9 PASS |
| Browser UI (Puppeteer, local Vite) | 17 / 17 PASS |

Flaky tests: none observed across reruns.

## 2. Step-by-step numbers

Setup: original package imported with `scripts/import-exam.ts` (200 questions, 103 groups, 69 media). Learner: one submitted full practice attempt (raw 42/200, total 140) plus one submitted dictation attempt, both via the real student functions.

**2a. Original file, preview:** 200. 0 changes, guard 0. PASS.

**2b. Enriched file, preview:** 200. explanation changed 103, cleared 0. Question text, options, answer, passage, transcript all 0. Guard 0 of 898 cells. No answer or transcript warnings. PASS.

**2c. Other package (Test 1 file) into Test 2 exam:** NOT the expected guard path. Refused at the structure stage (HTTP 200 preview, `ok:false`, 8 issues). Part 7 layout differs: 3 groups lacking passage, 5 questions in different order slots. Apply returns 400 `structure_mismatch`, not 422. The plan's "~99% guard" is not reachable with this file.
- Checked the other 29 original packages (2022/2023/2026) against the Test 2 exam. All refused at structure, except the file itself. So no real foreign package reaches the guard.
- Synthetic substitute: a scratch copy of the original with Q32+ question text and options overwritten. Preview: guard 92.5% (845/914), `blocked:true`. Apply: 422 `wrong_file`. PASS as a guard test (synthetic, labelled as such).

**2d. Apply enriched with preview diffHash:** 200, `questionsUpdated:103`, 0.31 s. Re-preview: 0 changes, guard 0. PASS.
- Learner rows (practice_attempts, practice_answers, dictation_attempts) checksums unchanged before/after. PASS.
- `practice-exam?action=answers` for Q147 contains "Từ vựng (AI soạn):". Newlines preserved (94 `\n`). PASS.
- Old attempt via `practice-history` detail: score still 42/200, total 140. PASS.
- DB vs enriched file, 200/200 match on explanation, question text, option A, correct answer. PASS.

**2e. Stale or wrong diffHash:** three cases (stale hash from before apply, bogus hash, missing hash field) all return 409 `stale_preview`. No rows changed. PASS.

**2f. Latency:**
- Preview: 0.69 s cold (first call), 0.21–0.25 s warm.
- Apply of the enriched file (~529 K explanation chars in DB, 212 KB xlsx): 0.25–0.31 s.
- Learner `practice-exam?action=answers` payload for the 200-question exam: 800 KB. Within the ~1 MB note in phase-04.

Revert check (extra): applied the original file back via API (103 changes). Canonical sorted questions checksum equals the pre-apply baseline exactly (`1fb97cc630fb9754`). The exam was then re-enriched through the UI (see UI 2c).

## 3. Targeted checklist variants (API preview, no writes)

| Variant | Result |
|---|---|
| Answer differs from answer_check (Q1) | workbook stage, row 2 of Questions, message "ĐÁP ÁN LỆCH…". PASS |
| Part 7 question moved to adjacent group | structure stage, "câu 153: file xếp vào Part 7 order 4, đề xếp vào Part 7 order 3". PASS |
| Part 5 order swapped | structure stage, 2 issues with row messages. PASS |
| Answer change on Q40 | `answerChanges` 1, `submittedAttempts` 1. PASS |
| Transcript change, group without template | 1 change, effect `auto`. PASS |
| Transcript change, group with teacher template (set temporarily, restored) | effect `template-drift`. PASS |
| Explanation emptied (Q5) | explanation changed 1, cleared 1. PASS |
| Passage typo (Q147 group) | contentChanges: label, field `passage_1`, before/after excerpt around the change. PASS |
| Non-xlsx content named .xlsx and .pdf | 400 `bad_file`. PASS |
| 5.7 MB file named .xlsx | 413 `too_large`, message "File 5.7 MB, vượt mức 5 MB…". PASS |
| Exam with `is_disabled=true`: apply real change (Q5), restore | 200, `questionsUpdated:1` both ways. Flag restored to false. PASS |

## 4. UI checks (Puppeteer, `npm run dev`, teacher login)

| # | Check | Result |
|---|---|---|
| UI1 | Panel collapsed by default (no file input until opened) | PASS |
| UI2a | Enriched preview: "Giải thích 103 / 0", no ack needed | PASS |
| UI2b | Enriched preview: no blocked box | PASS |
| UI2c/d | Click "Ghi đè 103 câu, 0 nhóm" → "Đã cập nhật 103 câu" | PASS |
| UI3 | Synthetic wrong-exam file: red box "92.5% … gần như chắc chắn là file của ĐỀ KHÁC", no write button | PASS |
| UI4 | Other package (structure mismatch): issue list "chưa cập nhật được", no write button | PASS |
| UI5 | Oversize file: "File 5.7 MB, vượt mức 5 MB…" | PASS |
| UI6 | Non-xlsx text: "Không mở được file…" | PASS (cosmetic issue, see Concerns) |
| UI-lock | Group draft (one char typed): amber "Lưu hoặc huỷ 1 nhóm đang sửa…", no file input, group card "chưa lưu". Revert: lock lifts, input back | PASS |
| UI-learner | Learner answers tab: "Từ vựng (AI soạn):" visible, `white-space: pre-line` | PASS |
| UI-learner | Old attempt `/history/:id` still shows 140 and 42/200 | PASS |
| UI-teacher | Re-load enriched file after apply: "không có gì thay đổi", no write button | PASS |
| UI6 | Answer change: ack checkbox shown, write disabled until ticked, enabled after tick. Warning text "Đề có 1 lượt luyện tập đã nộp: giữ nguyên điểm… KHÔNG chấm lại" | PASS |
| UI8 | Emptied explanation: "Xoá trắng" column = 1 | PASS |
| UI10 | Passage typo: label + field + before/after excerpt | PASS |

Preview-only for UI6/8/10: no apply was clicked, so no write from those runs. Screenshots in `…/scratchpad/temper-xlsx/ui/`.

## 5. Checklist 1–12 coverage (phase-04)

| # | Item | Covered by | Status |
|---|---|---|---|
| 1 | Re-load original file → no change, no write button | API 2a (pre-apply, 0 changes); UI-teacher (same code path after apply) | Covered (API + UI, UI on enriched file not original) |
| 2 | Explanation-only change on exam with learner rows: preview, tab shows new text, history unchanged | API 2b, 2d; UI2a–d, UI-learner | Covered except teacher's student page (`/teacher/students/:id`) not opened. Manual |
| 3 | Other package → red box, ~99%, no write | UI3 with synthetic same-structure file (92.5%). Real other package refused at structure | Partial. Deviation, see Concerns |
| 4 | Structure mismatch: row-level message (Part 7 group move, Part 5 order) | API variants; UI4 | Covered |
| 5 | answer ≠ answer_check → row error | API variant | Covered |
| 6 | Answer change → warning, ack required, old attempts keep Đúng/Sai, review shows new key | Preview + ack gate (API + UI6). Post-write not run | Partial. Post-write results on `/history` manual |
| 7 | Transcript change: auto vs template; amber drift warning after write | API (auto, template-drift). Post-write amber warning not run | Partial. Manual |
| 8 | Emptied explanation → "Xoá trắng" + warning | API + UI8 | Covered |
| 9 | Dirty group locks panel; save unlocks; applied content shows immediately | UI-lock (lock + revert unlock). "Lưu nhóm này" unlock path and post-apply content on group card not run | Partial. Manual for save path |
| 10 | Passage typo → excerpt around change | API + UI10 | Covered |
| 11 | Disabled exam still updatable | API (is_disabled=true apply 200) | Covered (API). UI not run |
| 12 | >5 MB and non-xlsx messages | API 413/400, UI5/UI6 | Covered |

Also covered beyond the list: stale/wrong/missing diffHash 409; wrong-exam 422 apply; learner checksums across every write; `verify:all` green.

Not run: prod smoke (`verify:all:remote`, pg_dump, real 30-package run). Out of scope for local temper.

## 6. Performance and resources
- Preview 0.21–0.25 s warm, 0.69 s cold. Apply 0.25–0.31 s for the 212 KB file. Learner payload 800 KB.
- `verify:all` 1:39 wall.
- No leaks observed. Functions served and Vite stopped after the run.

## 7. Build status
- `verify:student-bundle` (`tsc -b && vite build`) passed within `verify:all`. Build warnings not inspected.
- `npm run dev` started cleanly.

## 8. Critical issues
None blocking. No failing test. No data-integrity defect found: learner rows byte-identical across every write, rejected applies leave no trace.

## 9. Concerns and deviations
1. **Checklist 3 expectation does not match reality.** Plan expects a real other-package file to hit the guard (~99%). In practice every other package in the set fails the structure check first, so the guard only matters for same-structure files. The red box is correct but mostly unreachable with real data. Recommend: rewrite checklist 3 to "structure refusal, row messages" and keep the guard for same-layout cases. The guard's "always >= 99%" comment (`supabase/functions/edit-exam/xlsx-update-guard.ts:5`) was calibrated on pairs the structure check now catches earlier, so the calibration note is worth re-checking.
2. **Raw English library error leaks into a Vietnamese message.** Non-xlsx upload shows "Chi tiết: Can't find end of central directory…". Source: `supabase/functions/_shared/parse-exam-xlsx.ts:46` (appends `msg(err)` raw). Repro: upload a text file renamed `.xlsx`. Suggest a Vietnamese fallback, keep the raw text in server logs only.
3. **Docs drift, pre-existing (not this change):** CLAUDE.md §4 describes `practice_attempts.part`. Schema is `parts` array since migration `20260806200000`. Don't copy the old column name into phase-04 docs.
4. **Tester-side only (no product bug):** zsh reserves `GID` (read-only). Earlier ad-hoc query returned an error body that I initially hashed as a real checksum; I re-baselined with a canonical sorted query. Final checksum evidence uses the canonical version.

## 10. Recommendations
1. Update phase-04 checklist 3 and 1 wording as in Concern 1. Add a real-data case for "same-structure foreign file" (needs a synthetic fixture, as done here).
2. Fix Concern 2 message (small change, `_shared/parse-exam-xlsx.ts`).
3. Add an automated API test for the post-write answer-change path (answer change → practice_answers.is_correct unchanged → `/history` shows new `correct_answer`). Currently only preview-verified.
4. Add a verify script for the transcript template-drift effect post-write.

## 11. Next steps (priority)
1. Manual: post-write checks for items 6, 7 (amber warning) and 9 (save path unlock) on a throwaway local exam.
2. Manual: open `/teacher/students/:id` after the enriched apply (checklist 2).
3. Decide on Concern 1 wording change in phase-04 before the prod runbook.
4. Fix Concern 2.
5. Prod smoke per runbook (not run here).

## Unresolved questions
- Should a real other-package file ever reach the guard, or is structure refusal the intended primary defense? Affects the guard's calibration story.
- Is the 800 KB learner answers payload acceptable on hosted Supabase for all exams, or does a larger package need pagination? Measured on one 200-question exam only.
- Local exam and test learner left in place per instructions. Delete before any remote run? (Not requested.)

Status: DONE_WITH_CONCERNS
Summary: verify:all green (1977 PASS, 0 FAIL). Real-data API QA 2a–2f all pass. Checklist 1–12: 8 fully covered, 4 partial with manual remainder. One expectation deviation (real other package fails at structure, not guard). One cosmetic message leak. No data-integrity defect.
Concerns: see section 9.
