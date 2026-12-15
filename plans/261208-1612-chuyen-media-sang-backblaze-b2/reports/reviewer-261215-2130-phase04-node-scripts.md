# Review phase 04 - Node scripts -> S3 (aws4fetch)

Verdict: no critical/high. 0 blocking. Medium x2, low x6.

## Medium
1. scripts/delete-exam.ts:97-98 - `storage.listKeys` may throw (network/403/B2 outage) -> uncaught rejection, raw stack, no hint DB untouched. DB is NOT deleted (good, throw precedes), but message is poor. Also `openMediaStorage` (line 97) runs AFTER the interactive confirm; missing MEDIA_S3_* on --remote makes user confirm then fail. Fix: open storage at top beside env, wrap listKeys in try/catch -> "Không liệt kê được media, DB chưa xoá".
2. scripts/lib/media-env.ts:33 - remote endpoint not validated as https. A mis-pasted http:// endpoint sends SigV4 requests (not secret itself, but objects + signatures) in clear. Fix: `if (!/^https:\/\//.test(endpoint)) fail(...)` for remote.

## Low
3. scripts/lib/media-storage.ts:45 putObject: on success the response body is not consumed/cancelled (undici keeps socket until GC). Add `await res.body?.cancel()`.
4. supabase/functions/_shared/media-s3-core.ts:57 decodeXml handles only 5 named entities; S3 may emit numeric refs (&#13; etc.) for odd keys. Keys come from our own sanitized names so unreachable today; note only.
5. scripts/lib/remote-service-env.ts parser (readDbRemoteEnvFile): inline `# comment` after a value is kept in the value -> MEDIA_S3_BUCKET="bucket # x" -> confusing signature failures. Pre-existing parser, now carries secrets.
6. scripts/lib/media-storage.ts:60 isPresignedUrlFor uses `endsWith('/'+key)` -> prefix-suffix false positives (e.g. "x/a.mp3" matches key "a.mp3"). Tests use full `examId/..` keys so fine; could compare full path with `/${bucket}/${key}`.
7. scripts/verify-client-key-guard.ts new check scans only .ts/.tsx under src/; vite `define`/.js/.env not covered. Vite only exposes VITE_*, so risk is low.
8. verify-media-private failure output prints `await put.text()` (S3 error XML). Contains AWSAccessKeyId + canonical request, not the secret. OK, but CI logs of a public repo: keep in mind.

## Checked, clean
- Strict encoding: aws4fetch (node_modules/aws4fetch esm L125-137) for s3 decodes pathname, then encodeURIComponent + encodeRfc3986 (!'()*), so canonical path == RFC3986 encode of raw key. objectUrl pre-encoding !'()* -> %XX is equivalent on the wire and matches what the sender transmits; '+' -> %2B (the `+`->space replace in aws4fetch runs on pathname that has no raw '+', fine); '%' -> %25 round-trips. Correct for AWS SigV4 / B2 / Supabase S3 (all canonicalize the decoded path). Query: URLSearchParams + aws4fetch re-encode ok (prefix has no spaces).
- Pagination (IsTruncated/NextContinuationToken, throws when truncated w/o token), non-ok throws, body consumed. Deno + Node: core has no imports, only Request/fetch/URL; OK. `res.body?.cancel()` ok in both.
- DELETE 404 idempotent; B2 versioned-bucket hide marker covered by plan (lifecycle "keep only last version", phase-02 L14 / phase-06).
- Cleanup safety: every delete path is keyed by explicit keys or `${uuid}/` prefix (delete-exam examId regex-validated 36-char hex before use; verify scripts use fixture ids; verify-media-private only its own `_verify/<uuid> ...` key). listKeys('') is only used in verify-import-cleanup.listRoot (read-only, local only). All verify scripts except verify-media-private hardcode 'local'; media target follows --remote consistently in import/delete CLIs.
- Secrets: no value printed (fail() lists names only). supabase/functions/.env gitignored (`.env` pattern, check-ignore confirmed), not tracked, mode 0600 (writeFileSync mode + chmod handles pre-existing file). Other functions read only auto-injected SUPABASE_* vars, so overwrite-whole-file loses nothing today. .env.db-remote ignored (`.env.*`). Local S3 keys are dev-static anyway.
- Vacuity: verify-media-private checks size AND stored Content-Type after the wrong-type PUT (catches overwrite-by-unsigned-type); gone-check uses HEAD 404 and treats errors as not-gone; failure path in finally deletes only its key. Empty B2 bucket remote: list returns 200 w/ no Contents, test creates its own key first, so no vacuous pass/fail. 'ă' only remote (local InvalidKey) acknowledged.
- CLI regressions: exit codes unchanged; "xoá X/Y" semantics now count 404 as removed (intended); old `list(examId)` capped at 100 entries and swallowed errors (silent orphan risk) - new version is strictly better. Messages "Storage nói" now carries per-key reasons.

## Unresolved
- Remote import writes media to the bucket named in .env.db-remote while prod functions use Supabase secrets MEDIA_S3_BUCKET; nothing verifies they match (CLI prints bucket name, so human check only).

Status: DONE
