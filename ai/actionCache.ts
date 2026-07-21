/**
 * Self-managed file action cache for the Stagehand AI fallback.
 *
 * Flow: `observe()` produces a JSON action description → cache it → `act(action)`
 * replays it WITHOUT calling the model; on a miss (action no longer applies), self-heal
 * by re-observing and overwriting the cache.
 *
 * Cache lives under `.stagehand-cache/` and is NEVER committed (see .gitignore) — it is
 * warm-but-disposable. The read/write plumbing here is real; the `observe`/`act`
 * implementations are injected by the Phase-3 AI assistant.
 */
import { promises as fs } from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { STAGEHAND_CACHE_DIR } from '../config/monitor.config';

export type CachedAction = Record<string, unknown>;

function keyOf(stepId: string): string {
  return crypto.createHash('sha1').update(stepId).digest('hex').slice(0, 16);
}

function pathFor(stepId: string): string {
  return path.join(STAGEHAND_CACHE_DIR, `${keyOf(stepId)}.json`);
}

export async function readAction(stepId: string): Promise<CachedAction | null> {
  try {
    const raw = await fs.readFile(pathFor(stepId), 'utf-8');
    return JSON.parse(raw) as CachedAction;
  } catch {
    return null;
  }
}

export async function writeAction(stepId: string, action: CachedAction): Promise<void> {
  await fs.mkdir(STAGEHAND_CACHE_DIR, { recursive: true });
  await fs.writeFile(pathFor(stepId), JSON.stringify(action, null, 2), 'utf-8');
}

export interface ActWithCacheDeps {
  /** Stable identifier for the step (ideally its `data-step-name`). */
  stepId: string;
  /** Ask the model what to do on this screen; returns a serialisable action. */
  observe: () => Promise<CachedAction>;
  /** Replay an action deterministically (no model call). */
  act: (action: CachedAction) => Promise<void>;
  /** Report whether the action came from cache or the model (for Allure `source`). */
  onSource?: (source: 'cache' | 'model') => void;
}

/**
 * Cache-first execution with self-heal. Try the cached action; if it fails or is
 * missing, re-observe via the model, refresh the cache, then act.
 */
export async function actWithCache(deps: ActWithCacheDeps): Promise<void> {
  const cached = await readAction(deps.stepId);
  if (cached) {
    deps.onSource?.('cache');
    try {
      await deps.act(cached);
      return;
    } catch {
      // Cache miss / stale action → fall through to self-heal.
    }
  }

  deps.onSource?.('model');
  const fresh = await deps.observe();
  await writeAction(deps.stepId, fresh);
  await deps.act(fresh);
}
