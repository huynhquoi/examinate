# Tester report: Đợt C (từ vựng, lịch hoạt động, ghi chú)

Branch `feat/tu-vung-lich-ghi-chu-hoc-vien`, uncommitted. Verify only, no repo files edited. Local stack only; no `:remote`, deploy, `db:reset` or `db push`.

## Test results overview

| Run | Result |
|---|---|
| `verify:all` via parallel runner (85 steps + eslint `src scripts`) | 85 steps, 1 first-run fail, then pass on rerun |
| `verify:edit-exam` (failed step) | Alone: 6 of 6 runs exit 0. Failed once in the full run |
| `verify:calendar-weeks` (not in `verify:all`) | exit 0 |
| `tsc -b` | exit 0 |
| `c.mts` headless browser (`/admin`, `/students`, 375/768/1440, light/dark) | 69/69 ok |
| `d.mts` admin activity chart, 7d and 30d (throwaway) | 6/6 ok, 1 "no errors" check fails only on favicon 404 |

Fixtures created by the throwaway scripts were deleted in `finally`.

## Failed tests

**`npm run verify:edit-exam`, first full run only.** Assertion `action lạ → 400` got HTTP 504 (gateway timeout) instead of 400. The step took 153s in that run (other steps ran in ~3s). Rerun alone: 2.9s, pass. Five further runs: pass, no 504. Runner `rest` lane is sequential, so this was not parallel contention. Likely a one-off stall in `supabase functions serve` after the DB-heavy lanes. Root cause not confirmed. Flaky, not a logic failure; one 504 in six runs.

## Coverage vs acceptance (phase-03)

Covered:
- Role gates for `student_vocab_overview`, `student_activity_calendar`, `student_notes_list`: admin, class teacher, other teacher, disabled teacher, student, anon, missing student. SQL + `c.mts`.
- Notes: two-reader visibility, own-only edit/delete, `author_id` and `student_id` spoof blocked, `created_at` edit blocked, 2000 ok / 2001 blocked / whitespace-only blocked, class move changes reader, deleted author shows "Tài khoản đã xoá", student sees nothing (JWT check), student and anon blocked.
- Vocab: counts equal `vocab_stats`, 7-day due buckets with VN midnight boundary, no word/meaning in payload, rating counts exclude legacy NULL rows, rating 5 rejected by CHECK.
- Calendar: 84 days ending today, boundary at 00:00 VN, multi-check session counted once, streak equals `student_home_progress`, no results in payload.
- Rating write on both call paths (`review`, `book-learn`) asserted in `verify-vocab-review-fn` and `verify-vocab-book-study-fn`; legacy NULL asserted in SQL.
- UI: keyboard grid (Home/End/arrows/Tab leaves), empty states, save-failure keeps text, delete confirm, per-RPC failure messages, no overflow at 375/768/1440 dark and light, teacher `/students` and admin `/admin/students`.

## Gaps (real)

1. `verify:calendar-weeks` is not in `verify:all`. Its 44-line script never runs in the standard gate. Add it.
2. "Chưa đủ dữ liệu" below 20 rated reviews (`MIN_REVIEWS` in `vocab-tab.tsx`) has no boundary test. Only the 0 case is hit (`c.mts`). Add 19 → hidden and 20 → shown.
3. Note length rule in spec: "sau btrim từ 1 đến 2000". DB CHECK is `char_length(content) <= 2000` on raw content, and the SQL test has no padded case. A 2000-char note with trailing newline is rejected by the DB. The UI trims first (`student-notes.tsx:17`), so UI is unaffected. Either change the CHECK to the trimmed length or document the raw rule and add a test for it.
4. Calendar and due-days rendering in the browser is tested for overflow and keyboard, not for pixel colour levels (the 4 shades). `verify:calendar-weeks` covers colour mapping as pure logic only.
5. Notes and vocab `rpc` 500 paths were tested with injected `boom` responses (`c.mts`), not real DB failure. Acceptable.

## Visual regression: `/admin` activity chart

Refactor moved `ACTIVITY_CONFIG` into `overview-activity-chart.tsx`. Removed export has no remaining importers (grep clean). `tsc -b` passes.

- 7d: 7 x-ticks, bars with 4 series colours, tooltip lists Thi thử / Luyện tập / Nghe điền từ / Flashcard.
- 30d: 15 x-ticks, stacked bars with the four series colours, tooltip works. Screenshot checked.
- Black `rgb(0,0,0)` entries in the probe are the recharts `g.recharts-bar-rectangle` wrappers (default fill). Not bars.
- The 403 first seen on `/functions/v1/practice-hub` came from my fixture admin lacking a self `students` row (CLAUDE.md §4). Not a product bug. Added the row and it went away.

No regression seen.

## Concerns

- `edit-exam` 504 flake (above). Watch it before trusting `verify:all` as a hard gate.
- Gap 1 and 3 are cheap to close and are the only ones that change what the gate catches.

## Status

**Status:** DONE_WITH_CONCERNS

**Summary:** verify:all 85/85 after one flaky 504 that passed on rerun (6/6 since). tsc, calendar-weeks, c.mts 69/69, admin chart visual check all pass. No functional failure found in đợt C.

**Concerns:** `verify:calendar-weeks` not wired into `verify:all`; no boundary test for the 20-review threshold; DB note length CHECK uses raw length where the spec says trimmed length.

## Unresolved questions

- Should the note CHECK use the trimmed length (spec) or raw length (current DB)?
- Is the 504 on `verify:edit-exam` a known `supabase functions serve` issue that needs a timeout or retry in the script?
