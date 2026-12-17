# ts-fsrs v6 + Deno Edge + mobile text-selection capture

Date 2026-12-16. Method: npm tarball ts-fsrs@6.0.1 (CHANGELOG, package.json), official docs (open-spaced-repetition.github.io/ts-fsrs), ran code under Deno 2.9.7 (`npm:ts-fsrs@6`). Part 4 (mobile selection) = from MDN/WebKit knowledge, NOT run on real devices this session.

Sources: https://github.com/open-spaced-repetition/ts-fsrs , https://open-spaced-repetition.github.io/ts-fsrs/guide/quick-start.md , .../guide/migration.md , .../guide/scheduler/default-scheduler.md , https://developer.mozilla.org/en-US/docs/Web/API/Document/selectionchange_event

## TL;DR / call
1. Use **ts-fsrs@6 with `DefaultScheduler({ version: 'FSRS-6' })`** (new API, not deprecated). NOT default FSRS-7 (needs 34 weights, extra `stabilityFast` column, no benefit for tiny app). Pin exact `6.0.1` (v6 is brand-new, major w/ many breaks).
2. Runs in Deno Edge as-is: `import { DefaultScheduler, Rating } from "npm:ts-fsrs@6.0.1"`. Verified.
3. Persist: 11 fields (see §3). Rebuild card = map row -> object with `new Date()`.
4. Selection: `selectionchange` (debounced) + container check, **fixed bottom bar**, capture text into state on selectionchange (not on tap).

## 1. API (v6.0.1)

Two APIs coexist:
- NEW `DefaultScheduler` (async factory, camelCase, `{card, revlog}`), recommended.
- LEGACY `fsrs()` / `createEmptyCard` / `f.repeat` / `f.next` — still works (FSRS-6), but marked `@deprecated`. Snake_case fields incl. `learning_steps`, `due`, `last_review`. Verified working in Deno. Fine for a stop-gap but will rot; skip.

### New API (verified in Deno)
```ts
import { DefaultScheduler, Rating } from "npm:ts-fsrs@6.0.1";

const scheduler = await DefaultScheduler({ version: "FSRS-6" }); // async! create once per cold start
const now = new Date();

// empty card
const card = scheduler.newCard({ cardId: crypto.randomUUID(), now }); // cardId = db row id is fine

// 4 outcomes for button labels. preview(...) returns object; .map(fn) iterates the 4 grades
const labels = scheduler.preview({ card, now }).map((r) => ({
  grade: r.grade,                  // 1 Again, 2 Hard, 3 Good, 4 Easy
  dueAt: r.card.dueAt,             // Date
  state: r.card.state,
}));
// new card: Again +1m, Hard +4.5m, Good +10m, Easy +8d (all state Learning except Easy -> Review)

// apply a review
const { card: next, revlog } = scheduler.review({ card, grade: Rating.Good, now });
```
- `Rating`: Again=1 Hard=2 Good=3 Easy=4 (Manual=0 exists; `Grade` type excludes it). In v6 `Rating`/`State` are frozen const objects, not enums: `Rating[3]` reverse lookup no longer works.
- `State`: New=0 Learning=1 Review=2 Relearning=3.
- Interval label formatting = my own helper: diff `dueAt - now` -> "10m", "8d". ts-fsrs doesn't ship formatter in new API.

### Card fields (new API, FSRS-6) — persist ALL
| field | type | note |
|---|---|---|
| cardId | string | stable id; used for fuzz seed (`cardId+reps`) -> use row uuid |
| dueAt | Date | |
| stability | number | |
| difficulty | number | |
| state | 0-3 | |
| scheduleStatus | string | 'new'/'learning'/... (also 'suspended' w/ leech middleware, opt-in). Docs say persist it |
| lastReviewAt | Date\|null | |
| reps | int | |
| lapses | int | |
| scheduledDays | int | |
| learningStep | int | index in learning steps |
| (stabilityFast) | number | FSRS-7 ONLY; absent on FSRS-6 |

`elapsed_days` REMOVED on Card and ReviewLog in v6 (don't add column). `scheduleStatus` is derivable-ish from state but persist anyway (docs: "persist scheduleStatus and retain stable cardId").

### v5 -> v6 breaking (relevant subset; we start fresh so mostly FYI)
- Node >=24 engine field (npm warns; irrelevant on Deno/Vite client).
- Card: removed `elapsed_days`; new API renames `due->dueAt`, `last_review->lastReviewAt`, `learning_steps->learningStep` (number, not array), `scheduled_days->scheduledDays`, log -> `revlog`.
- Removed `afterHandler`, Date.prototype extensions, `fixDate/fixState/fixRating`, Alea RNG (fuzz sequence changed), `FSRSAlgorithm` root export. Rating/State enums -> const objects.
- Default model for `DefaultScheduler` is FSRS-7 (!), legacy `fsrs()` stays FSRS-6.
- Docs: https://open-spaced-repetition.github.io/ts-fsrs/guide/migration.md

### Defaults (DefaultScheduler) / fine for small app?
- desiredRetention 0.9, enableFuzz false, enableShortTerm true, learningSteps ['1m','10m'], relearningSteps ['10m'], maximumInterval 36500.
- Legacy `fsrs()` defaults: request_retention 0.9, fuzz false, steps same (verified).
- Verdict: defaults fine. Consider `desiredRetention: 0.9` keep; `enableFuzz: false` fine (small deck; fuzz only avoids clumping). Vocabulary app for self-study: if sub-day steps annoy, `enableShortTerm:false` — but then new card Good = ~days; keep default. No custom weights/optimizer needed (needs review history ~1000s of reviews).
- Always same config in every Edge Function call (scheduler config is not persisted); put in one shared module.

## 2. Deno / Edge
- Verified: `deno run -A` with `npm:ts-fsrs@6` works on Deno 2.9.7 (resolves transitive `@open-spaced-repetition/srs-kit@1.0.1`). Pure JS, no Node APIs; package is `"type":"module"` with ESM `.mjs` export (+cjs). `engines node>=24` ignored by Deno.
- Recommended: `import { DefaultScheduler, Rating } from "npm:ts-fsrs@6.0.1";` (exact pin; or put in `deno.json` imports map: `"ts-fsrs": "npm:ts-fsrs@6.0.1"`).
- Not verified: actual Supabase Edge Runtime (deploy) — it is Deno-compatible with npm: specifiers, local `supabase functions serve` is a 1-min check. Cold start: `await DefaultScheduler()` is async -> init at module top-level with top-level await, or lazy singleton.
- Gotcha: `review()` throws `SRSSchemaError: Expected card object` if you pass card positionally (`review(card, grade, now)` is legacy-style). New API takes object args: `review({ card, grade, now })`, `preview({ card, now })`. Cards must have real `Date` objects after DB deserialization, else schema error.
- Gotcha: server `now` is the truth (don't accept client time) — consistent with project NEVER-trust-client spirit.

## 3. Postgres persistence
```sql
-- one row per saved word (card state inline)
due_at          timestamptz not null default now(),
stability       double precision not null default 0,
difficulty      double precision not null default 0,
state           smallint not null default 0 check (state between 0 and 3),
schedule_status text not null default 'new',   -- or skip, derive; docs say persist
last_review_at  timestamptz,
reps            integer not null default 0,
lapses          integer not null default 0,
scheduled_days  integer not null default 0,
learning_step   smallint not null default 0
-- card id = row's uuid pk
create index on vocab_cards (student_id, due_at);   -- due queue: where student_id=$1 and due_at<=now()
```
- Optional `review_logs` table (card_id, grade smallint, reviewed_at, + prior state) — YAGNI unless want stats / rollback / future optimizer. If cheap: store `revlog` JSON as jsonb on insert. Recommend SKIP v1, add later; losing log = lose ability to re-fit weights (low value for few users).
- NEW cards: createdOnly with state=0, due_at=now -> immediately "due". Separate "new per day" cap is app logic (ts-fsrs has none).

Rebuild (supabase-js returns timestamptz as ISO strings, numerics as JS numbers; `double precision` OK, avoid `numeric` which may come as string):
```ts
const toCard = (r: Row) => ({
  cardId: r.id,
  dueAt: new Date(r.due_at),
  stability: r.stability, difficulty: r.difficulty,
  state: r.state, scheduleStatus: r.schedule_status,
  lastReviewAt: r.last_review_at ? new Date(r.last_review_at) : null,
  reps: r.reps, lapses: r.lapses,
  scheduledDays: r.scheduled_days, learningStep: r.learning_step,
});
// write back: { due_at: next.dueAt.toISOString(), last_review_at: next.lastReviewAt?.toISOString() ?? null, ... }
```
Review flow in one Edge Function: read row (owned by identityToken student, per NEVER #7) -> review -> update row (optimistic: `where id=$1 and reps=$old` to stop double-submit) -> return next preview labels.

## 4. Mobile text selection capture (not run on devices; MDN/WebKit knowledge)

Detect:
- `document.addEventListener('selectionchange', ...)` is the only reliable cross-platform signal. `pointerup`/`touchend` do NOT fire reliably after long-press selection / handle drag on iOS & Android (native handles drag outside touch stream); also on desktop mouse use mouseup. `selectionchange` fires on `document` only (not elements) on all current browsers (Safari + Chrome Android OK; iOS since long ago). Fires many times while dragging handles -> **debounce ~150-250ms**.
- Handler:
```ts
const sel = document.getSelection();
if (!sel || sel.isCollapsed || sel.rangeCount === 0) return clear();
const range = sel.getRangeAt(0);
if (!container.contains(range.commonAncestorContainer)) return clear(); // ignore selections outside the passage
const text = sel.toString().trim();
if (!text || text.length > 60 || text.split(/\s+/).length > 4) return clear(); // word/short phrase only
```
- Surrounding sentence: expand range to the containing block text node and cut by sentence punctuation.
```ts
const block = (range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer as Element)!.closest("p,li,div,td");
const full = block.textContent!;
// offset of selection in block: build pre-range
const pre = document.createRange(); pre.selectNodeContents(block); pre.setEnd(range.startContainer, range.startOffset);
const start = pre.toString().length, end = start + sel.toString().length;
const s = Math.max(full.lastIndexOf(". ", start), full.lastIndexOf("? ", start), full.lastIndexOf("! ", start)) + 2; // -1+2=1 → clamp ≥0
const e = (/[.!?](\s|$)/.exec(full.slice(end))?.index ?? full.length - end) + end + 1;
const sentence = full.slice(Math.max(0, s), e).trim();
```
  (or `Intl.Segmenter('en',{granularity:'sentence'})` over `full`, pick segment containing `start` — cleaner, supported iOS 16.4+/Chrome 87+; prefer it, fall back to regex.) Use `Selection.toString()` (not `range.toString()`; both fine). Selection may span passage `<span>`s/line-breaks: normalize whitespace `.replace(/\s+/g,' ')`.
- Also trim punctuation `.,;:!?"()` around the word; lowercase-lemma is app-level (not needed v1).

UI vs native menu:
- iOS shows callout (Copy/Look Up/Share) above selection; Android shows floating action toolbar above (or below) selection. A floating popover near the selection WILL clash/overlap. -> **Fixed bottom bar** ("Lưu 'word'" button) appearing when valid selection exists; sits in thumb zone, doesn't overlap native toolbar. Add `padding-bottom: env(safe-area-inset-bottom)`; don't put it where iOS keyboard n/a (no input).
- Pitfall 1: tapping a button clears selection (focus change / collapse) before `click` -> by then `getSelection()` empty. Fix: **cache text+sentence in React state/ref on selectionchange**; button reads cached value, never re-reads selection on click. Also `onPointerDown={e => e.preventDefault()}` on bar (keeps selection on desktop/Android; iOS Safari often still collapses — caching makes it moot). Also `user-select: none` on the bar so tapping it doesn't alter selection.
- Pitfall 2: iOS `selectionchange` with debounce -> bar flickers while dragging handles; debounce + only show after stable. When user taps elsewhere -> collapsed -> hide bar (fine). After save: `sel.removeAllRanges()` to dismiss native handles.
- Pitfall 3: don't `preventDefault` on `touchstart/contextmenu` inside passage or `user-select:none` on it (kills selection); also `-webkit-touch-callout` leave default. Don't re-render passage text on every state change (re-render of selected text nodes drops selection in React when keys change) -> memoize passage component (React.memo) so bar state updates don't touch it. IMPORTANT for this repo: bar state lives outside passage subtree.
- Pitfall 4: double-tap word selection on iOS selects trailing space sometimes -> trim. Android Chrome long-press selects word + shows toolbar; works identically.
- Pitfall 5: iOS Safari may fire `selectionchange` with `isCollapsed=false` but empty string for image selections -> check text non-empty.
- Alternative: custom tap-to-select word (tap on word span -> mark). More reliable & no native menu clash, but costs per-word spans on 7-part passages; reject for v1 (YAGNI), keep native selection.
- Accessibility/Bar must be `aria-live=polite`.

## Trade-off matrix (ts-fsrs API choice)
| opt | maint | risk | fit |
|---|---|---|---|
| A new `DefaultScheduler` FSRS-6 (rec.) | active API | v6 fresh (0.0.1 patch only), async init | good |
| B same, FSRS-7 default | newest model | 34 weights, extra column, can't migrate from 6 w/o history | overkill |
| C legacy `fsrs()`/`createEmptyCard` | deprecated, sync, simpler docs | removal in v7 | ok short-term; migration pain |
| D hand-rolled SM-2 | zero dep | worse scheduling | contradicts goal |
Rank: A > C > B > D. Switching model later (6->7) = requires review history -> argues for storing review log (jsonb) from day 1 IF you ever want FSRS-7. Decide: skip (YAGNI) unless cheap.

## Limits / not covered
- Supabase hosted Edge Runtime not tested (local Deno only).
- Mobile selection behaviors not tested on real iOS/Android; rely on spec/knowledge. Do a 30-min device spike before building UI.
- `preview().map` shape discovered by probing (not documented in what I read); check d.ts when coding.
- ts-fsrs v6 is days old (6.0.0 -> 6.0.1): expect patch churn; pin exact.
- Did not benchmark bundle size (client-side not needed: scheduling stays in Edge Function -> keeps ts-fsrs out of student bundle; but preview labels need server roundtrip or return in review/response — recommended: server returns 4 labels with each card).

## Unresolved Qs
- Client-side preview labels vs server-returned? (rec. server; avoids bundling ts-fsrs, fits "no client trust")
- Store revlog? (rec. skip v1)
- New cards/day cap + max reviews/day policy?
- `scheduleStatus` column: persist or derive from state?

**Status:** DONE_WITH_CONCERNS
**Summary:** Use ts-fsrs 6.0.1 `DefaultScheduler({version:'FSRS-6'})` in Edge Function (verified in Deno), persist 10 columns + id, use selectionchange + cached text + fixed bottom bar.
**Concerns/Blockers:** Mobile selection section is unverified on real devices; hosted Supabase runtime untested; `ts-fsrs` v6 is brand-new.
