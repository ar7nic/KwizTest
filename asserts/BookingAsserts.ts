/**
 * Layer 3 — verify the end state directly from the create calls (the money path). We
 * observe the booking API's own success rather than reading a record afterwards.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { BookingResult } from '../assistants/QuizAssistant';

const is2xx = (status: number): boolean => status >= 200 && status < 300;

export class BookingAsserts {
  constructor(private readonly page: Page) {}

  async bookingSucceeded(result: BookingResult): Promise<void> {
    await test.step('ASSERT booking created a lesson bound to the user', async () => {
      expect(is2xx(result.lessonStatus), `lesson POST status ${result.lessonStatus}`).toBe(true);
      if (result.userStatus !== null) {
        expect(is2xx(result.userStatus), `account PATCH status ${result.userStatus}`).toBe(true);
      }

      expect(result.lessonId, 'lessonId is present').toBeTruthy();
      expect(result.userId, 'userId is present').toBeTruthy();
      expect(result.studentId, 'lesson is bound to the created user').toBe(result.userId);

      expect(result.timeStart, 'lesson has a start time').toBeTruthy();
      const when = new Date(result.timeStart ?? '').getTime();
      expect(Number.isNaN(when), 'lesson date is valid').toBe(false);
      expect(when, 'lesson date is in the future').toBeGreaterThan(Date.now());

      // Allure evidence — key fields only, no sensitive data.
      await test.info().attach('booking-evidence', {
        body: JSON.stringify(
          {
            userId: result.userId,
            lessonId: result.lessonId,
            timeStart: result.timeStart,
            lessonStatus: result.lessonStatus,
            userStatus: result.userStatus,
          },
          null,
          2,
        ),
        contentType: 'application/json',
      });
    });
  }
}
