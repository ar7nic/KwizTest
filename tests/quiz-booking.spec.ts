import { test } from '../fixtures';

/**
 * Full money-path monitor: walk the quiz, BOOK a real trial lesson, and verify the
 * booking from the create calls themselves (Layer 3). Creates real stage entities (an
 * ar7test-marked user + a booked lesson); the auto cleanup fixture cancels the lesson in
 * teardown so the slot is freed.
 */
test('book a trial lesson and verify creation (auto-cancels in teardown) @book', async ({
  quizAssistant,
  testUser,
  bookingAsserts,
}) => {
  await quizAssistant.walkToBooking(testUser);
  const result = await quizAssistant.book(testUser);
  await bookingAsserts.bookingSucceeded(result);
});
