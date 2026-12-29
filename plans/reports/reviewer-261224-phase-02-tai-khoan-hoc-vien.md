# Review a48d009: student accounts (phase 2)

Status: DONE_WITH_CONCERNS. 0 critical, 2 important, 5 minor. Read from git; no tests run, so behaviour below is from code reading. Line numbers are at a48d009.

## Important

### I1. Failed session/identity revocation after an email change is never retried
`supabase/functions/manage-users/account-helpers.ts:63-77` (early return at :66)

`updateUserById` succeeds, then `revoke_account_logins` fails (DB/network error, function killed). Admin gets a 500. On retry `current.user.email === email`, so it returns before the revoke. The UI cannot even retry: the list refetches, `emailChanged` is false (`student-account-dialog.tsx:22-23,30`), and ticking the password box goes to `reset-password`. The old Google identity stays linked, so the owner of the mistyped email keeps signing in as this student.

Fix: make the revoke repeatable on the same-email path, e.g. an RPC that deletes only non-email identities whose `identity_data->>'email'` differs from the account email, plus sessions when it deleted any; call it on every `set-account` for an existing account. Or do the revoke in an `after update of email on auth.users` trigger so it is atomic with the change.

### I2. Pasting the existing roster with emails creates duplicate students
`supabase/functions/manage-users/student-actions.ts:28-54, 87-103`; UI text `student-bulk-import.tsx:37`

The paste box now says adding an email creates the account. After deploy the admin's task is to add emails to existing students. Pasting `Name, email` for them inserts NEW rows with the accounts. Result: the student signs in and sees empty history/vocab (it is on the old row), and typing the name now returns `NAME_AMBIGUOUS`. Nothing on server or client compares with existing rows. Cleanup is manual: delete the new row and its account.

Fix: in `insertStudent`, when the normalised name already exists for this creator, reject that row ("already in roster, use the account button on that row"). At minimum, flag it in the preview and reword the hint to "new students only".

## Minor

### M1. Bulk paste discards the input when rows fail, and can report saved rows as failed
`student-bulk-import.tsx:125-134`, `src/features/teacher/manage-users-api.ts:19-32`

`bulkCreateStudents` never throws, so `onSuccess` always runs and `setText('')` wipes the text, even when every row failed (expired session, 403). Before this commit an error kept the text. Also, if a chunk request dies after the server saved some rows (timeout, lost response), all of them show as failed; re-pasting duplicates them (see I2).
Fix: keep the failed lines in the textarea; word transport failures as "unknown, check the list before retrying".

### M2. An invalid or revoked user JWT falls back to `identityToken`
`supabase/functions/_shared/request-user.ts:17-18`, `practice-identity.ts:34-35`

`getUser` errors (expired, session revoked, Auth outage) give `null`, the same as signed out. A request carrying a revoked session plus a legacy token is served as the token's student, contrary to the comment "never falls back". On a shared device the token can belong to another student. Low impact now (the current student frontend sends no Bearer, and name login is still open); matters once phase 3 sends JWTs.
Fix: distinguish "no user token" from "user token that did not verify", and reject the second. `verify-manage-users.ts:99` sends no `identityToken`, so it cannot catch this; add that case.

### M3. A failed compensation leaves an account that no UI can remove
`account-helpers.ts:51-54`

If `deleteUser` fails in the catch, or the worker dies between `createUser` and linking, an Auth user with no student remains. Every later attempt with that email returns `email_taken`. The `deleteUser` error also replaces the original one.
Fix: log the orphan user id and rethrow the original error; on `email_exists`, adopt or delete an account that has no `students` row and no staff profile; or add a cleanup query to the runbook.

### M4. Admins added after the migration get no `students` row
`supabase/migrations/20261226090000_student_accounts.sql:8-12`, `docs/deployment.md:315`

The backfill runs once. The "grant admin" runbook SQL inserts only `profiles`, so that admin gets `invalid_identity` on every student function when signed in.
Fix: add the `students` insert to the runbook SQL (or a trigger on `profiles`).

### M5. The one-time password is lost if the dialog is dismissed while saving or by an outside click
`src/features/teacher/components/student-account-dialog.tsx:36`

Escape or an overlay click closes it; the password was set but never shown (recoverable by resetting again).
Fix: ignore dismissal while pending and while an unacknowledged password is on screen.

## Test gap
`scripts/verify-manage-users.ts:89-92`: the parallel `set-account` case also passes if the requests run one after another (later ones take the change-email path), so it does not prove the `deleteUser` compensation ran. Assert that at least one request returned 409 `account_exists`, or force a link failure directly.

## Checked, no finding
- All 12 student functions pass `req` to `resolveIdentity`; none reads `studentId` from the body.
- `manage-users`: role gate before body parsing; ownership and staff-row check on every per-student action; role cannot be set from input.
- New definer functions: empty `search_path`, qualified names, execute revoked then granted narrowly; `students` writes revoked from `authenticated`.
- Old frontend after `db push`: reads still work, writes fail (documented in the runbook). Student flow unchanged.

## Unresolved questions
- `config push` with real Google variables was not exercised; `.env.example` ships placeholders that would be pushed as-is if not replaced (runbook warns).
- Staff practice attempts now enter teacher dashboard stats (distinct students, weak questions). Intended?
