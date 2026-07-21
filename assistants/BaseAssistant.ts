/**
 * `BaseAssistant` — thin base for multi-step flows. Holds the `page` and offers one
 * navigate+wait helper. NOT registered as a fixture (abstract). Concrete assistants
 * `new` any page objects they need (they receive `page`, not a container).
 *
 * Each public method is `@step`-decorated so its element actions nest under one named
 * parent in the report.
 */
import type { Page } from '@playwright/test';

export abstract class BaseAssistant {
  constructor(protected readonly page: Page) {}

  /** Navigate + wait for load in one call. */
  protected async open(url: string): Promise<void> {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('load');
  }
}
