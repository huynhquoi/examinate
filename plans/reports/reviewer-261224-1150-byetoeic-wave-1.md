# Review: byetoeic wave 1 (phases 01-05 + chart fix)
Score 8.5/10. Critical 0. Decision SEALED. Contracts: practice-hub/practice-exam additive (examCount, neighbors), practice-history gains `part-stats` action; list/detail unchanged.

## Verified
- SQL: part stats denominators from `questions` in attempt scope (left join answers) OK; neighbors order = hub order (created_at desc, id), visible only, tag filter ignored; tag counts match hub `has_listening` rule; segments `seq` = row_number over transcript-not-null groups per (exam,part), same set/order as dictation-start so labels match picker; no transcript/template in SELECT + allowlist guard; is_disabled gate; all RPC security definer + search_path='' + revoke/grant service_role only.
- AuthZ: studentId only via resolveIdentity in dictation-segments and part-stats; part-stats not is_disabled gated (history rule).
- returnTo: strict regex /dictation/parts(?query), in-app only, no open redirect.
- Player: Alt matched by e.code, rejects ctrl/meta/isComposing/repeat (AltGr safe), capture listener added/removed with registry size; rAF cleaned; rate store sanitizes localStorage; doing screen (/do listening view) untouched; no TanStack in student routes.
- No PII/real URLs added (config.toml site_url pre-existing). Detail page re-keyed by exam.id so prev/next does not leak tab/selection state.

## Concerns (non-blocking)
1. practice-exam/detail-action.ts: `neighbors` RPC error fails the whole detail (500); same for tags RPC in practice-hub. Secondary data takes down core page if RPC missing/slow. Fix: log and degrade to `{prev:null,next:null}` / old tags. Deploy order in deployment.md mitigates.
2. use-dictation-segments-page.ts: every filter/page change sets `loading`, and dictation-parts.tsx swaps the whole view for "Dang tai", unmounting filters (focus loss, flicker). Keep previous data while loading.
3. use-dictation-segments-page effect deps omit `identity` (reportExpired) - lint-safe today, stale-closure risk.
4. Shortcuts are dead when several players on one page and none interacted with (review page); intended but undocumented in UI hint.
5. verify-dictation-segments-fn.ts 212 lines (>200, rule); verify-practice-flow/breadcrumbs also >200 (pre-existing growth).

## Nits
- Card status text indentation / Nghe-Doc badge wrap (replaced in wave 2 phase 06).
- Migrations comments Vietnamese (matches existing migrations; CLAUDE.md says English for code).
- dictation picker lists exams with audio but no transcript (pre-existing).

**Status:** DONE
**Summary:** Wave 1 sound; no authz, leak, SQL-correctness or redirect defects found. Verdict JSON written (SEALED, score 8.5).
**Concerns/Blockers:** none blocking; see concerns 1-2 for cheap hardening.
