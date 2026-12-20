import { calendarErrorWords } from '@/features/vendor/hooks/useListings';
import { VendorError } from '@/features/vendor/hooks/useVendorRequests';

jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => 0 } }));
jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));

describe('calendarErrorWords', () => {
  it('a booked night is a refusal about the guest', () => {
    const w = calendarErrorWords(new VendorError({ kind: 'conflict', code: 'date_booked' }));
    expect(w).toMatchObject({ title: 'A guest has that night', transient: false });
  });

  it('a calendar another device changed is never shown as booked', () => {
    const w = calendarErrorWords(new VendorError({ kind: 'conflict', code: 'calendar_changed' }));
    expect(w.title).not.toMatch(/guest/i);
    expect(w).toMatchObject({ title: 'This calendar just changed', transient: false });
  });

  it.each([
    { kind: 'unavailable', status: 503, code: 'write_failed' } as const,
    { kind: 'unavailable', status: 503, code: 'lookup_failed' } as const,
    { kind: 'rateLimited' } as const,
    { kind: 'network' } as const,
  ])('a transient failure says try again: %j', (e) => {
    expect(calendarErrorWords(new VendorError(e))).toMatchObject({ transient: true });
  });
});
