# Review: phase 02 S3 media (Edge Functions)

Scope: 13 modified + `_shared/media-storage.ts` (110 LOC), `_shared/media-mime.ts` (14 LOC). No Critical issues found.

## Critical
None. Gates (identityToken / is_disabled / ownsExam / student ownership) are untouched: diffs in practice-start, dictation-start, practice-exam, teacher-attempt-detail, edit-exam only change the `signMediaPaths` signature. edit-exam `upload-media` still runs after `ownsExam` (index.ts:52-60). import-exam `upload` is behind teacher `getUser()`. Secret never returned/logged (errors carry key + HTTP status only).

## High
None.

## Medium
1. `delete-exam/index.ts:87-92` list failure (incl. missing/invalid `MEDIA_S3_*` env thrown by `config()`, bad creds, network) is only logged, then DB rows are deleted -> whole exam's media orphaned in B2 permanently, caller sees success. Pre-existing semantics, but S3 makes list failure more likely (creds/endpoint misconfig) and the old path could not "miss" a whole exam due to config. Scenario: prod env var typo -> every delete-exam "succeeds" and leaks 21MB/exam. Suggest: treat env-missing (config error) as 500 before DB delete; keep log-only only for transient list errors, or at least return a `warning` field. Reconciliation script is the safety net.
2. `media-storage.ts:106-107` truncated-without-token: if `IsTruncated=true` but `NextContinuationToken` absent/unparsed, loop ends silently with a partial list -> partial delete, DB then removed. Throw instead of ending. (Unlikely on B2/S3, cheap fix.)
3. `media-storage.ts` no fetch timeout/AbortSignal on list/delete. Hung B2 connection = function runs to platform wall-clock, and for delete-exam nothing deleted yet in DB (safe), but practice flows are unaffected (presign is local). Suggest `signal: AbortSignal.timeout(15_000)` on list/delete fetches.
4. Upload size/count unbounded: presigned PUT does not sign Content-Length, so a teacher (trusted) can upload any size for 2h; `upload-media-action.ts:15` / import-exam `fileNames` has no max count or name length. Old Supabase bucket may have had `file_size_limit`; B2 has none. Teacher-only so low exploitability; just confirm intended (B2 bucket lifecycle/caps).

## Low
5. `upload-media-action.ts:36`, `import-exam/index.ts:64` return raw `e.message` to client; on missing env this leaks env var names ("Thiếu biến môi trường MEDIA_S3_BUCKET..."). Teacher-authenticated only; consider generic message + console.error. Same class if practice-start's catch echoes the error (not checked per-caller).
6. Key length: S3 key limit 1024 bytes; examId(36)+uuid(36)+name with long Unicode name can exceed -> presign succeeds, PUT fails with 400 at client. Add name length cap (e.g. 200 chars) at both upload handlers.
7. `media-mime.ts` is stricter than old behavior: `.wav .ogg .gif .svg .webm` now 400 for the whole batch. Intended per plan, but check the Excel template/doc never references those (grep found no extension validation in import-exam, so unsupported files surface only at upload time).
8. `import-exam/index.ts` name check lacks `trim()===''` that edit-exam has; empty name already rejected by mime check (null) so harmless.
9. `media-storage.ts:90-91` decodeXml handles only 5 named entities; numeric refs (`&#13;`, `&#x..;`) in keys would be returned undecoded -> DELETE of wrong key (404 treated OK, so orphan silently). Keys come from our own names (no control chars), practically unreachable. Note only.
10. Retries: single attempt on DELETE; transient 5xx/503 from B2 (common, it asks for retry) counts as error -> delete-exam returns 500 "nothing deleted in DB" (safe/idempotent, teacher retries). Acceptable; one retry on 5xx would reduce noise.

## Verified OK (SigV4 / encoding)
- aws4fetch@1.0.20 s3 path: `decodeURIComponent(pathname.replace(/\+/g,' '))` then single re-encode + RFC3986 (aws4fetch.esm.mjs:125-137). Our `encodeURIComponent` per segment: spaces -> %20, Unicode -> UTF-8 %XX, `+` -> %2B (survives the +->space replace), `%` -> %25 round-trips. Reserved chars `!'()*` stay raw in URL but are canonically encoded by signer, matching what S3/B2 compute server-side. Not smoke-tested with `'` or `(`; worth one test file with `(1).mp3` against B2 (users commonly have such names).
- `X-Amz-Expires` pre-set so aws4fetch default 86400 (line 118) not applied; TTLs 3h/2h honored.
- `allHeaders:true` signs content-type for PUT; GET only signs host. Presign is local crypto, Promise.all over ~200 keys is fine.
- Pagination: `searchParams.set` encodes token (+,/,= safe), aws4fetch canonicalizes query. Regex parsing OK since only `<Key>` used (no CommonPrefixes/delimiter); `[^<]*` safe for keys (`<` always escaped).
- DELETE 404 tolerated; body cancelled (no leak); errors collected under concurrent batches (single-threaded push, safe). Batch-of-10 waits for slowest; fine.
- save-group orphan cleanup: deleteObjects wrapped in try/catch including `config()` throw -> never fails save. delete-exam: deleteObjects non-throwing after config succeeded in listKeys; returns 500 before any DB delete if errors. Preserved.
- Media path guard in save-group (`startsWith(examId/)`, no `..`) still bounds what can be presigned/deleted to the exam's folder.

## Project rules
- §2: no service_role changes; no direct bucket-public, signed URLs only; no questions table access added. OK.
- §11: new comments are single-line English (media-storage.ts:32,53). Files <200 lines. OK. Error strings Vietnamese consistent with repo.
- Memory note: absolute presigned URLs require CSP `connect-src/media-src` for B2 origin (plan e20cd56 already covers).

## Unresolved questions
- Should missing/invalid S3 config in delete-exam abort (500) rather than log-only? (Finding 1)
- Is there an intended max upload size / file count for teacher uploads on B2?
- Do any existing exams reference media with extensions outside the MIME allow-list (re-upload would 400)?
