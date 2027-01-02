import { fromEvent, fromHotel } from '@/features/customer/domain/myBookings';
import { walletEntryToday } from '@/features/customer/hooks/useMyBookings';

import { ev, ho } from './customerTestUtils';

// Read only on the saved copy here.
jest.mock('@/shared/platform/storage', () => ({ plainKv: {} }));
jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: {} }));

it('a saved stay opened the next day no longer says "Check-in today"', () => {
  const saved = fromHotel(
    ho({ check_in_date: '2026-10-13', check_out_date: '2026-10-15' }),
    '2026-10-13',
  );
  expect(saved.next).toMatch(/^Check-in today/);
  expect(walletEntryToday(saved, '2026-10-14')?.next).toBe('Check-out Thu 15 Oct');
  expect(walletEntryToday(saved, '2026-10-15')?.next).toBe('Check-out today');
});

it('a saved unpaid booking keeps its own line', () => {
  const saved = fromEvent(ev({ payment_status: 'pending', status: 'pending' }), '2026-10-13');
  const e = walletEntryToday({ ...saved, end: '2026-10-20' }, '2026-10-14');
  expect(e?.next).toBe(saved.next);
});
