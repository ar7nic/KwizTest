/**
 * Step-handler contract. Each quiz step is a self-contained handler with a cheap,
 * deterministic RECOGNIZER (by `data-step-name`, fallback role+name) and an ACTION.
 * The walk loop is recognition-driven, not position-driven: on each screen it picks the
 * first handler whose recognizer matches. On no-match OR action failure → AI fallback.
 */
import type { QuizPage } from '../pages/QuizPage';
import type { TestUser } from '../helpers/data';

export interface StepHandler {
  /** Stable id, ideally the step's `data-step-name` value. */
  name: string;
  /** Cheap check: is THIS the current screen? No side effects. Locators come from QuizPage. */
  recognize(quiz: QuizPage): Promise<boolean>;
  /** Fill/advance the step deterministically with the run's data, via QuizPage locators. */
  act(quiz: QuizPage, user: TestUser): Promise<void>;
}
