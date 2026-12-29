# Review 878b683: sign-in by account (phase 3)

Status: DONE_WITH_CONCERNS. Read from git only; no script, build or browser run. Line numbers are at 878b683. auth-js checked: 2.110.9 source.

No critical (no auth bypass, no open redirect; `redirectTo` is the origin only). 3 important, 5 minor.

## Important

### I1. Any loss of the session during a test unmounts it and drops all answers
`src/features/auth/require-session.tsx:36-44`, `src/features/auth/use-session.ts:35-50`

Signed-out swaps `PracticeShell` for `LoginForm`; a new `userId` remounts it. Answers are React state. `useBlocker`/`beforeunload` do not fire (no navigation). Ways to get there mid-test:
- Sign out in another tab. auth-js posts `SIGNED_OUT` on a BroadcastChannel; the confirm dialog only protects the tab where the button was clicked.
- Sign in as someone else in another tab: tab A remounts as B, and `/do` calls `practice-start` as B.
- Refresh token rejected after the access token expired: sessions revoked (email change, `revoke_account_logins`), 429 (shared Wi-Fi limit, phase risk list), or a non-JSON 4xx from a captive portal. Only network errors and 500-530 are retryable; the rest remove the session.

Re-login as the same user reopens the same attempt, empty, with the full-test clock still running.

Fix: once children are mounted, keep them mounted on signed-out and show `LoginForm` as an overlay; keep the last `userId` as the Fragment key and remount only when a different user signs in (for a different user during `/do`, remounting is right).

### I2. The next person on the same tab sees the previous person's result
`src/routes/practice-exam-result.tsx:22`, `src/routes/dictation-group-result.tsx:29`, `src/features/auth/use-session.ts:76-79`

A submits, is on `/practice/:examId/result`, signs out. No navigation happens, so URL and `history.state` (A's full result and answers) stay. B signs in with password on that tab: the shell remounts on the same route and renders A's score and answers, with B's name in the header and vocab saving into B's list. Browser Back to older result entries does the same. New with this commit: there was no student sign-out before.

Fix: put the owner `userId` into the result `location.state` and reject a mismatch in both routes. Navigating to `/` on sign-out alone does not cover Back.

### I3. "Junk token" checks now test the same thing as "missing token"
`scripts/verify-practice-functions.ts:171,268,312,560,645`, `verify-practice-history-fn.ts:172,176`, `verify-practice-study-fn.ts:32`, `verify-dictation-fn.ts:262,271,318`, `verify-dictation-submit.ts:267`, `verify-dictation-segments-fn.ts:190,203`, `verify-exam-detail-stats-fn.ts:111`

`Bearer khong-phai-uuid` has no `sub`, so `getRequestUserId` returns `undefined`, the server takes the legacy path with no `identityToken`, and answers 403. A function that accepted a forged or expired JWT would still pass all of these. Only `verify-manage-users.ts:153` sends a bad-signature JWT, to `practice-hub` only. A junk legacy `identityToken` in the body (still accepted until phase 4) is no longer tested either.

Fix: one shared fixture, a JWT with a UUID `sub` and a wrong signature, used where the label says junk token; keep one `{ identityToken: 'khong-phai-uuid' }` check.

## Minor

### M1. A temporary server fault signs the student out
`supabase/functions/_shared/practice-identity.ts:19-22`, `request-user.ts:18`; client `expireSession()` in the hub, home, exam-page, segments and dictation-exam hooks
A DB error in `identityOfAccount`, or `getUser` failing for a network/5xx reason, returns the same 403 `invalid_identity`. The client now removes the refresh token and says the account is unusable. Before, it cost retyping a name. With I1 fixed the damage is small; better: return 503 for lookup errors.

### M2. Account without a `students` row is bounced forever
`practice-identity.ts:23`, `src/routes/teacher/login.tsx:7`
An admin created without the second SQL statement of the runbook signs in, lands on `/`, gets 403, is signed out with "session expired". `/teacher/login` now sends every role to `/`, so the form never reaches the management area (before: straight to `/teacher/exams`). Fix: on `invalid_identity`, staff (from `profiles.role`) go to `/teacher` instead of being signed out.

### M3. Sign-out can silently do nothing
`src/features/auth/use-session.ts:76-84`
Access token expired and offline: `_signOut` returns the refresh error before removing the session. No event, button and confirm dialog look dead, `leaving` stays `true` (the next forced sign-out shows no notice). On a shared computer the user may walk away signed in. Fix: read `{ error }`, reset `leaving`, tell the user.

### M4. Implicit flow lets a crafted link sign the tab into another account
`src/lib/supabase-client.ts:17` (default `flowType: 'implicit'`, `detectSessionInUrl: true`)
A link to the site with the sender's `#access_token=...&refresh_token=...` replaces the victim's session (and, via broadcast, unmounts a test in other tabs). Students now share this client. Fix: `createClient(url, key, { auth: { flowType: 'pkce' } })`; re-check the Google return and the `signup_disabled` message.

### M5. Verify fixtures lost the per-run name suffix
`scripts/lib/account-fixtures.ts:15-20`
A crashed run leaves "Nguyen Van A" etc. in the local roster; the next run has two, and the legacy `practice-join` checks in `verify-practice-functions.ts` fail on the duplicate. Fix: restore the suffix and use `accounts.mk` return names where the name is asserted.

## Checked, fine
- Token read per request; a token refresh keeps the same session object, so no refetch or remount.
- Offline submit with expired token: `SessionUnavailableError`, session and answers kept.
- Foreign attempt/history 403 shows a message and does not sign out.
- Teacher query cache: new client per user, and the role gate unmounts observers on user change.
- Teacher attempt page passes `canSaveVocab={false}`; capture provider exists only in the student shell.
- Dictation-leave regex in the account block excludes history and parts routes.

## Unresolved
- I1 includes deliberate revocation (teacher changes email mid-test). Is losing the test acceptable there? With the overlay it is kept only if the same user can sign in again.
