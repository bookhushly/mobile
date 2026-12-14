import { canSendTicket, eventStartMs, sharingCutoff } from '@/features/customer/domain/tickets';

const T = { admittedAt: null, away: null } as const;
const AT_SEVEN = { date: '2026-10-20T00:00:00', time: '19:00:00' };
const base = {
  ticket: T,
  available: true,
  received: false,
  start: AT_SEVEN,
  nowMs: Date.parse('2026-10-20T10:00:00Z'),
};

describe('eventStartMs (Lagos, UTC+1)', () => {
  it('combines the date with a Postgres time as a Lagos start', () => {
    expect(eventStartMs(AT_SEVEN)).toBe(Date.parse('2026-10-20T18:00:00Z'));
    expect(eventStartMs({ date: '2026-10-20', time: '19:30' })).toBe(
      Date.parse('2026-10-20T18:30:00Z'),
    );
  });
  it('reads a full instant in event_time as it is', () => {
    expect(eventStartMs({ date: '2026-10-20', time: '2026-10-20T18:00:00+00:00' })).toBe(
      Date.parse('2026-10-20T18:00:00Z'),
    );
  });
  it('without a time, the start is midnight Lagos (never UTC midnight)', () => {
    expect(eventStartMs({ date: '2026-10-20', time: null })).toBe(
      Date.parse('2026-10-19T23:00:00Z'),
    );
    expect(eventStartMs({ date: '2026-10-20T00:00:00', time: null })).toBe(
      Date.parse('2026-10-19T23:00:00Z'),
    );
  });
  it('is null when nothing readable is there', () => {
    expect(eventStartMs({ date: null, time: null })).toBeNull();
    expect(eventStartMs({ date: 'soon', time: '19:00:00' })).toBeNull();
    expect(eventStartMs({ date: null, time: '19:00:00' })).toBeNull();
  });
});

describe('sharingCutoff', () => {
  it('is two hours before the start', () => {
    expect(sharingCutoff(AT_SEVEN)).toBe(Date.parse('2026-10-20T16:00:00Z'));
  });
  it('without a time: 22:00 Lagos the day before', () => {
    expect(sharingCutoff({ date: '2026-10-20', time: null })).toBe(
      Date.parse('2026-10-19T21:00:00Z'),
    );
  });
});

describe('canSendTicket', () => {
  it('offers a send before the cutoff (positive control)', () => {
    expect(canSendTicket(base)).toBe(true);
  });
  it('with a time: hides it at and after 17:00 Lagos for a 19:00 start', () => {
    expect(canSendTicket({ ...base, nowMs: Date.parse('2026-10-20T15:59:00Z') })).toBe(true);
    expect(canSendTicket({ ...base, nowMs: Date.parse('2026-10-20T16:00:00Z') })).toBe(false);
  });
  it('without a time: hides it from 22:00 Lagos the evening before', () => {
    const start = { date: '2026-10-20T00:00:00', time: null };
    expect(canSendTicket({ ...base, start, nowMs: Date.parse('2026-10-19T20:59:00Z') })).toBe(true);
    expect(canSendTicket({ ...base, start, nowMs: Date.parse('2026-10-19T21:00:00Z') })).toBe(
      false,
    );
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
    expect(canSendTicket({ ...base, start: { date: null, time: null } })).toBe(true);
    expect(canSendTicket({ ...base, start: { date: 'soon', time: 'later' } })).toBe(true);
  });
});
