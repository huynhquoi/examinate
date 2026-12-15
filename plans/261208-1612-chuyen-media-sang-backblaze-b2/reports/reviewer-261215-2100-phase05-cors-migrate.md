# Review phase 05: media:cors + media:migrate (uncommitted)

## High

H1. scripts/lib/media-migration.ts:36-52 `listSourceObjects` only lists first path segment; nested keys are never found -> false "broken, not blocking" -> exit 0 -> media lost after deploy.
- `folder = k.split('/')[0]`, `list(folder)` returns sub-folder placeholders (id === null) which are skipped at :45. Any key with depth > 2 is classified `brokenInSource` (migrate:39 / cli:38), copied never, exit 0.
- Evidence in repo: fixtures use `_fixtures/full-exam/p1-g0.mp3` (full-exam-fixture.ts:38,41). The "60 fixture keys reported broken" in local testing is almost certainly THIS bug, not real breakage. Importer builds `${examId}/${fileName}` (upload-media.ts:47); fileName comes from an Excel cell, so a cell like `audio/p1.mp3` yields a 3-segment key on prod too.
- Fix: group by dirname (`k.slice(0, k.lastIndexOf('/'))`) and list that prefix; key = `${dir}/${o.name}`. Then re-check the 60 fixtures drop to 0 broken locally.

H2. Same class of false-green: `brokenInSource` never fails the run (cli:37-45, exit 0 at :70). Given H1 and Storage-list uncertainty, "absent from source" is unproven. Safer: before declaring broken, confirm with `admin.storage.from(bucket).download(key)` or `.info(key)` (cheap; only for the broken set). Only then call it pre-existing breakage. Fix with H1 plus this confirmation.

## Medium

M1. Short-page termination (media-migration.ts:26 and :51: `data.length < PAGE`). Hosted PostgREST `max-rows` and Storage list could return fewer than limit while more exist; loop stops silently, keys/objects missed, no error. Storage `list` goes straight to storage-api (not PostgREST), limit 1000 is accepted (I found no server cap in storage-js; limit is passed through) but not proven for the hosted version. Zero-cost fix: loop until `data.length === 0` (one extra empty request per folder/table). For `.range()` ordering by unique `id` with `.or()` filter is sound; paging itself is correct.

M2. Skip-by-existence (`onDest.has`) never checks size/content-type. A key re-uploaded in Supabase after an earlier copy (upsert same key) leaves stale bytes on B2, reported ✓. Low probability (one-shot migration before deploy), but final check could also compare size from the same ListObjectsV2 (parse `<Size>`; listKeys currently drops it). Acceptable to defer; document "run once, after freezing uploads".

M3. PutBucketCors auth failure only handled for 403 (set-media-cors.ts:47). B2 may answer 401 for missing capability; user then sees generic `fail(...)` without the CLI fallback. Treat 401 and 403 alike.

## Low

L1. cli:35 prints `env.apiUrl` (prod project ref) to stdout. Not committed, but transcripts/CI logs of a public repo's author; print host only on --remote or omit.
L2. Sequential copy, whole object in memory: ~0.5-3 MB per object, fine at 5k keys (~1.2 GB total, ~long run). No retry on transient 5xx from B2/Supabase; failures recorded and rerun is idempotent. OK; just mention in runbook "rerun until ✓".
L3. Cleanliness: `copyable` (cli:66) is `dbKeys.length - broken`; fine. `failed` is only informational, correct since exit based on reconcile.
L4. CORS has no ExposeHeaders. Only matters if the web app reads Content-Length/Content-Range via fetch/XHR on S3 responses; presigned PUT results don't need it (ETag not read? confirm in client upload code). `<audio>/<img>` without crossorigin ignore CORS entirely.

## Checked clean

- PostgREST `.range` + `.or` + `.order('id')` pagination correct; Set dedupe; `data` non-null when no error.
- listKeys('') pages through continuation tokens, throws on truncated-without-token; memory for ~5k keys trivial.
- Exit codes: dry-run with missing -> 1; apply with any copy failure -> missing -> 1; copy failure of key absent from final list -> 1. Exit 0 only when every source-present key is on dest (modulo H1/H2).
- Node/undici fetch DOES send `Origin` and `Access-Control-Request-*` on OPTIONS (verified with a local server). Preflight logic: non-matching preflight on B2 is 403 (or no allow-origin) -> `res.ok` false or header mismatch -> counted as blocked; header lookup case-insensitive. Sound. Probe key never created; unsigned OPTIONS needs no auth.
- PutBucketCors: XML shape valid (CORSConfiguration/CORSRule/ID/AllowedOrigin/AllowedMethod/AllowedHeader/MaxAgeSeconds), Content-MD5 = base64 md5 of the UTF-8 body (matches fetch string body), content-md5 is a signed header in aws4fetch, canonical query for `?cors` is `cors=`. Lowercase `content-type` matches what browsers send in Access-Control-Request-Headers. Origin argv validation (https, no path, `new URL().origin` equality, missing value, `--origin --check`) OK.
- B2 CLI fallback syntax `b2 bucket update --cors-rules '<json>' <bucket> allPrivate` valid for v4; native ops `s3_get/s3_head/s3_put`, maxAgeSeconds 3600 valid. Note it REPLACES all existing rules (fine: only one rule intended).
- Secrets: nothing prints MEDIA_S3_SECRET_ACCESS_KEY or service role key; readMediaEnv prints var names only; error bodies printed (PUT/GET cors, putObject) are B2 error XML, no credentials. File size limits OK (<200 lines each).

## Verdict
Not ready to run for real until H1 (and H2) fixed: the runbook can print ✓ and exit 0 while nested-key media was never copied.

Status: DONE_WITH_CONCERNS
