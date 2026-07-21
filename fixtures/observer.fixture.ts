/**
 * Layer 1 — background observation. Subscribes, per page, to:
 *  - `console` errors + `pageerror` (uncaught JS) → the test fails on any error that
 *    matches NONE of the CONSOLE_ERROR_ALLOWLIST patterns (third-party noise ignored).
 *  - `response` → captures the account-create and lesson-create POSTs BY URL PATTERN,
 *    not by step, so the capture fires whenever the request goes. Feeds Layer 3 + cleanup.
 *
 * This module holds the observer itself; fixtures/index.ts wires it as a test-scoped
 * auto-fixture (fresh per test) and performs the end-of-test error assertion.
 */
import type { Page, Request } from '@playwright/test';
import {
  CONSOLE_ERROR_ALLOWLIST,
  KNOWN_ENDPOINTS,
  ACCOUNT_UPDATE_URL_PATTERN,
} from '../config/monitor.config';

export interface CapturedResponse {
  url: string;
  status: number;
  body: unknown;
}

function pathname(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export class QuizObserver {
  readonly consoleErrors: string[] = [];
  readonly pageErrors: string[] = [];

  /** Raw captured creation responses. */
  account: CapturedResponse | null = null;
  lesson: CapturedResponse | null = null;

  /**
   * Authorization header from an authenticated API request. `page.request` shares cookies
   * but NOT the SPA's bearer token, so cleanup must replay this header or it gets a 401.
   */
  authHeader: string | null = null;

  /** The `data` object of the captured lesson (JSON:API), or null. */
  get lessonData(): Record<string, unknown> | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((this.lesson?.body as any)?.data as Record<string, unknown>) ?? null;
  }

  get lessonId(): string | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((this.lessonData as any)?.id as string) ?? null;
  }

  /** User the lesson is bound to (JSON:API relationship). */
  get lessonStudentId(): string | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((this.lessonData as any)?.relationships?.student?.data?.id as string) ?? null;
  }

  get lessonTimeStart(): string | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((this.lessonData as any)?.attributes?.['time-start'] as string) ?? null;
  }

  /** userId from the account response, falling back to the lesson's student binding. */
  get userId(): string | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((this.account?.body as any)?.data?.id as string) ?? this.lessonStudentId ?? null;
  }

  /** Errors that are NOT covered by the allowlist — these should fail the test. */
  unexpectedErrors(): string[] {
    const all = [
      ...this.consoleErrors.map((e) => `[console] ${e}`),
      ...this.pageErrors.map((e) => `[pageerror] ${e}`),
    ];
    return all.filter((text) => !CONSOLE_ERROR_ALLOWLIST.some((p) => p.test(text)));
  }
}

/** Attach listeners to a page and return the observer collecting from it. */
export function attachObserver(page: Page): QuizObserver {
  const obs = new QuizObserver();

  page.on('console', (msg) => {
    if (msg.type() === 'error') obs.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    obs.pageErrors.push(err.message);
  });

  const lessonPath = pathname(KNOWN_ENDPOINTS.LESSON_CREATE);
  const accountRe = new RegExp(ACCOUNT_UPDATE_URL_PATTERN);

  page.on('response', (res) => {
    const req: Request = res.request();
    const method = req.method();
    const url = res.url();

    // Lesson create = POST /api/v1/lessons; account finalize = PATCH /api/v1/users/{id}.
    const isLessonCreate = method === 'POST' && pathname(url) === lessonPath;
    const isAccountUpdate = method === 'PATCH' && accountRe.test(pathname(url));

    if (!isLessonCreate && !isAccountUpdate) return;

    // Capture the bearer token from this authenticated request for cleanup to reuse.
    const auth = req.headers()['authorization'];
    if (auth) obs.authHeader = auth;

    // Read the body defensively — never let capture throw into page handling.
    void res
      .json()
      .catch(() => null)
      .then((body) => {
        const captured: CapturedResponse = { url, status: res.status(), body };
        if (isLessonCreate) obs.lesson = captured;
        else obs.account = captured;
      });
  });

  return obs;
}
