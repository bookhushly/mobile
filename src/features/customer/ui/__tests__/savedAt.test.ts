import { savedAtLabel, updatedLine } from '@/features/customer/ui/savedAt';

const now = Date.parse('2026-10-13T11:00:00Z');

it('gives the 12-hour Lagos time for a save today, and the day too for an older one', () => {
  expect(savedAtLabel(Date.parse('2026-10-13T09:42:00Z'), now)).toBe('10:42 am');
  expect(savedAtLabel(Date.parse('2026-10-11T22:30:00Z'), now)).toBe('Sun 11 Oct, 11:30 pm');
  // 23:30 UTC is already the next Lagos day.
  expect(savedAtLabel(Date.parse('2026-10-12T23:30:00Z'), now)).toBe('12:30 am');
});

it('says when the saved copy was last updated', () => {
  expect(updatedLine(Date.parse('2026-10-13T09:42:00Z'), now)).toBe('Updated today, 10:42 am');
  expect(updatedLine(Date.parse('2026-10-11T22:30:00Z'), now)).toBe('Updated Sun 11 Oct, 11:30 pm');
});
