/**
 * Reusable verification helpers. Tests call these instead of raw `expect()` so reports
 * show readable, stepped `ASSERT ...` entries. This is the only layer (besides the test
 * framework) that touches `expect`.
 *
 * Assertions on quiz-variable content (specific screen copy, step order/count, pixel
 * layout) do NOT belong here — that would be brittle against the A/B-changing quiz.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Element } from '../utils';

export class CommonAsserts {
  constructor(private readonly page: Page) {}

  async urlMatches(pattern: RegExp): Promise<void> {
    await test.step(`ASSERT url matches ${pattern}`, async () => {
      await expect(this.page).toHaveURL(pattern);
    });
  }

  async isVisible(element: Element): Promise<void> {
    await test.step(`ASSERT ${element.label} is visible`, async () => {
      await expect(element.locator).toBeVisible();
    });
  }

  async textContains(element: Element, expected: string): Promise<void> {
    await test.step(`ASSERT ${element.label} contains "${expected}"`, async () => {
      await expect(element.locator).toContainText(expected);
    });
  }

  async stringContains(actual: string, expected: string): Promise<void> {
    await test.step(`ASSERT text contains "${expected}"`, async () => {
      expect(actual).toContain(expected);
    });
  }
}
