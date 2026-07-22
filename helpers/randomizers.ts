/**
 * Randomizer utilities — every source of per-run randomness lives here (separate from the
 * data-shaping helpers in `data.ts`). Keep this module pure: no browser access, no `expect`.
 */
import { faker } from '@faker-js/faker';
import { EMAIL_MARKER } from '../config/monitor.config';

// ASSIGNED UA mobile operator codes. The sign-up phone widget (intl-tel-input) validates
// with libphonenumber, which rejects UNASSIGNED prefixes — the submit button stays disabled.
// So the code must be a real operator prefix; only the 7 subscriber digits are random. Safe
// on stage (no real SMS/calls are sent there); the run is otherwise marked by the ar7test email.
const UA_MOBILE_CODES = ['50', '63', '66', '67', '68', '73', '93', '95', '96', '97', '98', '99'];

export function randomPhone(): string {
  const code = faker.helpers.arrayElement(UA_MOBILE_CODES);
  // Fixed `000` after the operator code so the subscriber part is (almost certainly) unassigned
  // — can't reach a real person — while still keeping the assigned prefix + valid 9-digit length.
  const rest = faker.string.numeric({ length: 4 });
  return `+380${code}000${rest}`;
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
