/**
 * The framework `test`/`expect`. ALWAYS import these in specs — never from
 * `@playwright/test` — so every test gets:
 *  - the auto-registered DI container (pages/components/assistants/asserts by name),
 *  - the Layer-1 `observer` (auto: console/network watch + end-of-test error assertion),
 *  - slot cleanup (auto: cancels a booked lesson in teardown, regardless of outcome),
 *  - `testUser` (the run's generated valid data, on demand).
 *
 * DI: every class exported from the `pages`/`components`/`asserts`/`assistants` registries
 * is `new (page: Page)` and becomes a fixture keyed by its registry name — no manual wiring.
 */
import { test as base } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import { pageObjects } from '../pages';
import { components } from '../components';
import { asserts } from '../asserts';
import { assistants } from '../assistants';
import { attachObserver, type QuizObserver } from './observer.fixture';
import { makeTestUser } from './data.fixture';
import { cancelBookedLesson } from './cleanup.fixture';
import type { TestUser } from '../helpers/data';

/**
 * Auto-registering DI container. Every registered class shares `new (page: Page) => T`.
 */
const registry = { ...pageObjects, ...components, ...asserts, ...assistants };
type Registry = typeof registry;

/** Maps each registry key to the instance type of its class. */
type ClassFixtures = { [K in keyof Registry]: InstanceType<Registry[K]> };

/** The fixture-function shape Playwright expects for each registered class. */
type ClassFixtureFns = {
  [K in keyof ClassFixtures]: (
    args: { page: Page },
    use: (value: ClassFixtures[K]) => Promise<void>,
  ) => Promise<void>;
};

const ctorEntries = Object.entries(registry) as Array<[string, new (page: Page) => unknown]>;

const classFixtures = Object.fromEntries(
  ctorEntries.map(([name, Ctor]) => [
    name,
    async ({ page }: { page: Page }, use: (value: unknown) => Promise<void>) => {
      await use(new Ctor(page));
    },
  ]),
) as ClassFixtureFns;

/** Extra (non-class) fixtures layered on top of the container. */
export type ExtraFixtures = {
  observer: QuizObserver;
  testUser: TestUser;
};

export type AppFixtures = ClassFixtures & ExtraFixtures;

export const test = base
  .extend<ClassFixtures>(classFixtures)
  // Layer 1: attach before the test navigates; assert no un-allowlisted errors after.
  .extend<{ observer: QuizObserver }>({
    observer: [
      async ({ page }, use, testInfo: TestInfo) => {
        const obs = attachObserver(page);
        await use(obs);

        const unexpected = obs.unexpectedErrors();
        if (unexpected.length > 0) {
          await testInfo.attach('browser-errors', {
            body: unexpected.join('\n'),
            contentType: 'text/plain',
          });
          throw new Error(`Unexpected browser errors:\n${unexpected.join('\n')}`);
        }
      },
      { auto: true },
    ],
  })
  // Slot cleanup: depends on `observer`, so it tears down BEFORE the error assertion.
  .extend<{ cleanup: void }>({
    cleanup: [
      async ({ page, observer }, use, testInfo: TestInfo) => {
        await use();
        await cancelBookedLesson(page, observer, testInfo);
      },
      { auto: true },
    ],
  })
  // The run's generated valid user (random phone/email per run).
  .extend<{ testUser: TestUser }>({
    testUser: async ({}, use) => {
      await use(makeTestUser());
    },
  });

export { expect } from '@playwright/test';
