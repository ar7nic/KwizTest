/**
 * Test-user factory (DATA layer). Generates ONE valid user per run, up front, so the
 * deterministic step handlers (and later the AI fallback) all consume consistent values.
 *
 * Fields: child age, child name, parent name, phone, email.
 * Age and names are FIXED sensible defaults (overridable); phone and email are RANDOM per
 * run (via `./randomizers`) — the email keeps the fixed `ar7test` marker so test traffic
 * stays excludable from A/B metrics. Keep this module pure (no browser access, no `expect`).
 */
import { randomPhone, randomEmail } from './randomizers';

export interface TestUser {
  /** Child age — clicked as an age-range button. Fixed default, known-valid on stage. */
  childAge: number;
  /** Child name — typed into the "Ім'я дитини" field. */
  childName: string;
  /** One parent's name — typed into the "Ім'я одного з батьків" field. */
  parentName: string;
  /** Parent phone — typed into the tel input. Random per run. */
  parentPhone: string;
  /** Parent email — random per run, with the fixed `ar7test` marker. */
  parentEmail: string;
  /**
   * Backend user id. Optional — unknown up front; filled at runtime from the account
   * `PATCH /api/v1/users/{id}` response after booking (Phase 3).
   */
  userId?: string;
}

export function createTestUser(overrides: Partial<TestUser> = {}): TestUser {
  return {
    childAge: 11,
    childName: 'ArTest',
    parentName: 'Oleks',
    parentPhone: randomPhone(),
    parentEmail: randomEmail(),
    ...overrides,
  };
}
