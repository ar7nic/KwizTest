import { QuizAssistant } from './QuizAssistant';

export { BaseAssistant } from './BaseAssistant';
export { QuizAssistant };

/**
 * Assistants registry. Adding an entry here auto-creates its fixture (see `fixtures/`).
 * The key becomes the fixture name. `BaseAssistant` is abstract → not registered.
 */
export const assistants = {
  quizAssistant: QuizAssistant,
} as const;
