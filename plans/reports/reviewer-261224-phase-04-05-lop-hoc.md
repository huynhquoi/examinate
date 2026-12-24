# Review 24e312c, 9c2cb9d, 09bad22: name identity removed, sign-in fixes, classes

Status: DONE_WITH_CONCERNS. Read from git; line numbers at 09bad22. No test, build or browser run. Local DB read only (function grants, policies, table grants).

No critical. No path found for teacher A to read or change teacher B's class or an unassigned student (RLS, grants, RPCs, every manage-users action, move, account email/password, staff accounts), and none for a disabled or demoted account to keep access. 1 important, 7 minor.

## Important

### I1. The runbook cannot be followed per phase from HEAD
`docs/deployment.md:284` (also :327, :373, :390)

Each section says `git pull` then `supabase db push`, which applies every pending migration, not the one in the heading. Applies if prod does not have phases 1-3 yet (to confirm).

Scenario: run section "Role và khoá quyền" from HEAD. `db push` also applies `20261227090000`, dropping `practice_identify` and the token tables while old student functions and frontend are live. Every student is locked out, the "every active student has an account" precondition of phase 4 was never checked, and `vercel rollback` does not bring the tables back. The section says the gap is safe. Phase 4 ("function before db push") and phase 5 ("db push before function") also contradict each other when deployed together.

Fix: either tell each section to check out that phase's last commit before deploying, or write one combined runbook for the pending set (name removal last, after accounts exist).

## Minor

### M1. Time running out while signed out is never submitted again
`src/features/practice/use-two-phase-session.ts:70-74`, `components/practice-session.tsx:85-90`, `components/practice-two-phase-session.tsx:148`

The auto-submit is one-shot. Under the overlay it fails with `IdentityExpiredError`; after re-login the clock shows 00:00, the message says "check the connection", nothing resubmits, and answers stay editable. In the listening phase (full test resumed with little time left) there is no submit button, so the attempt cannot be sent. Listening audio also keeps playing behind the overlay and cannot be replayed.
Fix: retry once when the session returns (reset the fired ref when the submit fails); show the submit button whenever `remaining === 0`; pause audio while covered.

### M2. `expireSession()` while already signed out discards the kept answers
`src/features/auth/use-session.ts:95-99`

`signOut` with no session still emits `SIGNED_OUT` (auth-js `_removeSession`). `apply` then sees `ending === 'rejected'` and sets `lostUserId: null`: the overlay is replaced by the plain login form and the attempt unmounts. Any late `IdentityExpiredError` from a hook (e.g. `use-dictation-exam.ts:54`) does this. I found no trigger after answers were typed, so this is latent.
Fix: `if (session.status !== 'signed-in') return` at the top.

### M3. An open Radix layer makes the overlay unusable
`src/features/auth/require-session.tsx:52-58`

`inert` covers only the wrapper; dialogs and sheets portal to `body`. Browser Back under the overlay opens the leave confirm (z-50, hidden beneath z-100) and sets `pointer-events: none` on `body`, so the login form cannot be clicked. Esc recovers on desktop; on a phone only a reload, which loses the answers. Same if the mobile sidebar is open when the session drops.
Fix: render the login overlay as a modal Radix Dialog (top layer), or block navigation silently while covered.

### M4. Signing in as someone else on the covered screen starts an attempt for them
`src/features/auth/require-session.tsx:59`

A signs out from another tab while `/practice/:id/do` is open; B signs in on this tab (or any other). The key changes, the route remounts and calls `practice-start` as B; a full-test clock starts unasked.
Fix: when the new `userId` differs from `lostUserId`, navigate to `/`.

### M5. A namesake in another class is refused, with advice that can mix two children up
`supabase/functions/manage-users/student-actions.ts:105-116`

`known` holds every student the caller can see: all classes for admin (plus staff rows), all own classes for a teacher. The class page only uses bulk add, so a second real "Nguyen Van A" cannot be added there, and the message says to grant the account on the existing row, which is another child's history. Admin is also capped at 1000 rows.
Fix: `.eq('class_id', classId)`; reword to say "if it is a different person, add a suffix" if a wider check is kept.

### M6. A student promoted to teacher or admin stays in the class as a ghost
`supabase/migrations/20261228090000_classes.sql:123`

`class_progress` does not filter `is_staff_student`, unlike `admin_list_students`. The row (email, scores) stays visible to the class teacher; edit, move and delete answer 403; the class can never be deleted. Today only reachable by SQL; phase 6 may add role changes.
Fix: clear `class_id` when a role leaves `student`, or filter in `class_progress` and ignore staff rows on class delete.

### M7. Docs and tests
- `CLAUDE.md:9` still says the app serves one teacher.
- Phase 5 step 8 lists a backfill test; `supabase/tests/classes.sql` has none, and the backfill runs once on prod data. Fix: a case with two creators, mixed case/whitespace labels, an empty label and a staff row, or a manual count check in the runbook before and after `db push`.

## Checked, fine
- All 12 student functions use `resolveIdentity(admin, req)` and return its response (503 is kept); no `identityToken`, `practice-join` or `practice_identify` left in `src`, `supabase/functions`, `scripts`.
- `classes.teacher_id` cannot be set or changed by a client; `students` is SELECT-only for `authenticated`.
- The 4 history RPCs, `class_progress`, 4 dashboard RPCs and `admin_list_students` gate on role; `anon` can execute none.
- `teacher-attempt-detail` checks `can_view_student` as the caller before building the payload.
- `manage-users` checks both `classId` (caller RLS) and `studentId`; staff rows refused.
- Result screens are bound to the submitting user; teacher query cache is per user.
- Old frontend on new DB: admin list still works; add/move gap is documented.

## Unresolved
- Which of phases 1-3 are already on prod (decides whether I1 bites).
