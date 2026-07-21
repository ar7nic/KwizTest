/**
 * Environment + secret readers. Single source of truth for anything sourced from
 * `process.env`. Keep this module pure — no browser access, no `expect`.
 *
 * `.env` is loaded in playwright.config.ts (dotenv) before tests are collected.
 */

/** Required var — throws if missing, so misconfiguration fails loud and early. */
function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** Optional var with a default. */
function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

/** Optional var with no default — `undefined` when unset (for lazy/TODO reads). */
function maybe(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value === '' ? undefined : value;
}

export const env = {
  /** Origin of the environment under test — required, sourced only from `.env`/CI. */
  BASE_URL: required('BASE_URL'),

  /** Full quiz start URL. Falls back to the default in monitor.config if unset. */
  START_URL: maybe('START_URL'),

  /**
   * Domain for the test email (local part `ar7test` is fixed in monitor.config).
   * `undefined` until the team agrees a test domain — see TODO in monitor.config.
   */
  EMAIL_DOMAIN: maybe('EMAIL_DOMAIN'),

  /** Anthropic key for the Stagehand AI fallback. Read lazily by ai/stagehand.ts. */
  ANTHROPIC_API_KEY: maybe('ANTHROPIC_API_KEY'),

  /** Raw A/B variant-pin value (mechanism still TODO — see monitor.config). */
  AB_VARIANT_PIN: maybe('AB_VARIANT_PIN'),

  IS_CI: !!process.env.CI,
} as const;

export const envReaders = { required, optional, maybe };
