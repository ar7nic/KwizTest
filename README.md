# KwizTest — registration-quiz monitor

Playwright + TypeScript + [Stagehand](https://github.com/browserbase/stagehand) monitor for a
registration sign-up quiz on **stage**. The quiz drives a user through account creation and
booking a trial lesson; completing it creates **real** stage entities (teardown cancels them).

> The quiz **changes constantly** and runs **several A/B tests at once** — step count, order,
> texts and set of screens differ between users and week to week. Nothing here assumes the quiz
> is static: steps are matched by a **marker** (`data-step-name`), not by position, and unknown
> screens are handled by an AI fallback.

**Golden rule:** never invent step locators, endpoints, selectors, or payloads. Anything unknown
stays an explicit `null`/TODO hook in `config/monitor.config.ts` so it fails loud rather than guesses.

## Contents

- [Getting started](#getting-started)
- [Running locally](#running-locally)
- [Running on CI](#running-on-ci)
- [Architecture — three layers](#architecture--three-layers)
- [Slot cleanup](#slot-cleanup)
- [AI self-heal (Stagehand)](#ai-self-heal-stagehand)
- [Reading the self-heal log](#reading-the-self-heal-log--classifying-steps)
- [Locators live only in `pages/`](#locators-live-only-in-pages)
- [Config hooks / open decisions](#config-hooks--open-decisions)
- [A/B-metric protection](#ab-metric-protection)
- [Project layout](#project-layout)

---

## Getting started

```bash
npm install
cp .env.example .env      # then set BASE_URL (the stage origin); ANTHROPIC_API_KEY is optional
npx playwright install --with-deps chromium
npm run typecheck
```

`BASE_URL` is **required** and lives only in `.env` (CI reads it from a repo variable — see
[Running on CI](#running-on-ci)). The start URL is composed from `BASE_URL` + the start route
(`PATHS.START` in `config/monitor.config.ts`); override the whole URL with `START_URL` if needed.
Secrets never go in code — only `.env` / CI secrets.

Decorators are **standard/TC39** (Playwright's transpiler) → `tsconfig` has `experimentalDecorators`
OFF.

### Scripts

| Script | Purpose |
|--------|---------|
| `npm run typecheck` | `tsc --noEmit` — the fast gate. |
| `npm test` | Run the monitor. Do **not** pass `--reporter=` (disables Allure + drops cleanup evidence). |
| `npx playwright test --grep @book` | Single tagged run: real booking + auto-cancel in teardown. |
| `npm run test:list` | Collect specs without running (config sanity). |
| `npm run codegen` | Playwright codegen on the start URL from `.env` (manual walk / recapture). |
| `npm run allure:serve` | Generate + open the Allure report (needs Java on PATH). |
| `npm run clean` | Delete generated artifacts/reports (`test-results/`, `allure-results/`, `allure-report/`, `playwright-report/`, `blob-report/`). |

---

## Running locally

```bash
npm test                            # full monitor — LIVE site, creates real entities
npx playwright test --grep @book    # just the booking spec
```

Each run walks the live quiz, books a **real** trial lesson, and cancels it in teardown. Notes:

- **Do not pass `--reporter=`** — it disables Allure, which drops the step attachments and the
  cleanup/cancel evidence.
- Confirm cleanup returned **200** in `allure-results/*.json` — a failed cancel **leaks** the slot.
- The suite is single-worker (`workers: 1`) because Stagehand shares the test's browser over CDP and
  real bookings must stay serial.
- `npm run allure:serve` opens the report (needs Java — the Allure 2 CLI is a Java app).

---

## Running on CI

CI is a single workflow, **`.github/workflows/monitor.yml`**, that runs the live monitor and
publishes the Allure report. It is **manual-only** (`workflow_dispatch`) — it is not a PR gate and
never runs on push/schedule, because it creates real stage entities.

**Trigger it:** GitHub → **Actions** → **Quiz monitor** → **Run workflow**.

**One-time repo configuration** (Settings → Secrets and variables → Actions):

| Type | Name | Value | Required |
|------|------|-------|----------|
| Variable | `BASE_URL` | the stage origin, e.g. `https://<stage-host>` | **yes** |
| Secret | `ANTHROPIC_API_KEY` | Anthropic key for AI self-heal | no (falls back to random) |

Two more one-time settings so the report can publish to **`gh-pages`**:

1. **Settings → Actions → General → Workflow permissions → Read and write permissions** (lets the
   run push to `gh-pages`).
2. After the first successful run, **Settings → Pages → Source = Deploy from a branch → `gh-pages` /
   `(root)`**. The report is then served at `https://<owner>.github.io/<repo>/`.

`GITHUB_TOKEN` is provided automatically — do not add it.

**What a run does:**
1. `npm ci` + `npx playwright install` + a pinned JDK (for the Allure CLI).
2. `npm test` — walks the live quiz, books + cancels a real lesson.
3. Uploads `allure-results` as an artifact (30-day retention).
4. Generates the Allure report (carrying trend history from the previously published `gh-pages`
   report — the first run has none and skips this cleanly) and publishes it to `gh-pages`.
5. On failure, uploads a debug bundle (traces, screenshots, videos, Stagehand cache).

---

## Architecture — three layers

**Layer 1 — background observation** (`fixtures/observer.fixture.ts`).
A **test-scoped auto-fixture** that subscribes fresh, per test, to:
- `console` errors + `pageerror` — the test **fails on any JS error** that matches **none** of the
  `CONSOLE_ERROR_ALLOWLIST` patterns (third-party noise — analytics, chat, ads — is ignored).
- **network** — captures the account (`PATCH /api/v1/users/{id}`) and lesson-create
  (`POST /api/v1/lessons`) responses **by URL pattern, not by step**, so the capture fires whenever
  the request goes. Feeds Layer 3 and cleanup.

**Layer 2 — walking unknown steps** (`step-handlers/` + `assistants/QuizAssistant.ts`).
**Deterministic-first, AI-as-fallback**, driven by **recognition, not position**:
1. Every step is a handler = a cheap deterministic **recognizer** (by `data-step-name`, fallback
   role + accessible name) + a deterministic **action**. All selectors come from `pages/QuizPage.ts`.
2. On each screen the walk loop reads the visible step's marker, runs its handler, then waits for
   that step to unmount.
3. If none match **or** the handler's action fails (the step changed) → **self-heal**. It fires
   both when a known step **changed** and when a **brand-new** step appears. Self-heal prefers the
   **Stagehand AI** (`observe` → cache → `act`, a *sensible* choice) and falls back to a **random**
   valid answer if the AI is unavailable (no `ANTHROPIC_API_KEY`) or errors — so the walk always
   keeps moving, and never auto-clicks a booking/nav button.
4. Every self-heal is **logged** (console `[quiz] self-heal …` + Allure annotation with
   before/after screenshots) and tagged with the reason (`changed` / `new`) and `via ai|random`.
5. The loop stops on reaching booking, on being stuck (top counter not advancing for N iterations),
   or at `MAX_STEPS`.

**Layer 3 — end-state via intercepting both create calls** (`asserts/BookingAsserts.ts`).
The most reliable proof is watching the create calls themselves: assert both responses are 2xx,
`userId` and `lessonId` are non-empty, the lesson is bound to the created user, and the lesson date
is sensible (in the future). Key fields of both responses are attached to Allure (no sensitive
data). No separate `GET /users/{id}` is needed.

---

## Slot cleanup

Completing the quiz books a **real** slot, so teardown cancels it (`fixtures/cleanup.fixture.ts`):
- `lessonId` comes from the captured `POST /api/v1/lessons` response.
- Cancellation is `PATCH /api/v1/lessons/{lessonId}` with the captured lesson `data`
  (`attributes.state = -1`, `canceled-reason = 21`, JSON:API content-type).
- **Auth:** `page.request` carries cookies but **not** the SPA bearer token → the observer captures
  the `Authorization` header from the authenticated booking request and the cancel replays it
  (a plain `page.request` cancel gets 401).
- Runs **regardless of test outcome** (even a failure after booking must free the slot). If no
  lesson was created, there is nothing to clean.
- **Best-effort but visible** — a failed cancellation does not fail the test but is logged to Allure
  and annotated (leaked slots accumulate). Confirm cleanup returned 200 in `allure-results/*.json`.

---

## AI self-heal (Stagehand)

Self-heal uses **Stagehand v3** (`ai/stagehand.ts`) driving the **same browser** as the test:

- **Shared browser via CDP.** Playwright launches Chromium with `--remote-debugging-port`
  (`playwright.config.ts` → `launchOptions`, port `CDP_PORT`, default `9222`). Stagehand attaches to
  that browser (`localBrowserLaunchOptions.cdpUrl`, resolved from `/json/version`) so
  `observe`/`act` operate on the test's live page — not a second browser. The suite runs
  **single-worker** (`workers: 1`, `fullyParallel: false`) so the port and real bookings stay serial.
- **Model.** Anthropic `claude-sonnet-4-5`, key from `ANTHROPIC_API_KEY`. No Browserbase
  (`env: 'LOCAL'`). *(Note: `claude-sonnet-5` double-encodes Stagehand's `observe` output and fails
  its schema — hence 4.5.)*
- **Flow.** On self-heal: `observe(instruction, { page })` → cache the chosen action JSON
  (`ai/actionCache.ts`) → `act(action, { page })`. A cached action replays with no model call and
  self-heals (re-observes) on a miss. If the AI errors or `ANTHROPIC_API_KEY` is unset, it falls
  back to a random valid answer.
- **Enable:** set `ANTHROPIC_API_KEY` in `.env`. Without it, self-heal is the random-answer heuristic.

---

## Reading the self-heal log & classifying steps

Each AI-fallback (self-heal) event is logged with **which** step and **why** (`changed` vs `new`).
Use that log to classify steps **by hand** — the code does not decide this:
- steps that almost never self-heal → genuinely **stable** (a committed cache entry is fine);
- steps that self-heal often → **mutable** (keep them on the AI fallback; do not commit a cache).

The action cache (`.stagehand-cache/`, `ai/actionCache.ts`) is **warm-but-disposable** and **never
committed** — it changes constantly as the quiz mutates. In CI it is restored/saved via
`actions/cache` (fresh key per run + prefix `restore-keys`).

---

## Locators live only in `pages/`

`pages/QuizPage.ts` is the single home for every quiz selector. Recognition helpers return raw
`Locator`s/primitives (`stepContainer`, `isStepVisible`, `currentStepName`, `waitForStepHidden`,
`isBookingVisible`, `answerButtons`); interaction helpers return labelled `Element`s (`stepButton`,
`stepTextbox`, `stepTelInput`, `stepEmailInput`, `bookingButton`, …). `step-handlers/` and
`QuizAssistant` build all selectors through it — do not reintroduce `getByRole`/`locator(...)`
outside `pages/`. The `ai/` Stagehand layer is exempt (its selectors are AI-generated at runtime).

---

## Config hooks / open decisions

Explicit hooks in `config/monitor.config.ts`, unset/disabled until confirmed — never guessed:

| Hook | Where | What is needed |
|------|-------|----------------|
| A/B variant pin | `AB_VARIANT_PIN` (`enabled: false`) | Mechanism to force a variant (URL param / cookie / flag override). |
| `data-step-name` fallback | `RECOGNIZER` | Where the marker is ever absent, the agreed role+name fallback. |

---

## A/B-metric protection

Every test account is **recognizable** so its traffic can be excluded from A/B metrics: a **unique**
email per run with the fixed marker `ar7test` — `ar7test+<unique-suffix>@test.com` (see
`helpers/randomizers.ts`). The phone is a fake, unassigned Ukrainian mobile number so it never
reaches a real subscriber. Both the marker and the email domain are fixed in code (the funnel
accepts any domain, so no config is needed).

---

## Project layout

```
utils/          Element wrapper (auto-logs steps), ElementFactory, BasePage, @step decorator
pages/          locators only — QuizPage (single home for quiz selectors)
components/     reusable UI blocks (none yet)
assistants/     multi-step flows (@step) — QuizAssistant, BaseAssistant
asserts/        verification helpers (ASSERT …) — CommonAsserts, BookingAsserts
step-handlers/  recognizer + action per step, keyed by data-step-name + registry
ai/             Stagehand LOCAL wrapper + file action cache
api/            LessonsClient (cancel PATCH)
config/         env, testData, monitor.config (BASE_URL + PATHS, tunables, config hooks)
helpers/        data.ts (TestUser factory) + randomizers.ts (phone/email/pick)
fixtures/       DI container + observer/data/cleanup + composed test/expect
tests/          specs — quiz-booking.spec.ts (@book)
scripts/        codegen.cjs (env-driven Playwright codegen launcher)
.github/workflows/  monitor.yml (agentic; manual-only, publishes Allure to gh-pages)
```

Conventions (from the bundled `playwright-best-practices` skill): import `test`/`expect` from
`fixtures/` (never `@playwright/test`); pages hold locators only; flows in `assistants/`
(`@step`-decorated); verification in `asserts/` (manual `test.step('ASSERT …')`); never call raw
Playwright locators in tests/pages/handlers. Allure uses **`detail: true`** — a deliberate project
deviation; do not revert it.
