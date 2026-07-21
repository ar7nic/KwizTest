import { CommonAsserts } from './CommonAsserts';
import { BookingAsserts } from './BookingAsserts';

export { CommonAsserts, BookingAsserts };

/**
 * Asserts registry. Adding an entry here auto-creates its fixture (see `fixtures/`).
 * The key becomes the fixture name.
 */
export const asserts = {
  commonAsserts: CommonAsserts,
  bookingAsserts: BookingAsserts,
} as const;
