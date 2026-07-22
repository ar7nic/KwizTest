# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Playwright + TypeScript + [Stagehand](https://github.com/browserbase/stagehand) monitor for a
registration sign-up quiz on **stage**. It walks the quiz end-to-end and books a trial lesson —
completing it creates **real stage entities**, which teardown then cancels.

The quiz **changes constantly and runs several A/B tests at once** (step count, order, texts and
screens differ per user and week to week). Nothing assumes a static quiz: steps are matched by a
`data-step-name` **marker, not by position**, and unknown/changed screens are handled by an AI
fallback. The start URL is `BASE_URL` (from `.env`) + the start route in `config/monitor.config.ts`.

## Commands

```bash
npm run typecheck        # tsc --noEmit — the fast gate; run after every change
npm test                 # run the monitor spec (hits the LIVE site, creates real entities)
npx playwright test --grep @book   # single tagged run: real booking + auto-cancel in teardown
npm run test:list        # collect specs without running (config sanity)
npm run codegen          # Playwright codegen on the quiz start URL (manual Phase-2 walk)
npm run allure:generate  # build allure-report/ from allure-results/ (needs Java on PATH)
npm run allure:serve     # generate + open the Allure report
```

- **Never pass `--reporter=` on the CLI** — it disables Allure, which drops step attachments AND
  the cleanup/cancel evidence (this once hid a 401 that leaked a booked lesson). Let the config's
  reporter run.
- `npm test` and `@book` runs create a real lesson and cancel it in teardown. If cleanup fails the
  entity **leaks** on stage — always confirm cleanup returned 200 (in `allure-results/*.json`).
- `allure-commandline` is a Java app; `allure generate` needs a JRE (present on `ubuntu-latest`).

## Architecture

Layered convention from the vendored `playwright-best-practices` skill — **each layer only calls
the layer below**, and the layers are wired by an auto-DI container:

- `tests/` — specs only. Import `test`/`expect` from `fixtures/`, **never** `@playwright/test`.
- `assistants/` — multi-step flows (`QuizAssistant`). Public methods are `@step`-decorated.
- `asserts/` — verification helpers; the only layer besides the framework that touches `expect`.
- `pages/` — **locators only** (extend `BasePage`, set `PAGE_NAME`, declare via `this.el(...)`).
- `utils/` — `Element` (wraps a Locator; every action auto-logs a `test.step`), `ElementFactory`,
  `BasePage`, and the `@step` decorator.
- `config/`, `helpers/`, `api/`, `ai/`, `fixtures/`, `step-handlers/` — see below.

**Auto-DI container** (`fixtures/index.ts`): each barrel (`pages`/`components`/`asserts`/
`assistants` `index.ts`) exports a map of `key: Class`; every class is `new (page: Page)`. Adding a
class to a barrel **auto-creates a fixture** keyed by that name — no manual wiring. On top sit the
auto-fixtures `observer`, `cleanup`, and `testUser`.

**Recognition-driven walk** (`step-handlers/` + `assistants/QuizAssistant.ts`): the walk loop reads
the visible step's `data-step-name`, looks up its handler, runs it, then waits for that step to
unmount. A handler = a cheap `recognize(quiz)` + a deterministic `act(quiz, user)`. If none match or
an action fails → `selfHeal`: prefer the Stagehand AI, else pick a random valid answer — the walk
always keeps moving and never auto-clicks booking/nav. Every self-heal is logged + screenshotted.

**Locators live ONLY in `pages/QuizPage.ts`.** `QuizPage` is the single home for every quiz
selector: recognition helpers return raw `Locator`s/primitives (`stepContainer`, `isStepVisible`,
`currentStepName`, `waitForStepHidden`, `isBookingVisible`, `answerButtons`); interaction helpers
return labelled `Element`s (`stepButton`, `stepTextbox`, `stepTelInput`, `stepEmailInput`,
`bookingButton`, …). `step-handlers` and `QuizAssistant` build all selectors through it — do not
reintroduce `getByRole`/`locator(...)` outside `pages/` (the `ai/` Stagehand layer is exempt, since
those selectors are AI-generated at runtime).

**Three observation layers:**
1. `fixtures/observer.fixture.ts` (auto) — fails the test on any console/`pageerror` not matching
   `CONSOLE_ERROR_ALLOWLIST`; captures the lesson/account responses **by URL pattern, not by step**.
2. `step-handlers/` — the recognition-driven walk above.
3. `asserts/BookingAsserts.ts` — proves success from the intercepted create calls (both 2xx, ids
   present, lesson bound to the user, future date). No extra `GET` needed.

**AI self-heal (`ai/stagehand.ts`)** shares ONE browser with the test over CDP: Playwright launches
Chromium with `--remote-debugging-port` (`CDP_PORT`, default 9222) and Stagehand attaches via
`cdpUrl`. Hence the suite is `workers: 1` + `fullyParallel: false` (shared port + serial real
bookings). Model is `anthropic/claude-sonnet-4-5` — **not** `claude-sonnet-5`, which double-encodes
`observe` output and fails its schema. Enabled only when `ANTHROPIC_API_KEY` is set; otherwise
self-heal is the random-answer heuristic. The `.stagehand-cache/` action cache is warm-but-disposable
and never committed.

**Config & data:** `config/env.ts` is the single `process.env` gateway. `config/monitor.config.ts`
holds tunables + explicit TODO hooks and composes URLs from `env.BASE_URL` + relative `PATHS`
(the origin lives in one place). `helpers/` is split by type: `data.ts` (`TestUser`/`createTestUser`)
vs `randomizers.ts` (`randomPhone`/`randomEmail`/`randomPick`). Slot cleanup replays the captured
`Authorization` header — `page.request` carries cookies but NOT the SPA bearer token.

## Hard rules & gotchas

- **Never invent** quiz-step locators, endpoints, selectors, or payloads. Unknowns stay as
  `null`/TODO hooks in `config/monitor.config.ts` so they fail loud rather than guess.
- Decorators are **standard/TC39** (Playwright's transpiler) → `tsconfig` has
  `experimentalDecorators` OFF. Env is TS 7, `moduleResolution: nodenext`, `type: commonjs`.
- **Step style is intentional and split by layer** — `assistants/` use the `@step` decorator;
  `asserts/` use manual `test.step('ASSERT …')` (dynamic titles). Do not unify them.
- Allure uses **`detail: true`** on purpose — do not revert.
- Phone step (intl-tel-input): the widget validates against the SELECTED country, and the geo
  default varies by runner (Ukraine locally, **US on CI** → any `+380` number reads as invalid).
  So the handler must (1) force Ukraine via the country dropdown (`stepCountryButton` →
  `countryOption('ua')`; the dropdown renders OUTSIDE the step container, so options are
  page-wide), then (2) type only the NATIONAL digits key-by-key (`pressSequentially`) — the
  widget owns `+380`. The phone `code` must be an **assigned** UA mobile prefix (libphonenumber
  rejects unassigned ones → submit stays disabled); see `UA_MOBILE_CODES` in `randomizers.ts`.
- Exit-intent popup: a `popup-leaving-page` modal (inside `.ui-modal__content`) intermittently
  overlays ANY step. It has no `data-step-name`, so it's dismissed in the walk loop (and at the
  start of `book()`), **before** `isBookingPage()` — because `isVisible()` ignores occlusion, an
  un-dismissed modal makes booking read as "visible" while covering the button, so the click times
  out. Close via the X (`leavingModalClose`), never its "Завершити бронювання" CTA.
- Booking lives on the `lesson-time-select` step (day/time slots + a real `<button>` "Забронювати
  урок"); `isBookingVisible()`/`bookingButton()` match it by button role. The walk stops there
  without needing a `lesson-time-select` handler.
- Keep comments sparse: class/module headers and genuinely non-obvious logic only — not a comment
  on every variable.

## CI

`.github/workflows/monitor.yml` is the only workflow: **manual `workflow_dispatch` only**. It runs
the live monitor, then generates the Allure report (carrying history from the previously published
report) and publishes it to the **`gh-pages`** branch (`peaceiris/actions-gh-pages`, needs
`contents: write` + a one-time repo Pages setting). Skills are **not vendored** — `skills-lock.json`
is committed; `.agents/skills/` and `.claude/` local artifacts are gitignored.
