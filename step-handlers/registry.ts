/**
 * Registry of deterministic step handlers, consulted (in order) by the walk loop. The
 * loop is recognition-driven: on each screen the first handler whose `[data-step-name]`
 * container is visible runs. Handlers are defined in ./handlers.ts from the real Phase-2
 * locators. Unknown/changed screens fall through to the AI fallback (deferred).
 */
export { stepHandlers } from './handlers';
export type { StepHandler } from './types';
