/**
 * Deterministic step handlers built from the recorded codegen walk of the quiz.
 *
 * Recognition and actions are keyed to each step's `data-step-name` marker — the marker,
 * not screen position, drives both. Fixed-choice answers keep the recorded button text;
 * only the variable-data steps (age, child name, parent name, phone, email) read from the
 * run's `TestUser`.
 *
 * All locators come from `QuizPage` (the locators-only layer) — handlers never touch the
 * raw `page`. The QuizAssistant wraps each handler call in a named `test.step`.
 */
import type { QuizPage } from '../pages/QuizPage';
import type { StepHandler } from './types';

/** A step whose action is a single choice/continue button inside the container. */
function buttonStep(
  name: string,
  buttonName: string,
  opts: { first?: boolean; exact?: boolean } = {},
): StepHandler {
  return {
    name,
    recognize: (quiz) => quiz.isStepVisible(name),
    act: async (quiz) => {
      await quiz.stepButton(name, buttonName, opts).click();
    },
  };
}

const ageRange: StepHandler = {
  name: 'age-range',
  recognize: (quiz) => quiz.isStepVisible('age-range'),
  act: async (quiz, user) => {
    await quiz.stepButton('age-range', String(user.childAge), { exact: true }).click();
  },
};

const childName: StepHandler = {
  name: 'child-name',
  recognize: (quiz) => quiz.isStepVisible('child-name'),
  act: async (quiz, user) => {
    await quiz.stepTextbox('child-name', "Ім'я дитини").fill(user.childName);
    await quiz.stepButton('child-name', 'Продовжити').click();
  },
};

const childHobby: StepHandler = {
  name: 'child-hobby',
  recognize: (quiz) => quiz.isStepVisible('child-hobby'),
  act: async (quiz) => {
    await quiz.stepButton('child-hobby', 'Роблокс').click();
    await quiz.stepButton('child-hobby', 'Майнкрафт').click();
    await quiz.stepButton('child-hobby', 'Продовжити').click();
  },
};

const userInfoName: StepHandler = {
  name: 'user-info-name',
  recognize: (quiz) => quiz.isStepVisible('user-info-name'),
  act: async (quiz, user) => {
    await quiz.stepTextbox('user-info-name', "Ім'я одного з батьків").fill(user.parentName);
    await quiz.stepButton('user-info-name', 'Продовжити').click();

    // Dialog has no data-step-name: pick the parent role. May not appear in every variant.
    try {
      await quiz.parentRoleButton().click({ timeout: 5000 });
    } catch {
      // Dialog not shown in this A/B variant — continue.
    }
  },
};

const userInfoPhone: StepHandler = {
  name: 'user-info-phone',
  recognize: (quiz) => quiz.isStepVisible('user-info-phone'),
  act: async (quiz, user) => {
    // intl-tel-input validates against the SELECTED country, and the geo default varies by
    // runner (Ukraine locally, US on CI → any +380 number reads as invalid there). Force
    // Ukraine first, then type only the NATIONAL digits (the widget owns +380), key-by-key so
    // per-keystroke validation enables the submit button.
    await quiz.stepCountryButton('user-info-phone').click();
    await quiz.countryOption('ua').click();

    const national = user.parentPhone.replace(/^\+?380/, '');
    const tel = quiz.stepTelInput('user-info-phone');
    await tel.click();
    await tel.fill('');
    await tel.pressSequentially(national, { delay: 40 });
    await quiz.stepButton('user-info-phone', 'Продовжити').click();
  },
};

const userInfoEmail: StepHandler = {
  name: 'user-info-email',
  recognize: (quiz) => quiz.isStepVisible('user-info-email'),
  act: async (quiz, user) => {
    await quiz.stepEmailInput('user-info-email').fill(user.parentEmail);
    await quiz.stepButton('user-info-email', 'Продовжити').click();
  },
};

/**
 * Ordered per the recorded walk. Order is a tie-break only — the walk loop is
 * recognition-driven and picks the first handler whose marked container is visible.
 */
export const stepHandlers: StepHandler[] = [
  ageRange,
  buttonStep('child-know-english', 'Вже почав вивчати'),
  buttonStep('plan-lesson', 'рази в тиждень', { first: true }),
  buttonStep('main-thing', 'Вільно говорити'),
  buttonStep('schedule-flexibility', 'Ні'),
  buttonStep('control-schedule', 'Далі'),
  buttonStep('child-device', 'Так'),
  buttonStep('child-device-advice', 'Далі'),
  buttonStep('speaking-clubs', 'Ні'),
  buttonStep('speaking-clubs-info', 'Далі'),
  buttonStep('progress', 'Поступове навчання'),
  buttonStep('homework', 'Ні'),
  buttonStep('repeat-material', 'Далі'),
  buttonStep('lesson-format', 'Як у школі'),
  childName,
  buttonStep('temperament-child', 'Непосидючий'),
  childHobby,
  userInfoName,
  userInfoPhone,
  userInfoEmail,
];
