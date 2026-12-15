# Final branch review: feat/media-backblaze-b2 vs main

Scope: 60 files, +1250/-320 (committed) + uncommitted CLAUDE.md / README.md / docs/deployment.md. `tsc -b --noEmit` clean. No schema/migration in branch.
Verdict: no critical, no high. 3 medium (docs/rollout), 4 low. Prior-phase findings H1/H2 (phase05), delete-exam fail-closed, CSP build guard, CLI listKeys try/catch, https endpoint check are all fixed in code.

## Medium

M1. docs/deployment.md "Rollback" (line ~167) understates data loss. It says only "Đề import SAU khi chuyển chỉ nằm trên B2". But edit-exam `save-group` replaces an existing exam's audio/image with a NEW key written only to B2 (upload-media-action.ts path = `${examId}/${uuid}-${name}`). After `git revert`, old code reads Supabase Storage, so every group a teacher edited post-cutover 404s, not just new exams. Fix: reword rollback: "media đề import VÀ media GV thay ở trang sửa đề sau cutover chỉ có trên B2; rollback muộn phải chạy lại migrate theo chiều ngược hoặc chấp nhận mất". Also ask teacher to avoid media edits during first days if rollback is likely.

M2. VITE_MEDIA_ORIGIN unset on a production build is silent (vite.config.ts:53-56; guard only fires when value non-empty). Scenario: runbook step 7 forgotten -> `vercel --prod` ships CSP without B2 origin -> ALL student audio/images blocked, `npm run dev` looks fine. Docs warn, but the runbook has no check after deploy besides smoke step 9 (which would catch it). Fix (cheap): in cspPlugin, when `mode === 'production'` (Vercel build) and VITE_MEDIA_ORIGIN empty, `console.warn` loudly or throw; and add to smoke step 9 "DevTools console không có CSP violation (img-src/media-src/connect-src)".

M3. docs claim "Giao dịch GET/HEAD/list hiện miễn phí" (CLAUDE.md §6 Chi phí) is not verifiable from the repo and combined with "Caps & Alerts $0" (§9) it is fail-closed: if B2 still meters Class B/C transactions (historically daily free allowance) or egress beyond 3x stored, prod media goes 403 mid-test for students. Fix: verify against current B2 pricing page before the cutover, and state in §9 that hitting a cap = media outage (raise cap to a few $ if unsure). Also runbook never lists bucket prerequisites (create private bucket, lifecycle "keep only last version", app key capabilities list/read/write/delete restricted to bucket). CLAUDE §9 lists some, deployment.md does not; a fresh machine has no "create bucket + key" step. Add a step 0 or link.

## Low

L1. docs/deployment.md step 5: dry-run on an empty bucket exits 1 (`missing` > 0, migrate-media-to-s3.ts:~90) so `npm run` prints npm error noise; runbook says "đọc dry-run" without noting non-zero exit is expected. Add "(dry-run thoát 1 khi còn key cần copy: bình thường)".

L2. Student sessions straddling deploy: old frontend (cached tab) + CSP without B2 origin cannot play new absolute URLs even after `vercel --prod`; until reload audio is blocked. Doc acknowledges the window ("tối muộn") but not the cached-tab case. One sentence: announce "tải lại trang" to the class.

L3. teacher edit page holds presigned GET (`audio_path`/`image_path`, 3h) in TanStack Query cache; page open >3h then re-render of preview 403s until refetch. Not persisted to DB (confirmed: group-media-panel writes `out.path` key, `audio_path: null`). Cosmetic, teacher-only.

L4. `verify:lockdown(:remote)` still probes the Supabase public bucket path (verify-client-key-lockdown.ts:130). Meaningful only while the old bucket exists (rollback window); after deletion it hits the "Bucket not found" branch which is already handled. B2 privacy is covered by verify:media-private:remote. No action; note for the day the old bucket is deleted.

## 1. Cross-phase contracts: clean
- Server: import-exam `{examId, uploads:[{name,path,url,contentType}]}`, edit-exam `{uploads:[same]}` (index.ts:~58, upload-media-action.ts:30). Client `SignedUpload` (signed-upload.ts) matches; `putSignedUpload` sends `up.contentType`, not `file.type` (correct vs signed content-type).
- Grep for `.token` uploads / `uploadToSignedUrl` / `createSignedUrl` / `storage.from` / `/storage/v1/object` / `BUCKET` / `media-bucket` in src, scripts, functions: only migration script (intended, Supabase source) and lockdown probe (L4). No caller expects relative paths or `token`.
- `mediaUrl` regex passthrough for absolute, prefix for relative (fallback is dead code once all functions emit absolute; harmless).
- Verify scripts use `url`/`contentType` and `isPresignedUrlFor`; media-mime allowlist (7 exts) equals `ALLOWED_MEDIA_EXTS` in src and scripts, and the old bucket `allowed_mime_types` in config.toml, so no behavior narrowing.

## 2. Media rendering / persistence: clean
- All audio/img from API data go through `mediaUrl` (review-group-card, dictation-player, passage-panel, use-audio-preload, use-sequential-audio, group-media-panel). Others are static assets (hero, header) or blob previews (tape-cutter, measure-audio).
- No presigned URL persisted: save-group accepts keys only and enforces `startsWith(examId/)` + no `..`; edit client writes `out.path`. Question_groups columns unchanged.

## 3. CSP: clean
- vite.config.ts adds B2 origin to img/media/connect only; origin from `new URL().origin`, so trailing path stripped; invalid non-empty value throws at build. Nothing in src/ reads VITE_MEDIA_ORIGIN or MEDIA_S3 (verify:client-key now enforces; it runs in CI via verify:offline). Only residual: M2 (unset). Unproven until real B2: that B2 serves presigned GET from the same `s3.<region>` host without a redirect to another host (smoke step 9 + console check covers it).

## 4. Docs accuracy
Checked against code: GET TTL 3h (signed-urls.ts), PUT TTL 2h (media-storage.ts), allowlist, strict RFC3986 encoding, `media:local-env` (mode 600, gitignored, names only), `media:cors` flags `--remote --origin --check` and 401/403 CLI fallback, `media:migrate` dry-run default / exit-0 semantics / skip-existing, https-only remote endpoint, INTERNAL_ENDPOINT local-only, script names in package.json, `.env.db-remote.example` / `.env.remote.example` names, `supabase/functions/.env.example` tracked while `.env` ignored. All match.
Runbook order (verify-media-private -> cors -> migrate -> secrets -> Vercel env -> [db push] -> functions deploy -> vercel --prod -> migrate again -> smoke -> verify:all:remote): executable on a fresh personal machine and not dangerous; steps 3-5 are read-only-or-additive on prod; secrets command reads file, rm's tmp, excludes INTERNAL_ENDPOINT (good). Issues: M1, M3 (no bucket-creation prerequisite), L1, L2. Minor nit: deployment.md still says "15 functions" in one line and "14" in another (pre-existing, #8 does not touch).

## 5. Public repo hygiene: clean
Scanned all added lines (committed + uncommitted) for project ref, vercel.app, emails, account names, supabase.co, hex ids: none. Only placeholders (`s3.<region>.backblazeb2.com`, `<origin production>`, `your-region`). Plan phase-05 diff on this branch does not touch the prod origin line (only a context line in the diff; #8 removes it). Pre-existing lines on main containing the ref/URL/email remain in deployment.md until #8 lands; this branch's uncommitted deployment.md edit does not add any. `phase-05` L1 from earlier (print apiUrl in migrate CLI header, migrate-media-to-s3.ts:~35 prints `env.apiUrl` which on --remote is the prod URL to stdout): still prints; not committed, but avoid pasting run logs into public issues.

## 6. Merge friction with PR #8 (origin/fix/practice-join-throttle)
Overlap: `.env.example`, `CLAUDE.md`, `README.md`, `docs/deployment.md`, `package.json`, `phase-05-...md`. Simulated `git merge-tree` with the uncommitted docs applied on a temp commit:
- package.json: CONFLICT. #8 inserts `npm run verify:practice-join-throttle` mid `verify:all` and adds the script as last entry; this branch appends `&& npm run verify:media-private` to the end of `verify:all`/`verify:all:remote` and adds `media:*`/`verify:media-private*` scripts. Resolve: take #8's `verify:all` line and append ` && npm run verify:media-private`; keep this branch's `verify:all:remote` (#8 does not change it); keep both script additions (also check trailing comma on the last script entry). Then `npm install` not needed (lockfile only touched here).
- docs/deployment.md: CONFLICT (most likely the Auth config line 25, where this branch appends the s3_protocol note and #8 rewrites nothing else on that line but replaces adjacent project-ref lines, plus the "Sau phase 05" ref line). Resolve: keep #8's `"$SUPABASE_PROJECT_REF"` replacements and this branch's s3_protocol sentence. After merging, also change this branch's runbook `supabase secrets set/list` to pass `--project-ref "$SUPABASE_PROJECT_REF"` for consistency (currently relies on a linked project; fine, not wrong).
- `.env.example`, `CLAUDE.md`, `README.md`, phase-05 plan: auto-merge cleanly (different hunks; README .env table row edited by #8 is two rows from this branch's added row).
- Semantic: both PRs deploy functions; runbook step 8 already says push pending migrations (`20261208090000_practice_join_throttle`) BEFORE `functions deploy`. Correct (#8: fail-closed 500 on practice-join without the table). Merge #8 first or at least before the cutover window; otherwise step 8 bullet 1 is a no-op.
- CLAUDE.md §2 #5 / §9 edits from #8 and this branch touch different bullets (§9: #8 edits the first bullet, this branch edits the Storage bullet 4 lines lower): auto-merge OK.

## Positive
Single pure-JS core (`media-s3-core.ts`) shared by Deno and Node; fail-closed delete paths; verify-media-private checks stored Content-Type after wrong-type PUT; no secret printed anywhere; migration script now double-checks "missing" via `info()` before calling a key broken.

## Unresolved questions
- Does current B2 pricing meter Class B/C transactions (M3), and what cap is acceptable given Caps=$0 means outage?
- Will the teacher edit media during the first days after cutover (rollback cost, M1)?

Status: DONE_WITH_CONCERNS (no blockers for opening the PR; fix docs M1-M3 and resolve package.json/deployment.md conflicts when merging with #8)

```json
{ "score": 8, "criticalCount": 0, "decision": "REWORK",
  "acceptanceCovered": ["Edge Function absolute presigned URL + upload {name,path,url,contentType} contract matches client and verify scripts", "no src/ reader of MEDIA_S3 or VITE_MEDIA_ORIGIN", "CSP origin handling", "no URL persisted to DB", "public-repo hygiene of added lines"],
  "regressionChecked": ["mediaUrl callers", "edit-exam save/replace flow", "delete-exam fail-closed", "media-mime allowlist vs old bucket mime list", "verify:lockdown probe", "PR #8 merge simulation"],
  "contractStatus": "CHANGED", "refuted": [], "unproven": ["B2 serves presigned GET from the same host without redirect (only local S3 spiked)", "B2 transaction pricing claim in CLAUDE.md section 6"], "reachableRegressions": ["rollback after cutover loses media of groups edited post-cutover (docs say only new imports)"] }
```
