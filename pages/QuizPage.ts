/**
 * QuizPage — the ONLY home for the registration-quiz locators (locators-only layer, per
 * the skill). The quiz is still recognition-driven: screens are identified by their
 * `[data-step-name]` marker, not by position. QuizPage only *builds* selectors — deciding
 * which step to run stays in `step-handlers/` + `QuizAssistant`.
 *
 * Recognition helpers return raw `Locator`s/primitives (the walk needs
 * `isVisible`/`getAttribute`/`waitFor`, which `Element` does not expose); interaction
 * helpers return a labelled {@link Element} so actions auto-log as a `test.step`.
 */
import type { Locator } from '@playwright/test';
import { BasePage } from '../utils/BasePage';
import type { Element } from '../utils/Element';

const BOOKING_BUTTON = 'Забронювати урок';

export interface StepButtonOptions {
  first?: boolean;
  exact?: boolean;
}

export class QuizPage extends BasePage {
  protected readonly PAGE_NAME = 'Quiz';

  stepContainer(name: string): Locator {
    return this.page.locator(`[data-step-name="${name}"]`).first();
  }

  isStepVisible(name: string): Promise<boolean> {
    return this.stepContainer(name).isVisible();
  }

  // Passed steps are unmounted in this SPA, so `:visible` returns the current one.
  async currentStepName(): Promise<string | null> {
    try {
      return await this.page
        .locator('[data-step-name]:visible')
        .first()
        .getAttribute('data-step-name', { timeout: 1_000 });
    } catch {
      return null;
    }
  }

  async waitForStepHidden(name: string, timeout: number): Promise<void> {
    await this.stepContainer(name).waitFor({ state: 'hidden', timeout });
  }

  isBookingVisible(): Promise<boolean> {
    return this.page.getByRole('button', { name: BOOKING_BUTTON }).isVisible();
  }

  answerButtons(): Locator {
    return this.page.getByRole('button');
  }

  stepButton(step: string, name: string, opts: StepButtonOptions = {}): Element {
    const base = this.stepContainer(step).getByRole('button', { name, exact: opts.exact });
    return this.el(`${step} → "${name}" button`, opts.first ? base.first() : base);
  }

  stepTextbox(step: string, name: string): Element {
    return this.el(`${step} → "${name}" field`, this.stepContainer(step).getByRole('textbox', { name }));
  }

  stepTelInput(step: string): Element {
    return this.el(`${step} → phone input`, this.stepContainer(step).locator('//input[@type="tel"]'));
  }

  // intl-tel-input country selector button (lives inside the step container).
  stepCountryButton(step: string): Element {
    return this.el(`${step} → country selector`, this.stepContainer(step).locator('button.iti__selected-country'));
  }

  // intl-tel-input country option. The dropdown renders OUTSIDE the step container (near the
  // page root), so this is scoped page-wide, not by container.
  countryOption(code: string): Element {
    return this.el(
      `country option "${code}"`,
      this.page.locator(`li.iti__country[data-country-code="${code}"]`).first(),
    );
  }

  stepEmailInput(step: string): Element {
    return this.el(`${step} → email input`, this.stepContainer(step).locator('//input[@name="email"]'));
  }

  // Exit-intent "leaving page" popup — no data-step-name; renders near the page root as a
  // modal overlay that can appear over ANY step, so it is page-scoped, not container-scoped.
  isLeavingModalVisible(): Promise<boolean> {
    return this.page.locator('[class*="popup-leaving-page"]').first().isVisible();
  }

  async waitForLeavingModalHidden(timeout: number): Promise<void> {
    await this.page.locator('[class*="popup-leaving-page"]').first().waitFor({ state: 'hidden', timeout });
  }

  leavingModalClose(): Element {
    return this.el(
      'leaving-page popup → close',
      this.page.locator('.ui-modal__content:has([class*="popup-leaving-page"]) button.ui-modal__close-btn'),
    );
  }

  // The parent-role dialog has no data-step-name, so it is scoped by role, not by container.
  parentRoleButton(): Element {
    return this.el(
      'parent-role dialog → "Я — мати або батько"',
      this.page.getByRole('dialog').getByRole('button', { name: 'Я — мати або батько' }),
    );
  }

  bookingButton(): Element {
    return this.el('Booking button', this.page.getByRole('button', { name: BOOKING_BUTTON }));
  }
}
