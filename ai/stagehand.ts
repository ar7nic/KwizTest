/**
 * Stagehand (v3) wrapper for the AI self-heal.
 *
 * Key integration fact: Stagehand v3's `observe`/`act` accept an EXISTING Playwright
 * `page` (via `{ page }`), which it bridges through `page.context().newCDPSession(page)`.
 * So it drives OUR test page directly — no separate browser, and `init()` is NOT needed
 * (only the no-page path requires the launched context). LOCAL env, Anthropic model,
 * `ANTHROPIC_API_KEY` from env. No Browserbase (`disableAPI: true`).
 */
import { env } from '../config/env';
import { STAGEHAND_CACHE_DIR } from '../config/monitor.config';

/** Provider/model format expected by Stagehand ("anthropic/<id>"). */
export const STAGEHAND_MODELS = {
  default: 'anthropic/claude-sonnet-4-5',
  cheap: 'anthropic/claude-haiku-4-5',
} as const;

type StagehandModule = typeof import('@browserbasehq/stagehand');
type StagehandInstance = InstanceType<StagehandModule['Stagehand']>;

let singleton: StagehandInstance | null = null;

/** The AI self-heal is only available when an Anthropic key is configured. */
export function isStagehandAvailable(): boolean {
  return !!env.ANTHROPIC_API_KEY;
}

/**
 * Lazily construct a shared Stagehand instance. No `init()` / no browser launch — we
 * always pass an external Playwright page to observe/act.
 */
export async function getStagehand(
  model: string = STAGEHAND_MODELS.default,
): Promise<StagehandInstance> {
  if (singleton) return singleton;

  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set — required for the Stagehand AI self-heal.');
  }

  const mod = await import('@browserbasehq/stagehand');
  const port = process.env.CDP_PORT || '9222';
  // Resolve the browser's exact CDP WebSocket endpoint (the root http URL 404s a WS upgrade).
  const versionRes = await fetch(`http://127.0.0.1:${port}/json/version`);
  const cdpUrl = ((await versionRes.json()) as { webSocketDebuggerUrl: string })
    .webSocketDebuggerUrl;

  const sh = new mod.Stagehand({
    env: 'LOCAL',
    model: { modelName: model, apiKey },
    // Attach to the SAME browser the Playwright test drives (it exposes this CDP port —
    // see playwright.config launchOptions). This is what makes observe/act on our page
    // resolve — Stagehand and the test share one browser, not two.
    localBrowserLaunchOptions: { cdpUrl },
    disableAPI: true, // local LLM path only — no Browserbase
    disablePino: true,
    verbose: 0,
    cacheDir: STAGEHAND_CACHE_DIR,
  });
  await sh.init(); // connects to the existing browser over CDP (does not launch a new one)
  singleton = sh; // only cache once fully initialized
  return singleton;
}

export async function closeStagehand(): Promise<void> {
  if (!singleton) return;
  await singleton.close().catch(() => {});
  singleton = null;
}
