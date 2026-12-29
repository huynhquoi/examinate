# Review 4b3ea71 (phase 6: /admin, user management) and f4e5fb3 (fix)

Status: DONE_WITH_CONCERNS. Read-only, from git and files. No tests, build, browser or database run.

No critical, no important. No path found for a non-admin to reach an admin action, or for any action to create, demote, disable or take over an admin. Migration `20261229090000` (gates, grants, returned columns, `search_path`, dropping `class_label`) is clean. 6 minor.

## Minor

### M1. A generated password can be lost after it is already saved on the server
`src/features/teacher/components/user-actions.tsx:20-29`, `src/features/teacher/use-users.ts:57`, `components/teacher-create-dialog.tsx:56`

The `mutate()` callbacks do not fire if the component unmounts, and they run only after the hook-level `onSettled` has finished refetching the roster. Admin picks "Tạo mật khẩu mới" (or "Vô hiệu hoá"), then changes page, filter or search before it returns: the row unmounts, the password is changed but never shown, and an error is never alerted. Same when "Huỷ" (still enabled while pending) closes the create-teacher dialog.
Fix: `await update.mutateAsync(...)` is not enough on its own if the row is gone; keep the password dialog state in `AdminUsers` (not per row), and disable "Huỷ" while `create.isPending`. Recovery today: reset the password again.

### M2. Users list shows "no accounts" on a page that emptied
`src/features/teacher/use-users.ts:33`, `src/routes/admin/users.tsx:119`

`total` comes from the returned rows, so an offset past the end gives `total = 0`. Filter "Thiếu hồ sơ" (or a role filter) with 51 rows, page 2, delete or change that one row: "Không có tài khoản nào", pagination hidden, 50 accounts still exist.
Fix: `if (users.data && users.data.users.length === 0 && page > 1) setPage(1)` (in an effect).

### M3. Promoting a student keeps credentials the former class teacher knows
`supabase/functions/manage-users/staff-actions.ts:58-65`

A class teacher creates student accounts, chooses the email and sees the generated password once. After admin switches that account to teacher, that password and any linked login still work.
Fix: on student -> teacher, require a new password in the same action, or at least say so in the confirm text (`user-actions.tsx`) and runbook. A new password alone does not drop a Google link or live sessions, and a wrong email must be corrected too.

### M4. Role change is check-then-write
`staff-actions.ts:52-65`, `:98-106`; `student-actions.ts` `loadStudent` -> `moveStudent` / `resetPassword` / `setAccount`

Narrow windows, each needs two people acting within the same second:
- demote counts 0 classes, the teacher creates a class, role becomes student: a student owns a class (same with `reassignClass` racing the demote). Recoverable with "Chuyển giáo viên".
- a class teacher's `move-student` passes `loadStudent`, admin promotes (clears `class_id`), the move writes `class_id` back: a teacher listed inside someone's class. `resetPassword` in the same window sets the password of the new teacher.

Fix if wanted: do the role change in one SQL function that locks the `profiles` row, plus a trigger refusing `class_id` for non-student accounts and `teacher_id` for student accounts. Acceptable to leave with one admin.

### M5. A teacher account without a `students` row is a dead end
`staff-actions.ts:47-49`, `:88`; `account-helpers.ts:53`; migration `:53`

Needs a double failure in `create-teacher` (linking fails, then `deleteUser` fails; the outer catch still removes the students row). Result: role teacher, no students row. It is not flagged orphan, `set-role` answers "delete and recreate", `delete-orphan` refuses teachers. Only disable works, and the email stays taken.
Fix: allow `delete-orphan` when `studentId === null && classCount === 0`, and mark `role = 'teacher' and s.id is null` as orphan.

### M6. Runbook details
`docs/deployment.md:274-280`, `:347`

- "Checkout replaces the `git pull` line": that line is `git pull && npm ci`, so replacing it drops `npm ci`, and keeping it on a detached HEAD fails at `git pull` and skips `npm ci`. Say "replace `git pull` with `git fetch && git checkout <sha>`, keep `npm ci`".
- Batch 1 pushes `20261225` and `20261226` together, so the first section's rollback ("old code runs fine for admin") is wrong: the old students page also needs the grant and policy restore described in the second section's rollback.

## Checked, fine
- `manage-users`: `requireRole` first; admin actions separated with `Object.hasOwn` and `role === 'admin'`; admin targets refused (self included); `role` accepts only teacher/student; no action writes `admin`. `create-teacher` undoes its rows on a taken email.
- Teacher-side actions still refuse staff rows. `bulk-create` namesake check is now per class.
- Migration: both RPCs gate on `is_admin()`, `search_path = ''`, execute only for `authenticated`, no hash or extra column. No live function reads `class_label`.
- `StaffApp`: one `QueryClient` per account across `/teacher` and `/admin`; `RequireAdmin` stops admin queries for teachers; moved links redirect (no admin page uses query params).
- Lost session: auto-submit re-arms after re-login, the guard blocks double submit, submit button shows at 0 in the listening phase, another user signing in is sent to `/`, a second `expireSession` no longer drops the attempt.
- Runbook batches: `7030fc9` carries exactly `20261225` + `20261226` as new migrations; `878b683` adds none; batch 3 order (functions, then `db push`) matches what each side reads. Git is not connected to Vercel per the runbook, so merging does not deploy by itself.

## Not verified
- Whether `7030fc9` and `878b683` pass Vercel's deploy-author rule when deployed from a detached checkout: the check was refused by a permission plugin. Check by hand before batch 1.
- Which migrations prod already has.
