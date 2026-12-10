import { toRosterRows } from '@/features/gate/schemas/roster';

const raw = (over: Record<string, unknown> = {}) => ({
  id: '00000000-0000-4000-8000-000000000001',
  ticket_type: 'Regular',
  ticket_index: 1,
  booking_id: 'b0000000-0000-4000-8000-000000000001',
  booking_status: 'confirmed',
  checked_in_at: null,
  scanned_by: null,
  by_me: null,
  holder_name: 'Ada',
  phone_masked: null,
  seat: null,
  ...over,
});

describe('toRosterRows print_version', () => {
  it('a missing print_version parses as 1', () => {
    expect(toRosterRows([raw()]).rows[0]?.printVersion).toBe(1);
  });
  it('keeps the server print_version', () => {
    expect(toRosterRows([raw({ print_version: 3 })]).rows[0]?.printVersion).toBe(3);
  });
  it.each([0, -1, 1.5, 'x', null])('drops a row with print_version %j', (v) => {
    expect(toRosterRows([raw({ print_version: v })])).toEqual({ rows: [], dropped: 1 });
  });
});
