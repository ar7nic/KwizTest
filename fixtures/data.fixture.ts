/**
 * Test-data fixture. Yields the run's single valid `TestUser`, generated up front so the
 * deterministic handlers (and later the AI fallback) share consistent values.
 *
 * The value type; the actual wiring onto the container's `test` is in fixtures/index.ts.
 */
import { createTestUser, type TestUser } from '../helpers/data';

export type { TestUser };

export function makeTestUser(): TestUser {
  return createTestUser();
}
