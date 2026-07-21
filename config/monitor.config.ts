/**
 * Central home for monitor tunables and the explicit TODO hooks required by the
 * project brief. **No invented values** — anything unknown (endpoints, payloads,
 * variant-pin mechanism, test domain) is left `null`/unset with a TODO so it fails
 * loud rather than silently guessing.
 *
 * Keep this module pure (no browser access, no `expect`).
 */
import { env } from './env';

/**
 * Relative endpoint/route PATHS. The origin lives ONCE in `env.BASE_URL` (from `.env`);
 * absolute URLs below are composed from it, so there is a single place to change the
 * environment. Keep these relative — never re-embed the origin here.
 */
export const PATHS = {
  /** Quiz start route. */
  START: '/uk/app/sign-up/long/charlie/age-range',
  /** Lesson creation (the money-path booking call). */
  LESSONS: '/api/v1/lessons',
  /** Lesson cancellation target; `{id}` filled at runtime from the captured lessonId. */
  LESSON_BY_ID: '/api/v1/lessons/{id}',
  /** Account (user) finalization PATCH — response-match pattern. */
  USERS_PATTERN: String.raw`/api/v1/users/\d+$`,
} as const;

/** Default quiz start URL — `env.BASE_URL` + start route (full override via START_URL env). */
export const START_URL = env.START_URL ?? `${env.BASE_URL}${PATHS.START}`;

/**
 * Known backend endpoints (absolute), composed from `env.BASE_URL` + a relative path.
 * Attach network interception to these URL PATTERNS, never to a specific quiz step — the
 * capture must fire whenever the request goes.
 */
export const KNOWN_ENDPOINTS = {
  LESSON_CREATE: `${env.BASE_URL}${PATHS.LESSONS}`,
  LESSON_CANCEL: `${env.BASE_URL}${PATHS.LESSON_BY_ID}`,
} as const;

/**
 * Account (user) finalization endpoint — a **PATCH** to `/api/v1/users/{id}` on
 * "Забронювати урок": the funnel creates the user earlier, this call finalizes it and
 * returns `data.id` = userId. Kept as the response-match pattern (single source:
 * `PATHS.USERS_PATTERN`).
 */
export const ACCOUNT_UPDATE_URL_PATTERN = PATHS.USERS_PATTERN;

/**
 * Lesson cancellation body: the full lesson object with `state:-1` and `canceled-reason:21`.
 * Used by cleanup; kept here as the known-good shape (id/attributes filled at runtime).
 */
export const LESSON_CANCEL = { STATE: -1, CANCELED_REASON: 21 } as const;

/**
 * TODO(ab-variant-pin): mechanism to force a specific A/B variant (URL param /
 * cookie / flag override) is unknown. When known, implement application here and
 * consume `env.AB_VARIANT_PIN`. `enabled` stays false until wired.
 */
export const AB_VARIANT_PIN = {
  enabled: false,
  rawValue: env.AB_VARIANT_PIN ?? null,
  // apply(context/page): TODO — inject the pin once the mechanism is known.
} as const;

/** FIXED marker so test traffic is recognizable and excludable from A/B metrics. */
export const EMAIL_MARKER = 'ar7test';

/**
 * Email domain for generated accounts. Defaults to `test.com` (the domain from the
 * Phase-2 sample, accepted on stage); override via the EMAIL_DOMAIN env var.
 */
export const EMAIL_DOMAIN = env.EMAIL_DOMAIN ?? 'test.com';

/**
 * Console/pageerror allowlist — third-party noise (analytics, chat widgets, ads,
 * unrelated CDNs). Layer 1 fails a test ONLY on errors that match NONE of these.
 *
 * How to extend: add a RegExp that matches the noisy message or its source URL.
 * Prefer narrow patterns (a domain or a stable message fragment) over broad ones so
 * real app errors still surface. See debugging/console-errors.md + flaky-tests.md.
 */
export const CONSOLE_ERROR_ALLOWLIST: RegExp[] = [
  /favicon/i,
  /ResizeObserver loop/i,
  // Third-party analytics / tag managers
  /google-analytics\.com/i,
  /googletagmanager\.com/i,
  /doubleclick\.net/i,
  /facebook\.net/i,
  /hotjar/i,
  // Chat / support widgets
  /intercom/i,
  /zendesk|zdassets/i,
  // Generic third-party resource load failures unrelated to the quiz
  /Failed to load resource: the server responded with a status of 4\d\d/i,
];

/**
 * Step-walk loop controls (Layer 2, wired in Phase 3). The loop is recognition-driven,
 * not position-driven; these only bound it so a run can never hang.
 */
export const LOOP = {
  /** Hard ceiling on iterations of the walk loop. */
  MAX_STEPS: 40,
  /** If the top step counter does not advance for this many iterations → stuck. */
  STUCK_ITERATIONS: 3,
  /** Observed "N / 21" total-steps hint used as a progress/completion signal only. */
  TOTAL_STEPS_HINT: 21,
  /** Per-step recognition/action timeout (ms). */
  STEP_TIMEOUT_MS: 15_000,
} as const;

/**
 * TODO(data-step-name): confirm the `data-step-name` attribute is present on EVERY
 * quiz step (it is the primary, position-independent recognizer). Where absent, agree
 * a fallback (role + accessible name) with development. Verified during Phase 2/3.
 */
export const RECOGNIZER = {
  primaryAttribute: 'data-step-name',
  fallback: 'role+name',
} as const;

/** Directory for the Stagehand self-managed action cache (never committed). */
export const STAGEHAND_CACHE_DIR = '.stagehand-cache';
