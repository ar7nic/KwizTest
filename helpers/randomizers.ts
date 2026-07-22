/**
 * Randomizer utilities — every source of per-run randomness lives here (separate from the
 * data-shaping helpers in `data.ts`). Keep this module pure: no browser access, no `expect`.
 */
import { faker } from '@faker-js/faker';
import { EMAIL_MARKER } from '../config/monitor.config';

// Unassigned UA mobile operator codes — keeps the valid +380 mobile shape (2-digit code +
// 7 digits) but never maps to a real subscriber, so test traffic can't reach anyone.
const FAKE_OPERATOR_CODES = ['70', '71', '72', '74', '75', '90'];

export function randomPhone(): string {
  const code = faker.helpers.arrayElement(FAKE_OPERATOR_CODES);
  const rest = faker.string.numeric({ length: 7 });
  return `+380${code}${rest}`;
}

// Keeps the fixed `ar7test` marker so test traffic stays excludable from A/B metrics.
// Domain is fixed — the funnel accepts any domain, so it needs no config.
export function randomEmail(): string {
  const suffix = `${Date.now()}${faker.string.alphanumeric(4).toLowerCase()}`;
  return `${EMAIL_MARKER}+${suffix}@test.com`;
}

// Unseeded on purpose — self-heal wants real variety across runs.
export function randomPick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}
