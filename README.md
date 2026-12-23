# Examinate

A TOEIC practice platform built for one teacher and their private class. The teacher manages a bank of
full-length tests (200 questions with listening audio). Students practise at home **without creating
accounts**, take full timed tests or single parts, review answers and transcripts, and train their
listening with dictation exercises.

> UI language: Vietnamese · Status: deployed for a single private class (closed roster, not public)

**Stack:** React 18 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui · Supabase (Postgres, RLS, Deno Edge
Functions) · Backblaze B2 (S3 API) · TanStack Query · Recharts · Vercel

---

## Features

**For students**
- One-time identification by full name against the class roster; no password, no sign-up.
- Home dashboard: progress stats, "continue where you left off", exam shelves grouped by tag.
- Practice hub with tag filter, search and pagination.
- **Full test**: 200 questions under a hard 120-minute countdown, scored on the official 10–990 scale.
- **Part practice**: any single part, untimed or with a 15/30/45/60-minute preset.
- Results broken down by part (correct / wrong / skipped), score trend chart, full attempt history.
- Answers, explanations and listening transcripts available for review.
- **Dictation**: fill-in-the-blank listening exercises built from each conversation, with saved history.
- **Vocabulary notebook**: select a word on any review screen to save it with its sentence, group words into
  decks, and review them as flashcards scheduled by FSRS-6 on the server.
- Light and dark theme.

**For the teacher**
- Import a test from an Excel workbook plus a media folder, validated before anything is written.
- Edit any question, explanation, transcript, image, audio clip or dictation blank afterwards.
- Tag tests, hide or show them, manage the class roster.
- Per-student activity page with drill-down into every practice and dictation attempt.
- Practice dashboard charting the most-missed questions.
- Built-in tools: PDF page cutter, score-conversion table editor.

## Engineering highlights

### Security model without student accounts
- **The name is the credential.** It is matched exactly against the roster: lower-cased and
  whitespace-collapsed, but **Vietnamese diacritics are preserved** (no `unaccent`). Merging "Hoà" into
  "Hoa" would silently credit one student's work to another. Duplicate names are rejected, never guessed.
  The identification form never lists, suggests or autocompletes roster names.
- A successful match returns a reusable identity token. `studentId` is always derived from that token on
  the server, never read from a request body. Accessing another student's attempt returns a generic 403.
- **Name guessing is throttled.** Failed identifications are counted per client (keyed HMAC of the IP,
  kept 24 h) and globally. Past either cap every attempt gets HTTP 429, a correct name included.
  - Each attempt is recorded *before* it is counted, so a burst of parallel requests cannot slip under
    the cap together.
  - The per-client cap relies on `x-forwarded-for`, which a client can spoof, so the **global cap is the
    hard bound**.
  - Students who already hold a token never pass through this gate again.
- Question tables are **deny-all under Row Level Security**. Every read goes through an Edge Function
  gate (identity token + exam visibility flag). The `service_role` key exists only in Edge Function
  secrets.
- Audio and images live in a **private Backblaze B2 bucket**, reached through the S3 API. They are served
  through short-lived presigned URLs, all signed in one batch per session so the browser cache is not busted
  mid-test. Signing is a local HMAC, with no network round trip.
- Teacher uploads go straight to the bucket through presigned PUT URLs that pin the Content-Type, chosen by
  the server from a file-extension allowlist.
- Defence in depth:
  - a build-time Content-Security-Policy;
  - `noindex` plus `robots.txt`;
  - no public routes at all;
  - `gitleaks` as a pre-commit hook and over the full git history in CI.

### Exam engine
- The full-test timer is anchored to the attempt's **server-side start time**, so reloading the page never
  grants extra time. Listening and reading share one 120-minute clock.
- Listening audio is cut into **one file per question group** (54 per test, answer pauses included).
  The player:
  - chains the files after a single user gesture, which satisfies browser autoplay policy;
  - shows only the questions of the group being played;
  - preloads the next file.
- Scaled scores come from the **non-linear TOEIC conversion table**, not `correct × 5`.
- Each step of an attempt has its own URL (nested routes). Leaving an attempt in progress always goes
  through a confirmation dialog (`useBlocker`) or the browser's native `beforeunload` prompt.

### Content pipeline
- Tests are authored in Excel. Before an **all-or-nothing** import, the validator checks the TOEIC
  structural rules and reports every error with its Excel row number:
  - 200 questions in sequence;
  - question and group counts per part;
  - three options in Part 2;
  - audio only in Parts 1–4;
  - every referenced media file present.
- Two import paths share one parser and validator:
  - a web page, which measures audio duration with the browser's decoder;
  - a CLI, which uses `ffprobe`.
- Supporting tools:
  - a silence-detection audio cutter (ffmpeg) that splits a CD track into per-group files;
  - an in-browser PDF page cutter (pdf-lib).

### Dictation
- The teacher can mark blanks with `[word]`. Unmarked groups get blanks chosen **deterministically**: the
  random generator is seeded with an FNV-1a hash of the group id, and function words are skipped. Every
  student therefore sees the same exercise, and the edit page previews exactly that output.
- Each attempt stores a snapshot of the marked text, so later edits never rewrite a student's history.

### Guardrails enforced by code, not by convention
- TanStack Query is mounted only inside the teacher subtree. A bundle check (`verify:student-bundle`) fails
  if it ever reaches the student routes, where attempt state is plain session state by design.
- 40 TypeScript verification scripts and SQL invariant tests cover:
  - schema invariants and RLS policies;
  - the PostgREST 1000-row cap;
  - timer maths and score conversion;
  - import atomicity;
  - the student Edge Functions end to end.
- CI runs typecheck, lint, the offline verification suite and `gitleaks` on every push and pull request.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["React SPA (Vercel)"]
    S["Student routes<br/>/ · /practice · /dictation · /history · /vocab"]
    T["Teacher routes /teacher/*<br/>Supabase Auth + TanStack Query"]
  end
  subgraph Supabase
    EF["Edge Functions (Deno)<br/>16 functions"]
    DB[("Postgres<br/>RLS")]
  end
  ST[("Backblaze B2<br/>private bucket (S3 API)")]
  S -- identity token --> EF
  T -- JWT --> EF
  T -- RLS-scoped queries --> DB
  EF -- service role --> DB
  EF -- presigns URLs, deletes --> ST
  S -. presigned GET .-> ST
  T -. presigned PUT .-> ST
```

## Project structure

```
src/
  routes/          Route components: student pages and the /teacher subtree
  features/        Feature modules: home, practice, exam, result, dictation, teacher
  components/      Shared UI (shadcn/ui primitives, app shell)
  lib/             Supabase client, PDF cutter, utilities
supabase/
  migrations/      30 SQL migrations: schema, RLS policies, RPCs
  functions/       16 Deno Edge Functions + _shared helpers
  tests/           SQL invariant tests
  seed.sql         Local-only fixtures (teacher account, sample roster)
scripts/           Import / delete / audio-cut CLIs and the verification suite
templates/         Score-conversion CSV template
docs/              Deployment notes and development journal
plans/             Design plans and decision records
CLAUDE.md          Project invariants and security rules (Vietnamese)
```

## Getting started (local)

**Prerequisites:** Node.js 22, Docker (for the local Supabase stack), ffmpeg (audio tools and part of the
verification suite).

```bash
npm ci
cp .env.example .env

npm run db:start                 # local Supabase: applies migrations and supabase/seed.sql
npm run db:status                # copy the publishable key into VITE_SUPABASE_PUBLISHABLE_KEY in .env

npm run media:local-env          # writes supabase/functions/.env: local S3 credentials for media signing
npx supabase functions serve     # Edge Functions (keep running in a second terminal)
npm run dev                      # Vite dev server
```

- **Teacher login:** a local teacher account is created by `supabase/seed.sql` (local fixtures only).
- **Score conversion:** copy `templates/score-conversion-template.csv` to `seed/score-conversion.csv`, fill it
  in, then run `npm run seed:scores`. The table can also be edited at `/teacher/scores`.
- **Import a test:** `npm run gen:template` generates the Excel template; the web importer at
  `/teacher/exams/new` offers it for download too. Import through that page or the CLI:

  ```bash
  npm run import:exam -- path/to/test.xlsx --media path/to/media-folder
  ```

> Test content (workbooks, PDFs, audio, images) is never committed. `*.xlsx`, `*.pdf`, `*.mp3`, `seed/` and
> `exam-source/` are git-ignored.

## Environment variables

Each file covers a different trust boundary. Copy the `.example` next to it; the real files are git-ignored.

| File | Read by | Variables |
|---|---|---|
| `.env` | Vite dev server, deploy CLIs | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`, `VERCEL_ACCESS_TOKEN` |
| `.env.remote` | `dev:remote` / `build:remote` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_MEDIA_ORIGIN` |
| `.env.db-remote` | CLI scripts targeting the remote project | `SUPABASE_DB_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MEDIA_S3_*` |
| `supabase/functions/.env` | local Edge Functions (`functions serve`) | `MEDIA_S3_*`, written by `npm run media:local-env` |

Only `VITE_*` variables reach the browser bundle, and they hold public values only. Secrets
(`SUPABASE_SERVICE_ROLE_KEY`, `MEDIA_S3_SECRET_ACCESS_KEY`) never get a `VITE_` prefix. In production they
live only in Supabase Edge Function secrets.

## Quality checks

| Command | What it runs |
|---|---|
| `npm run typecheck` · `npm run lint` | TypeScript project build check, ESLint |
| `npm run verify:offline` | Verification suite that needs no database (runs in CI) |
| `npm run verify:all` | Full suite against the local stack (requires `functions serve`) |
| `npm run verify:all:remote` | SQL and lockdown checks against the remote project (requires `psql`) |

## Deployment

- **Frontend:** Vercel CLI (`vercel --prod`). The project is intentionally not git-connected, so there are
  no preview deployments.
- **Backend:** Supabase CLI, `supabase db push` for migrations and `supabase functions deploy` for
  functions.

Ordering and the remote checklist are in [`docs/deployment.md`](docs/deployment.md).

## Roadmap

- Delete the old Supabase Storage bucket once the move to Backblaze B2 has settled (kept as the rollback
  path for now).
- A bulk import workflow for large backlogs of tests.

## Content notice

This repository contains **no test content**. Tests are imported by the teacher from their own material.
They are served only to students identified against a closed roster, through short-lived signed URLs.
The app is private and non-commercial.
