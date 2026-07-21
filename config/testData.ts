/**
 * Fixed, non-secret test constants. Deterministic values that must not drift and
 * should not be scattered as literals across the suite.
 *
 * Entities the run *creates* (the registration data set) are randomised per run —
 * see helpers/data.ts. This file holds only stable constants.
 *
 * Keep pure — no browser access, no `expect`.
 */

/**
 * Fixed seed for Phase-2 codegen. Running the generator in seed mode with this value
 * yields the SAME data set the user types while walking the quiz via `playwright
 * codegen`, so the recorded locators line up with what the framework later enters.
 */
export const PHASE2_SEED = 20260721;

/** Age ranges are quiz-driven and A/B-variable; do not hardcode expected copy here. */
export const NO_AUTH = { storageState: { cookies: [], origins: [] } } as const;
