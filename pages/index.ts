// Barrel for the pages (locators-only) layer.
//
// The quiz runs recognition-driven on the raw `page`, but every SELECTOR lives here:
// `QuizPage` is the single home for the quiz locators. Register each page object as
// `key: Class` and it auto-becomes a fixture (see fixtures/index.ts); the key is the
// fixture name. To add one: extend BasePage, set PAGE_NAME, declare locators via
// `this.el(name, locator)`.
import { QuizPage } from './QuizPage';

export const pageObjects = {
  quizPage: QuizPage,
} as const;
