import { canSendTicket, sharingCutoff } from '@/features/customer/domain/tickets';

const START = '2026-10-20T18:00:00+00:00';
const T = { admittedAt: null, away: null } as const;
const base = {
  ticket: T,
  available: true,
  received: false,
  startsAt: START,
  nowMs: Date.parse('2026-10-20T10:00:00Z'),
};

describe('sharingCutoff', () => {
  it('is two hours before the start', () => {
    expect(sharingCutoff(START)).toBe(Date.parse('2026-10-20T16:00:00Z'));
  });
  it('reads a zoneless start as Lagos time', () => {
    expect(sharingCutoff('2026-10-20T18:00:00')).toBe(Date.parse('2026-10-20T15:00:00Z'));
  });
});

describe('canSendTicket', () => {
  it('offers a send before the cutoff', () => {
    expect(canSendTicket(base)).toBe(true);
  });
  it('hides it at and after the cutoff', () => {
    expect(canSendTicket({ ...base, nowMs: Date.parse('2026-10-20T16:00:00Z') })).toBe(false);
  });
  it('hides it when sharing is off, the booking was received, used or already sent', () => {
    expect(canSendTicket({ ...base, available: false })).toBe(false);
    expect(canSendTicket({ ...base, received: true })).toBe(false);
    expect(canSendTicket({ ...base, ticket: { ...T, admittedAt: '2026-10-20T09:00:00Z' } })).toBe(
      false,
    );
    expect(
      canSendTicket({ ...base, ticket: { ...T, away: { to: 'a@b.co', state: 'pending' } } }),
    ).toBe(false);
  });
  it('lets the server decide when the start is unreadable', () => {
    expect(canSendTicket({ ...base, startsAt: null })).toBe(true);
    expect(canSendTicket({ ...base, startsAt: 'soon' })).toBe(true);
  });
});
