/**
 * Randomizer utilities — every source of per-run randomness lives here (separate from the
 * data-shaping helpers in `data.ts`). Keep this module pure: no browser access, no `expect`.
 */
import { faker } from '@faker-js/faker';
import { EMAIL_MARKER, EMAIL_DOMAIN } from '../config/monitor.config';

export function randomPhone(): string {
  const prefixes = ['39', '50', '63', '66', '67', '68', '73', '93', '95', '96', '97', '98', '99'];
  const prefix = faker.helpers.arrayElement(prefixes);
  const rest = faker.string.numeric({ length: 7 });
  return `+380${prefix}${rest}`;
}

// Keeps the fixed `ar7test` marker so test traffic stays excludable from A/B metrics.
export function randomEmail(): string {
  const suffix = `${Date.now()}${faker.string.alphanumeric(4).toLowerCase()}`;
  return `${EMAIL_MARKER}+${suffix}@${EMAIL_DOMAIN}`;
}

// Unseeded on purpose — self-heal wants real variety across runs.
export function randomPick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}
