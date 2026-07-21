/**
 * Thin API client for lesson cleanup. Completing the quiz books a REAL slot on stage;
 * teardown cancels it so it is free for the next run.
 *
 * Authorization is free: call this with `context.request` / `page.request` while the
 * browser context is alive — it shares the authenticated session of the created user.
 *
 * The cancel is `PATCH /api/v1/lessons/{id}` with the lesson's JSON:API object where
 * `state = -1` and `canceled-reason = 21`. We rebuild that body from the captured lesson
 * `data` so we send back what the API expects rather than a guessed shape.
 */
import type { APIRequestContext } from '@playwright/test';
import { KNOWN_ENDPOINTS, LESSON_CANCEL } from '../config/monitor.config';

export interface CancelResult {
  attempted: boolean;
  ok: boolean;
  status?: number;
  note?: string;
}

export class LessonsClient {
  constructor(private readonly request: APIRequestContext) {}

  async cancelLesson(
    lessonId: string,
    lessonData: Record<string, unknown>,
    authHeader?: string | null,
  ): Promise<CancelResult> {
    const url = KNOWN_ENDPOINTS.LESSON_CANCEL.replace('{id}', encodeURIComponent(lessonId));

    const attributes = {
      ...((lessonData.attributes as Record<string, unknown>) ?? {}),
      state: LESSON_CANCEL.STATE,
      'canceled-reason': LESSON_CANCEL.CANCELED_REASON,
    };
    const payload = {
      data: {
        type: 'lessons',
        id: lessonId,
        attributes,
        relationships: (lessonData.relationships as Record<string, unknown>) ?? undefined,
      },
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/vnd.api+json',
      Accept: 'application/vnd.api+json',
    };
    // page.request carries cookies but not the SPA bearer token — replay it or get a 401.
    if (authHeader) headers.Authorization = authHeader;

    const res = await this.request.patch(url, { data: payload, headers });
    return { attempted: true, ok: res.ok(), status: res.status() };
  }
}
