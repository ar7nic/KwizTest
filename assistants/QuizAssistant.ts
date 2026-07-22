/**
 * QuizAssistant — recognition-driven walk through the registration quiz, with self-heal.
 *
 * On each screen it picks the first handler whose `[data-step-name]` container is visible
 * and runs it. If a known handler's action FAILS (e.g. an A/B variant changed the button
 * text), or an UNKNOWN/new screen appears, it does NOT fail the run — it self-heals: it
 * treats the screen as new and picks a RANDOM answer to progress, logging the event
 * (reason `changed`/`new`) with before/after screenshots. Goal: always reach the booking
 * page. It stops WITHOUT clicking "Забронювати урок" — booking is deferred.
 *
 * NOTE: this heuristic self-heal (random valid answer) is what runs today and needs no
 * API key. The Stagehand LLM fallback (ai/stagehand.ts) can replace `pickRandomAnswer`
 * later for smarter healing.
 */
import { test, type Locator } from '@playwright/test';
import { BaseAssistant } from './BaseAssistant';
import { QuizPage } from '../pages/QuizPage';
import { step } from '../utils/step';
import { START_URL, LOOP, PATHS, ACCOUNT_UPDATE_URL_PATTERN } from '../config/monitor.config';
import { stepHandlers } from '../step-handlers/registry';
import type { StepHandler } from '../step-handlers/types';
import type { TestUser } from '../helpers/data';
import { randomPick } from '../helpers/randomizers';
import { getStagehand, isStagehandAvailable } from '../ai/stagehand';
import { actWithCache, type CachedAction } from '../ai/actionCache';

/** What the AI is told to do on an unknown/changed quiz screen. */
const HEAL_INSTRUCTION =
  'This screen is one step of a sign-up quiz for a kids online English school. If a ' +
  'promotional or exit-intent popup/modal is overlaying the screen, close it by clicking its ' +
  'close (X) button to continue. Otherwise pick a single sensible answer to move forward ' +
  '(choose any reasonable option, then click the continue/next button). Never click a final ' +
  'booking, pay, or submit-order button.';

/** Response-match helpers (paths sourced from config — no duplicated URL strings here). */
const ACCOUNT_RE = new RegExp(ACCOUNT_UPDATE_URL_PATTERN);

export interface BookingResult {
  userStatus: number | null;
  lessonStatus: number;
  userId: string | null;
  lessonId: string | null;
  studentId: string | null;
  timeStart: string | null;
  /** The lesson `data` object (JSON:API) — used to build the cancel payload. */
  lessonData: Record<string, unknown>;
}

const isNavName = (name: string): boolean => /^(close|назад|back|←|✕|x)$/i.test(name.trim());
const isContinueName = (name: string): boolean => /(Далі|Продовжити|Continue|Next)/i.test(name);
const isBookingName = (name: string): boolean => /Забронювати/i.test(name);

export class QuizAssistant extends BaseAssistant {
  /** Locators-only layer for the quiz — the single home for its selectors. */
  private readonly quiz = new QuizPage(this.page);

  @step('Quiz → walk to booking page (no booking)')
  async walkToBooking(user: TestUser): Promise<void> {
    await this.open(START_URL);

    let lastStep = '';
    let stuck = 0;

    for (let i = 1; i <= LOOP.MAX_STEPS; i++) {
      // Clear the exit-intent popup FIRST: it can overlay any step (incl. booking), and since
      // Playwright's isVisible() ignores occlusion, an un-dismissed modal would let isBookingPage()
      // return true while covering the button — book()'s click would then time out.
      if (await this.dismissBlockingModal()) continue;
      if (await this.isBookingPage()) return; // reached booking — stop, do not click

      const handler = await this.currentHandler();
      if (!handler) {
        await this.page.waitForTimeout(750); // allow a transition
        if (await this.isBookingPage()) return;
        if (await this.currentHandler()) continue; // a known step appeared
        await this.selfHeal('new'); // genuinely unknown screen → random answer
        continue;
      }

      if (handler.name === lastStep) {
        if (++stuck >= LOOP.STUCK_ITERATIONS) {
          await this.selfHeal('changed', handler.name); // not advancing → heal
          stuck = 0;
          continue;
        }
      } else {
        stuck = 0;
        lastStep = handler.name;
      }

      const ok = await this.tryRun(handler, user);
      if (!ok) {
        await this.selfHeal('changed', handler.name); // handler action failed → heal
        continue;
      }
    }

    throw new Error(`Reached MAX_STEPS (${LOOP.MAX_STEPS}) without reaching the booking page.`);
  }

  /**
   * Click "Забронювати урок" and capture the creation calls: the lesson POST (required)
   * and the account PATCH (best-effort). Sets `user.userId` and returns the captured ids
   * + lesson data for assertions and cleanup. THIS CREATES REAL STAGE ENTITIES.
   */
  @step('Quiz → book the trial lesson')
  async book(user: TestUser): Promise<BookingResult> {
    const lessonWait = this.page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === PATHS.LESSONS,
      { timeout: 30_000 },
    );
    const accountWait = this.page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && ACCOUNT_RE.test(new URL(r.url()).pathname),
      { timeout: 30_000 },
    );

    await this.dismissBlockingModal(); // the exit-intent popup can cover the booking button
    await this.quiz.bookingButton().click();

    const lessonRes = await lessonWait;
    const accountRes = await accountWait.catch(() => null);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lessonBody = (await lessonRes.json().catch(() => ({}))) as any;
    const lessonData = (lessonBody?.data ?? {}) as Record<string, unknown>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const attrs = ((lessonData as any)?.attributes ?? {}) as Record<string, unknown>;

    let userId: string | null = null;
    let userStatus: number | null = null;
    if (accountRes) {
      userStatus = accountRes.status();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const accountBody = (await accountRes.json().catch(() => ({}))) as any;
      userId = (accountBody?.data?.id as string) ?? null;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const studentId = ((lessonData as any)?.relationships?.student?.data?.id as string) ?? null;
    userId = userId ?? studentId;
    user.userId = userId ?? undefined;

    return {
      userStatus,
      lessonStatus: lessonRes.status(),
      userId,
      lessonId: ((lessonData as Record<string, unknown>).id as string) ?? null,
      studentId,
      timeStart: (attrs['time-start'] as string) ?? null,
      lessonData,
    };
  }

  /**
   * Run a handler in a named step; returns false (does not throw) if its action fails.
   * The "wait for this step to unmount" guard is folded INTO the step so it nests under
   * `Step: X` in the report instead of trailing after it (it never throws — see
   * {@link waitForStepToLeave}).
   */
  private async tryRun(handler: StepHandler, user: TestUser): Promise<boolean> {
    try {
      await test.step(`Step: ${handler.name}`, async () => {
        await handler.act(this.quiz, user);
        await this.waitForStepToLeave(handler.name);
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Self-heal: log the event with screenshots and progress the screen. Prefers the
   * Stagehand AI (a sensible choice, cached), and falls back to a random answer if the AI
   * is unavailable or errors — so the walk always keeps moving toward booking.
   */
  private async selfHeal(reason: 'changed' | 'new', failedStep?: string): Promise<void> {
    await test.step(`Self-heal (${reason})${failedStep ? ` — step "${failedStep}"` : ''}`, async () => {
      const info = test.info();
      await info.attach('self-heal-before', {
        body: await this.page.screenshot(),
        contentType: 'image/png',
      });

      let picked: string;
      let via: string;
      if (isStagehandAvailable()) {
        try {
          picked = await this.aiHeal(failedStep);
          via = 'ai';
        } catch (err) {
          // Keep the AI-failure reason INSIDE this step (an attachment), not as a
          // test-level annotation — annotations are hoisted above the step timeline.
          await info.attach('self-heal-ai-error', {
            body: `AI heal failed (${(err as Error).message}) → random`,
            contentType: 'text/plain',
          });
          picked = await this.pickRandomAnswer();
          via = 'random-fallback';
        }
      } else {
        picked = await this.pickRandomAnswer();
        via = 'random';
      }

      const summary = `self-heal ${reason}${failedStep ? ` @${failedStep}` : ''} via ${via} → "${picked}"`;
      console.log(`[quiz] ${summary}`);

      await this.page.waitForTimeout(500);
      await info.attach('self-heal-after', {
        body: await this.page.screenshot(),
        contentType: 'image/png',
      });
    });
  }

  /**
   * AI heal via Stagehand: observe the screen → cache the chosen action → act on it (our
   * Playwright page, bridged by Stagehand over CDP). The file cache replays a known action
   * without a model call and self-heals (re-observes) on a miss.
   */
  private async aiHeal(failedStep?: string): Promise<string> {
    const sh = await getStagehand();
    const stepId =
      failedStep ?? (await this.quiz.currentStepName()) ?? `url:${new URL(this.page.url()).pathname}`;

    let label = '(ai action)';
    let source: 'cache' | 'model' = 'model';

    await actWithCache({
      stepId,
      observe: async () => {
        const actions = await sh.observe(HEAL_INSTRUCTION, { page: this.page });
        const first = actions[0];
        if (!first) throw new Error('Stagehand observe returned no actions');
        label = first.description || first.selector;
        return first as unknown as CachedAction;
      },
      act: async (action) => {
        await sh.act(action as unknown as Parameters<typeof sh.act>[0], { page: this.page });
      },
      onSource: (src) => {
        source = src;
      },
    });

    // Attach (not annotate) so it stays nested in the self-heal step, not hoisted on top.
    await test.info().attach('self-heal-source', { body: source, contentType: 'text/plain' });
    return label;
  }

  /**
   * Heuristic healing: click a random visible/enabled option button (never the booking
   * or nav buttons), then a continue button if present. Returns a label of what it did.
   */
  private async pickRandomAnswer(): Promise<string> {
    // An exit-intent popup blocks everything and exposes only an icon-only close (no text) +
    // a booking CTA — neither is a pickable answer button, so dismiss it explicitly first.
    if (await this.quiz.isLeavingModalVisible()) {
      await this.quiz.leavingModalClose().click().catch(() => {});
      return 'closed leaving-page popup';
    }

    const candidates: { loc: Locator; name: string; continue: boolean }[] = [];
    for (const btn of await this.quiz.answerButtons().all()) {
      if (!(await btn.isVisible().catch(() => false))) continue;
      if (!(await btn.isEnabled().catch(() => false))) continue;
      const name = ((await btn.textContent().catch(() => '')) ?? '').trim();
      if (!name || isNavName(name) || isBookingName(name)) continue; // never auto-book
      candidates.push({ loc: btn, name, continue: isContinueName(name) });
    }

    const options = candidates.filter((c) => !c.continue);
    let picked = '';
    if (options.length > 0) {
      const chosen = randomPick(options);
      picked = chosen.name;
      await chosen.loc.click().catch(() => {});
    }

    // Advance with a continue button if one is (still) available.
    const cont = candidates.find((c) => c.continue);
    if (cont && (await cont.loc.isEnabled().catch(() => false))) {
      await cont.loc.click().catch(() => {});
      picked = picked ? `${picked} + ${cont.name}` : cont.name;
    }

    return picked || '(no actionable button)';
  }

  /** Handler lookup by data-step-name — avoids re-probing every past step each screen. */
  private readonly byName = new Map<string, StepHandler>(stepHandlers.map((h) => [h.name, h]));

  /**
   * Ask the DOM ONCE which step is currently on screen, then look up its handler — instead
   * of visibility-checking all ~20 handlers (including already-passed ones) every screen.
   * Passed steps are unmounted/hidden in this SPA, so `:visible` returns the current one.
   * Returns null on a marked step with no handler (new/changed) or when none is visible.
   */
  private async currentHandler(): Promise<StepHandler | null> {
    const name = await this.quiz.currentStepName();
    return name ? (this.byName.get(name) ?? null) : null;
  }

  private isBookingPage(): Promise<boolean> {
    return this.quiz.isBookingVisible();
  }

  /**
   * Close the exit-intent "leaving page" popup if it is overlaying the quiz. It has no
   * `data-step-name` and can appear over any step, so it is handled here (not as a step
   * handler). Dismiss via the X — never the "Завершити бронювання" CTA (booking is deferred
   * to {@link book}). Returns true if a popup was dismissed.
   */
  private async dismissBlockingModal(): Promise<boolean> {
    if (!(await this.quiz.isLeavingModalVisible())) return false;
    await test.step('Dismiss leaving-page popup', async () => {
      await this.quiz.leavingModalClose().click();
      await this.quiz.waitForLeavingModalHidden(LOOP.STEP_TIMEOUT_MS).catch(() => {});
    });
    return true;
  }

  /** Wait for the just-acted step to unmount (or booking to appear) before advancing. */
  private async waitForStepToLeave(name: string): Promise<void> {
    try {
      await this.quiz.waitForStepHidden(name, LOOP.STEP_TIMEOUT_MS);
    } catch {
      // Might already be gone, or booking appeared — the loop re-checks either way.
    }
  }
}
