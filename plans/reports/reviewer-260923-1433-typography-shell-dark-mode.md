# Code Review — Typography + Dark Mode + Shared App Shell

## Scope

- Commits `ec9033d` (phase 01 typography), `97041ba` (phase 02 dark mode).
- Working tree (phase 03 app shell + teacher/student account blocks), currently uncommitted.
- Plan: `plans/260923-1336-typography-shell-dark-mode/plan.md` + 3 phase files.
- Files: 58 files touched between `5c2436e..HEAD` (+587/-83) plus 18 more in the working tree
  (10 new `src/components/app-shell/*`, `ui/sheet.tsx`, 2 breadcrumb tables, 2 account blocks,
  `verify-breadcrumbs.ts`, 18 modified route/component files). ~1050 new LOC total.
- Verified by actually running: `npx tsc -b --noEmit` (clean), `npm run lint` (0 errors, 4
  pre-existing/expected fast-refresh warnings), `npm run build` (succeeds), `npm run
  verify:student-bundle` (PASS, build-based), `npm run verify:exam-theme-isolation` (PASS),
  `npm run verify:dark-mode-isolation` (PASS on a clean sequential run — see Low #9),
  `npm run verify:breadcrumbs` (PASS). All static/read-only — no DB-mutating scripts run,
  per project convention (shared local Supabase stack).
- Also inspected the actual compiled `dist/assets/index-*.css` to empirically confirm the
  `dark:` variant and `.w-[220px]` utility compile exactly as the source implies, rather than
  trusting the source text alone.

## Overall Assessment

Structurally disciplined work. The exam/dark-mode isolation is real, not just documented: I
verified the `:is(.dark *):not(.theme-exam-neutral *)` compound selector in the **compiled**
CSS (26 occurrences), confirmed `/t/:token`'s 21-file closure is untouched beyond title
font-weight, confirmed no `supabase/` or `src/features/exam/*.ts` files changed, and confirmed
via the build-based `verify:student-bundle` that TanStack/teacher code still cannot reach the
student bundle through the new `app-shell/` layer. The three new guard scripts
(`verify-dark-mode-isolation`, `verify-breadcrumbs`) are real tests with self-checks (control
cases that must fail before the real case is trusted), not decorative — same rigor as the
pre-existing `verify-exam-theme-isolation`.

One concrete layout bug shipped in the new shared sidebar (High #1) that would be visible on
every GV/HS page at desktop width. Everything else is medium/low: an asymmetry in dark-mode
defense-in-depth between `/t/:token` and `/j/:slug`, and — more importantly — the plan's own
Todo lists mark the actual **manual browser verification** (no-flash, contrast, 375px/1280px ×
light/dark, sticky-header-under-new-header) as still open (`[ ]`), meaning the visual claims in
the plan's Success Criteria have not actually been confirmed by a human/browser yet.

## Critical Issues

None. No NEVER-list violation, no exam-answer leak surface, no `supabase/` touch, no new
route, no secret/key exposure, no auth bypass.

## High Priority

### H1 — Desktop sidebar nav items overflow their container by ~17px

`src/components/app-shell/app-shell-layout.tsx:38` and
`src/components/app-shell/app-shell-nav.tsx:32`.

```
// app-shell-layout.tsx:38
<aside className="hidden w-[220px] shrink-0 flex-col justify-between border-r border-border p-2 sm:flex">
// app-shell-nav.tsx:32
'flex w-[220px] items-center gap-2 border-l-[3px] px-4 py-5 text-base font-bold transition-colors'
```

The `<aside>` is `width: 220px` (border-box, Tailwind preflight confirmed via
`dist/assets/index-*.css`: `box-sizing: border-box` on `*`). It also carries `p-2` (8px ×2,
`--spacing: .25rem` confirmed in compiled CSS → 8px each side) and `border-r` (1px, confirmed
`.border-r{border-right-width:1px}`). Content-box width available to children = `220 - 8 - 8 -
1 = 203px`. Every `<NavLink>` inside is hardcoded to `width: 220px` (confirmed literally in
compiled CSS: `.w-\[220px\]{width:220px}`) — 17px **wider** than the space it has to live in.

Failure scenario: open `/teacher/exams` or `/practice` on any screen ≥640px (the aside is
`hidden … sm:flex`, so this never shows below the `sm` breakpoint, but is the default state on
every desktop/laptop view). Each nav item's `border-l-[3px]` active indicator and
`bg-primary-soft`/`hover:bg-accent` background extends ~17px past the sidebar's own right
border into the space visually occupied by `main`. Whether this reads as a hard visual glitch
or a silent clip depends on stacking/paint order (`main` has no background of its own — only
`body` does — so the bleed is not guaranteed to be hidden), but either way the box model is
wrong and was never checked in a real browser (see Medium #3).

Note: the mobile drawer (`SheetContent`, `w-[260px] p-2`) does **not** hit this — content width
there is `260 - 16 = 244px`, comfortably ≥ 220px. It's specifically the desktop `<aside>`
sharing the exact same `220px` value as the item width, then also adding padding on top of it,
that breaks.

Fix: drop the hardcoded `w-[220px]` on the `NavLink` in `app-shell-nav.tsx:32` and use
`w-full` instead — it already lives inside a flex-column parent (`aside` in desktop, the
`SheetContent` wrapper div in mobile) that correctly sizes to its own available width in both
contexts. No other class needs to change.

## Medium Priority

### M1 — `/j/:slug` has only one layer of dark-mode defense, `/t/:token` has two

`src/index.css:14` (`@custom-variant dark (&:is(.dark *):not(.theme-exam-neutral *));`) only
protects the DOM subtree wrapped in `.theme-exam-neutral`, which is applied **only** to
`/t/:token` in `src/app.tsx:108-115`. `/j/:slug` (`src/app.tsx:100`) has no such wrapper, so its
"always light" guarantee rests entirely on the route-string check in
`public/theme-init.js:17` and `src/lib/theme/theme-class-sync.tsx:23`
(`isExamRoute` = `pathname.startsWith('/t/') || pathname.startsWith('/j/')`). This was a
conscious, documented choice (Q4 in `plan.md`, phase-02 Key Insight #4) — `/j/:slug` already
uses the new pastel tokens and only needs to avoid `.dark`, not the old grey palette — so it's
not an oversight. But it does mean a future edit that updates the route rule in only one of the
two files (`theme-init.js` vs `theme-preference-store.ts`) breaks `/t/:token` in a way guard
check (a) in `verify-dark-mode-isolation.ts` would still catch structurally, while the same
class of bug on `/j/:slug` has **no** structural backstop — only guard check (c), which merely
greps that the substring `/j/` exists in both files, not that the *logic* using it is correct.
Suggest at minimum adding a `/j/:slug` case to the guard's control checks, or a one-line note
in `theme-class-sync.tsx` flagging that `/j/` has weaker isolation than `/t/`.

### M2 — Plan's own manual/visual verification is still marked incomplete

`plans/260923-1336-typography-shell-dark-mode/phase-02-dark-light-mode.md` Todo list:
```
- [ ] Preview build: không lỗi CSP, không nháy — … "Không nháy" (visual) — cần soát tay trong trình duyệt.
- [ ] Soát tay dark: /practice, /history/:id, /teacher/exams, /teacher/exams/:id/results, chart dashboard — cần soát tay trong trình duyệt
```
`phase-03-khung-trang-chung-gv-hs.md` Todo list:
```
- [x] build/lint/verify:offline xanh — soát 1280/375 × light/dark: cần soát tay trong trình duyệt
```
These are checked off as "xanh" for the automated part but the **visual** claims (no FOUC, dark
contrast across real pages, 375px/1280px × light/dark on every route, and specifically whether
the practice-session sticky header actually lands cleanly under the new `AppShellHeader` instead
of overlapping/gapping — Success Criteria in phase-03.md: "header timer sticky dưới header mới,
không bị che") are explicitly still open. I could not run a real browser in this review either,
so I can only confirm the CSS/JS *should* produce the right result by inspection (and it looks
correctly reasoned — scroll-in-main was specifically chosen to keep the existing `sticky top-0`
sub-headers working under the new shell header, per phase-03 Key Insight #2) — but "should" is
not the same as "verified," and the plan's own gate for this hasn't been passed yet. Recommend
closing these TODOs with an actual browser pass (or Playwright/screenshot) before merging,
especially given H1 above is exactly the kind of bug that static checks (tsc/lint/build/guards)
cannot catch and a 30-second visual pass would have caught immediately.

### M3 — `edit-exam.tsx` grew past the plan's own stated budget without the promised note

`src/routes/teacher/edit-exam.tsx` is now 203 lines. The plan (phase-03.md, Related Code Files)
explicitly anticipated this: *"`edit-exam.tsx` đã 201 dòng — không tăng thêm: gộp vào dòng sẵn
có hoặc chấp nhận +1, ghi chú"* (accept +1 line, with a note). The actual diff adds 2 lines (the
import plus the `useBreadcrumbLabel(payload?.exam.title)` call) and carries no inline note
explaining the deviation. Cosmetic — CLAUDE.md's 200-line guideline is soft — but worth a
one-line comment since the plan explicitly called out this exact tradeoff and set an
expectation that wasn't quite met.

## Low Priority

### L1 — Duplicate `practiceHub` fetch on session start

`src/features/practice/components/student-account-block.tsx:49` calls `practiceHub(token)`
independently, purely to read `studentName` for the sidebar avatar/label — duplicating the hub
fetch `usePracticeFlow`/`use-practice-identity.ts` already performs for the same page. Since
`PracticeShell` is a persistent layout route (doesn't remount across `/practice` ↔ `/dictation`
↔ `/history`), this only costs one extra request per session, not per navigation — genuinely
minor at this scale (closed 30-student classroom), but it is an avoidable duplicate network call
worth a comment acknowledging the tradeoff, since the alternative (reading the name from the
flow already in progress and passing it down as a prop) was available.

### L2 — Nested `<main>` landmark under `/practice`, `/dictation` when doing a session (pre-existing, not introduced by this diff)

`src/features/practice/components/practice-session.tsx:156`,
`practice-two-phase-session.tsx:182`, and `practice-listening.tsx:117` each render their own
`<main>` element. Since phase 03 now wraps `<Outlet/>` in `AppShellLayout`'s own
`<main className="... overflow-y-auto p-6">` (`app-shell-layout.tsx:51`), these render as a
`<main>` nested inside another `<main>` — two "primary content" landmarks on one page, which
breaks screen-reader landmark navigation and would fail an axe/WAVE audit. I checked git
history: `practice-shell.tsx` already had its own `<main className="flex-1">` wrapping
`<Outlet/>` **before** this branch (`git show 64c0c5e:src/routes/practice-shell.tsx`), so this
exact double-`<main>` already existed pre-phase-03 and is not a regression from this work — but
since the reviewer brief asked about layout/a11y in this exact area, flagging it: the fix (swap
the inner `<main>` to `<div>` in those 3 session components) is small and in-scope for this
branch if the team wants to close it out now rather than later.

### L3 — Plan doc says `CardTitle` has 2 usages, only 1 found

Phase-01 Key Insight #6: *"CardTitle (ui/card.tsx) là MỘT chỗ cho mọi card title → đổi base ở
đây (DRY), chỉ 2 file dùng."* Actual: `grep -rln "CardTitle" src --include='*.tsx'` outside
`ui/card.tsx` returns only `src/routes/teacher/login.tsx`. Not a functional issue — the
`text-xl leading-none font-bold` change is applied at the single shared component either way —
just doc drift worth a one-line fix in the phase file if anyone revisits it.

### L4 — Browser-support comment likely overstates `:is()` support

`src/index.css:11-12` claims `Safari 9+` for the `:not()` complex-selector combo used in
`@custom-variant dark`. The selector also uses `:is()`, which Safari shipped in Safari 14
(2020), not Safari 9 (2015). Purely a comment accuracy nit — Tailwind v4's Lightning CSS engine
handles the actual browser-targeted output, so there's no functional risk, but the comment as
written would mislead a future reader checking real browser support.

### L5 — `verify:dark-mode-isolation` showed one flaky FAIL under concurrent invocation

Running `verify:exam-theme-isolation`, `verify:dark-mode-isolation`, and `verify:breadcrumbs` as
three parallel processes in the same shell produced one spurious FAIL on check (a) (captured
`variantBody` was truncated to `&:is(.dark *)`, missing the `:not(...)` clause that is
definitely present in the source — confirmed byte-for-byte via `xxd` and a standalone Node
`RegExp.exec`). Re-running the same script alone, and again after that, passed cleanly every
time. This looks like a `tsx`/esbuild on-disk transform-cache race under concurrent cold start,
not a bug in the guard or the CSS. Not a real risk for this repo's CI, since `verify:offline`/
`verify:all` invoke these scripts sequentially via `&&` — just noting it so nobody chases a
ghost if they see it again from manually parallelizing verify scripts.

## Edge Cases Found

- **Sheet/Dialog nesting**: `TeacherAccountBlock`'s `DropdownMenu` (Radix) renders inside
  `SheetContent` (Radix `Dialog`). Both portal to `document.body` and use Radix's shared
  `DismissableLayer` stack, which is the supported pattern for nesting Radix overlays — I did
  not find a code-level defect here, but this is exactly the kind of interaction that needs a
  real click-through in a browser (see M2) since layering bugs don't show up in `tsc`/`build`.
- **Breadcrumb label race on fast navigation**: `BreadcrumbLabelProvider`'s `label` is a single
  shared value; navigating between two dynamic-label pages (e.g. edit exam A → edit exam B)
  could theoretically paint the old label for one frame before the new page's `useEffect` fires
  (React effects run post-paint). This is explicitly listed in phase-03.md's own Risk
  Assessment as low-likelihood/low-impact and mitigated by the unmount cleanup — not re-flagging
  as new, just confirming the mitigation (`return () => setLabel(null)` in
  `breadcrumb-label-context.tsx:42`) is actually wired up.
- **`isExamRoute` matched against garbage localStorage values**: verified `theme-init.js`'s
  `isDark = stored === 'dark' || (stored !== 'light' && prefersDark)` and
  `theme-preference-store.ts`'s `resolveThemeMode` produce the *same* result even when
  `localStorage['examinate:theme']` holds a corrupted/unexpected string (neither reads it as
  `'dark'`, both fall through to `prefersDark`). No divergence found.

## Positive Observations

- The exam/dark-mode isolation is verified at the **compiled CSS** level in this review, not
  just trusted from source — 26 real `dark:` rules in `dist/assets/index-*.css` all carry the
  `:not(.theme-exam-neutral *)` clause.
- `verify-dark-mode-isolation.ts` and `verify-breadcrumbs.ts` both include genuine control
  cases (deliberately-wrong sample strings that must fail the same assertion) — this is real
  test discipline, not guard theater, and matches the existing `verify-exam-theme-isolation.ts`
  bar.
- `verify:student-bundle` is **build-based** (reads the actual Rollup manifest + chunk
  contents), and I confirmed by running it that the TanStack/`teacher-app` chunk is only
  reachable via the dynamic `React.lazy` boundary — the new `app-shell/` layer genuinely does
  not leak into the student bundle, not just "doesn't import it in source."
- Consistent, repeated application of the `Button`-has-no-`forwardRef` gotcha across every new
  trigger (`SheetTrigger`, `DropdownMenuTrigger`, `ThemeToggle`) via `buttonVariants()` directly
  — no `asChild`+`Button` combo anywhere in the new code.
- No new dependencies added (`package.json` diff is verify-script wiring only).
- Zero `supabase/` or `src/features/exam/*.ts` changes; the only 3 files touched inside the
  21-file `/t/:token` closure are title-only font-weight edits, exactly matching what phase-01
  scoped as permitted.

## Recommended Actions

1. **Fix H1** — change `AppShellNav`'s `NavLink` from `w-[220px]` to `w-full`
   (`app-shell-nav.tsx:32`). One-line fix, closes the only concrete shipped bug found.
2. **Close M2** — do an actual browser pass (or automate with Playwright screenshots) for the
   still-open TODO items in phase-02/phase-03 before merging: no-FOUC, dark contrast across
   `/practice`, `/history/:id`, `/teacher/exams`, `/teacher/exams/:id/results`, and the sticky
   session header under the new `AppShellHeader`. This would also have caught H1.
3. Consider M1's guard gap for `/j/:slug` if this team expects to keep iterating on theme rules.
4. L1–L5 are optional polish; none block a merge on their own.

## Metrics

- Type Coverage: `tsc -b --noEmit` clean, 0 errors.
- Lint: 0 errors, 4 warnings (all `react-refresh/only-export-components`, pre-existing pattern
  in this codebase — one new instance in `breadcrumb-label-context.tsx`, harmless).
- Build: succeeds; student-facing entry chunk 358.0 kB (guard-verified TanStack-free).
- Guard scripts: `verify:exam-theme-isolation` PASS, `verify:dark-mode-isolation` PASS
  (sequential), `verify:breadcrumbs` PASS, `verify:student-bundle` PASS.
- Test Coverage: not applicable — this is a visual/layout-only change; no new unit tests
  expected or written beyond the 2 new guard scripts, consistent with `spec_waived` in plan.md.

## Unresolved Questions

- Is the visual bleed from H1 actually visible in real browsers, or does paint order happen to
  mask it? I reasoned through the box model and confirmed the numbers via compiled CSS, but did
  not have a way to render/screenshot in this environment — worth a 10-second manual check
  either way since the fix is trivial regardless of the answer.
- Should `/j/:slug` get the same `:not()`-based structural backstop as `/t/:token` (M1), or is
  the team comfortable with route-string-only defense there given it's a lower-stakes page (no
  grading happens on `/j/:slug`)?

**Status:** DONE_WITH_CONCERNS
