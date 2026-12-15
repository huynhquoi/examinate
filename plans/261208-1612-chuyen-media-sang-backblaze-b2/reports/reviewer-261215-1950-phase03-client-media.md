# Review: phase 03 client media URL + upload (uncommitted diff)

Files: exam-api.ts, signed-upload.ts (new), import-api.ts, edit-api.ts, edit-types.ts, vite.config.ts, media-bucket.ts (deleted).
Verdict: no critical/high. Correct against the server contract (path-style presign, content-type signed, TTL 2h PUT / 3h GET).

## Medium
1. vite.config.ts:45-53 bad VITE_MEDIA_ORIGIN fails silently. `originOf` swallows parse errors -> '' -> CSP omits B2 -> prod build ships, ALL media blocked, no build-time signal. Worse: scheme-less `s3.us-west-004.backblazeb2.com:443` parses as scheme "s3.us-west-004.backblazeb2.com" -> `.origin` = literal string "null" -> `img-src ... null` (junk token, still blocked). Fix: if VITE_MEDIA_ORIGIN is non-empty and origin is '' or 'null' (or not http/https), throw in transformIndexHtml for build mode. Empty/unset case is fine (filter(Boolean)).
2. CORS dependency (not in this diff, phase 05): PUT with `Content-Type` triggers preflight; bucket CORS must allow PUT + Content-Type header from the prod origin. Failure surface at signed-upload.ts:5 is a bare `TypeError: Failed to fetch` -> user sees "Tải \"x\" lên thất bại: Failed to fetch" (indistinguishable from offline). Acceptable, but consider mapping a TypeError to "Không kết nối được kho media (mạng hoặc CORS)".

## Low
3. signed-upload.ts:5 `HTTP ${res.status}` drops the S3 XML error body (SignatureDoesNotMatch vs ExpiredToken vs 403 CORS-less). Teacher debugging only; optional `await res.text()` snippet.
4. exam-api.ts:8 regex is case-sensitive (`HTTPS://`) and mediaUrl(undefined) would throw in .test? No: callers guard null (group-media-panel.tsx:50,108 check truthy first). OK. Presigned URLs are always lower-case scheme; no action.
5. vite.config.ts:52 duplicate origin when VITE_MEDIA_ORIGIN == Supabase origin (e.g. local). Harmless; CSP is build-only. Could dedupe with Set.
6. Import loop (import-api.ts:41-47) sequential upload, no per-file timeout/abort: a stalled B2 connection hangs the import with no progress. Pre-existing behavior with supabase-js; low.

## Checked, OK
- Content-Type: using up.contentType not file.type is correct (allHeaders signs content-type; .m4a with file.type "audio/x-m4a"/"" would 403). No other call site passes file.type.
- No CSP widening beyond img/media/connect; script/style/frame untouched; trailing paths in env are stripped by URL.origin.
- Presigned GET query strings stable per response, so no cache-bust regression in use-sequential-audio / use-audio-preload (mediaUrl is pure passthrough).
- Remaining relative-path reliance is only the fallback branch of mediaUrl; all 7 mediaUrl callers go through it. No remaining refs to BUCKET, media-bucket, uploadToSignedUrl, `.token` of uploads, or `MediaUpload` type (grep clean). `.token` hits are identityToken, unrelated.
- group-media-panel.tsx:37-41: after upload, `audio_url/image_url` = out.path (storage key) and `*_path` nulled; matches saveGroup payload and server contract (path unchanged).
- §7: no TanStack Query added; teacher-only code. VITE_MEDIA absent from src/ (vite-env.d.ts untouched) as intended.
- §11: comments English, single line, justified; all files < 200 lines. signed-upload.ts has an in-function comment, fine.

## Unresolved questions
- Will prod use path-style endpoint (s3.<region>.backblazeb2.com/<bucket>)? CSP origin matches only if presigned URLs stay on that exact host; virtual-host style would need a different origin (no wildcard emitted).
- Is a CSP-origin build guard (finding 1) wanted in phase 04's verify, or in vite.config itself?
