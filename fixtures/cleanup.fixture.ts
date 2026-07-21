/**
 * Slot cleanup. Completing the quiz books a REAL lesson; this cancels it in teardown so
 * the slot is free next run. Runs regardless of test outcome — even if the test fails
 * AFTER the lesson was created, the slot must still be released. If no lesson was
 * created (quiz failed earlier), there is nothing to clean.
 *
 * Best-effort but visible: a failed cancellation must NOT fail the test, but it is
 * logged to Allure and highlighted (leaked slots accumulate — better seen immediately).
 *
 * The wiring onto the container's `test` (as a teardown-always fixture) is in
 * fixtures/index.ts.
 */
import type { Page, TestInfo } from '@playwright/test';
import { LessonsClient } from '../api/LessonsClient';
import type { QuizObserver } from './observer.fixture';

export async function cancelBookedLesson(
  page: Page,
  observer: QuizObserver,
  testInfo: TestInfo,
): Promise<void> {
  const lessonId = observer.lessonId;
  const lessonData = observer.lessonData;
  if (!lessonId || !lessonData) return; // nothing booked → nothing to clean

  // Auth is free while the context is alive — page.request shares the user's session.
  const client = new LessonsClient(page.request);

  try {
    const result = await client.cancelLesson(lessonId, lessonData, observer.authHeader);
    await testInfo.attach('lesson-cleanup', {
      body: JSON.stringify({ lessonId, ...result }, null, 2),
      contentType: 'application/json',
    });
    if (!result.ok) {
      testInfo.annotations.push({
        type: 'cleanup-warning',
        description: `Lesson ${lessonId} not cancelled: ${result.note ?? `status ${result.status}`}`,
      });
    }
  } catch (err) {
    // Never fail the test on cleanup — just make the leak visible.
    testInfo.annotations.push({
      type: 'cleanup-error',
      description: `Lesson ${lessonId} cleanup threw: ${(err as Error).message}`,
    });
  }
}
