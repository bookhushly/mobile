import {
  cancelShare,
  listShares,
  respondShare,
  shareTicket,
} from '@/features/customer/api/ticketSharesApi';
import type { ApiError } from '@/shared/lib/errors';

import { fakeRequester } from './fakeRequester';

const T = '0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c';
const S = '5d1e7a52-1a0e-4d3f-9a55-6a1f7d1a2b3d';

const serverShare = {
  id: S,
  ticket_id: T,
  booking_id: 'b1',
  status: 'pending',
  created_at: '2026-12-01T10:00:00Z',
  decided_at: null,
  to_email: 'friend@x.com',
  ticket: { ticket_type: 'VIP', ticket_index: 2, seat: 'A2' },
  event: { id: 'l1', title: 'Afrobeats night', event_date: '2026-12-20T00:00:00', location: 'Eko' },
};

describe('shareTicket', () => {
  it('POSTs the email trimmed and lowercased, and returns the sent share', async () => {
    const { client, calls } = fakeRequester({
      body: {
        share: {
          id: S,
          ticket_id: T,
          to_email: 'friend@x.com',
          status: 'pending',
          created_at: '2026-12-01T10:00:00Z',
        },
      },
    });
    const r = await shareTicket(client, T, '  Friend@X.com ');
    expect(calls[0]?.path).toBe(`/api/tickets/${T}/share`);
    expect(calls[0]?.opts).toMatchObject({ method: 'POST', body: { email: 'friend@x.com' } });
    // Irreversible: the client must never re-send it.
    expect(calls[0]?.opts.idempotent).toBeUndefined();
    expect(r).toEqual({
      ok: true,
      value: {
        id: S,
        ticketId: T,
        toEmail: 'friend@x.com',
        status: 'pending',
        createdAt: '2026-12-01T10:00:00Z',
      },
    });
  });

  it('refuses an unreadable email without calling the server', async () => {
    const { client, calls } = fakeRequester({ body: {} });
    expect(await shareTicket(client, T, 'nope')).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
    expect(calls).toHaveLength(0);
  });

  it('a malformed body is a validation error', async () => {
    const { client } = fakeRequester({ body: { share: { id: S } } });
    expect(await shareTicket(client, T, 'a@b.co')).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
  });

  it.each<ApiError>([
    { kind: 'notFound', code: 'no_account' },
    { kind: 'forbidden', code: 'forbidden' },
    { kind: 'unknown', status: 400, code: 'self' },
    { kind: 'conflict', code: 'not_eligible' },
    { kind: 'conflict', code: 'already_used' },
    { kind: 'conflict', code: 'sharing_closed' },
    { kind: 'conflict', code: 'pending_exists' },
    { kind: 'conflict', code: 'too_many_pending' },
    { kind: 'rateLimited', retryAfterSec: 9 },
    { kind: 'unavailable', status: 503 },
  ])('passes the error through: %p', async (error) => {
    const { client } = fakeRequester({ error });
    expect(await shareTicket(client, T, 'a@b.co')).toEqual({ ok: false, error });
  });
});

describe('cancelShare', () => {
  it('DELETEs the ticket share', async () => {
    const { client, calls } = fakeRequester({ body: { ok: true } });
    expect(await cancelShare(client, T)).toEqual({ ok: true, value: { ok: true } });
    expect(calls[0]?.path).toBe(`/api/tickets/${T}/share`);
    expect(calls[0]?.opts.method).toBe('DELETE');
  });

  it.each<ApiError>([
    { kind: 'conflict', code: 'not_pending' },
    { kind: 'rateLimited' },
    { kind: 'unavailable', status: 503 },
  ])('passes the error through: %p', async (error) => {
    const { client } = fakeRequester({ error });
    expect(await cancelShare(client, T)).toEqual({ ok: false, error });
  });

  it('a malformed body is a validation error', async () => {
    const { client } = fakeRequester({ body: { ok: false } });
    expect(await cancelShare(client, T)).toEqual({ ok: false, error: { kind: 'validation' } });
  });
});

describe('listShares', () => {
  it('GETs by direction and maps to camelCase', async () => {
    const { client, calls } = fakeRequester({ body: { shares: [serverShare] } });
    const signal = new AbortController().signal;
    const r = await listShares(client, 'outgoing', signal);
    expect(calls[0]?.path).toBe('/api/tickets/shares?direction=outgoing');
    expect(calls[0]?.opts.signal).toBe(signal);
    expect(calls[0]?.opts.method).toBeUndefined();
    expect(r).toEqual({
      ok: true,
      value: [
        {
          id: S,
          ticketId: T,
          bookingId: 'b1',
          status: 'pending',
          createdAt: '2026-12-01T10:00:00Z',
          decidedAt: null,
          toEmail: 'friend@x.com',
          fromName: null,
          ticket: { type: 'VIP', index: 2, seat: 'A2' },
          event: {
            id: 'l1',
            title: 'Afrobeats night',
            eventDate: '2026-12-20T00:00:00',
            location: 'Eko',
          },
        },
      ],
    });
  });

  it('incoming rows carry the sender name, never an email', async () => {
    const { client, calls } = fakeRequester({
      body: {
        shares: [{ ...serverShare, to_email: undefined, from_name: 'Ada', status: 'accepted' }],
      },
    });
    const r = await listShares(client, 'incoming');
    expect(calls[0]?.path).toBe('/api/tickets/shares?direction=incoming');
    expect(r.ok && r.value[0]).toMatchObject({ fromName: 'Ada', toEmail: null });
  });

  it('answers a notFound error while the server switch is off', async () => {
    const { client } = fakeRequester({ error: { kind: 'notFound' } });
    expect(await listShares(client, 'incoming')).toEqual({
      ok: false,
      error: { kind: 'notFound' },
    });
  });

  it.each<ApiError>([{ kind: 'rateLimited' }, { kind: 'unavailable', status: 503 }])(
    'passes the error through: %p',
    async (error) => {
      const { client } = fakeRequester({ error });
      expect(await listShares(client, 'incoming')).toEqual({ ok: false, error });
    },
  );

  it('one odd row (unknown status, no event, a null booking) is dropped, not the whole list', async () => {
    const good = { ...serverShare, id: 'good' };
    const { client } = fakeRequester({
      body: {
        shares: [
          { ...serverShare, id: 'x1', status: 'weird' },
          { id: 'x2' },
          { ...serverShare, id: 'x3', event: null },
          { ...serverShare, id: 'x4', booking_id: null },
          { ...serverShare, id: 'x5', ticket: { ticket_type: null, ticket_index: 1, seat: null } },
          good,
        ],
      },
    });
    const r = await listShares(client, 'outgoing');
    expect(r.ok && r.value.map((s) => s.id)).toEqual(['good']);
  });

  it('a body without a shares list is a validation error', async () => {
    for (const bad of [{}, { shares: null }]) {
      const { client } = fakeRequester({ body: bad });
      expect(await listShares(client, 'incoming')).toEqual({
        ok: false,
        error: { kind: 'validation' },
      });
    }
  });
});

describe('respondShare', () => {
  it('accept: POSTs and maps the ticket and booking ids', async () => {
    const { client, calls } = fakeRequester({
      body: { status: 'accepted', ticket_id: T, booking_id: 'b1' },
    });
    const r = await respondShare(client, S, true);
    expect(calls[0]?.path).toBe(`/api/ticket-shares/${S}/accept`);
    expect(calls[0]?.opts.method).toBe('POST');
    expect(calls[0]?.opts.idempotent).toBeUndefined();
    expect(r).toEqual({ ok: true, value: { status: 'accepted', ticketId: T, bookingId: 'b1' } });
  });

  it('decline: POSTs and maps the status', async () => {
    const { client, calls } = fakeRequester({ body: { status: 'declined' } });
    const r = await respondShare(client, S, false);
    expect(calls[0]?.path).toBe(`/api/ticket-shares/${S}/decline`);
    expect(r).toEqual({ ok: true, value: { status: 'declined' } });
  });

  it.each<ApiError>([
    { kind: 'notFound', code: 'not_found' },
    { kind: 'conflict', code: 'not_pending' },
    { kind: 'conflict', code: 'sharing_closed' },
    { kind: 'conflict', code: 'already_used' },
    { kind: 'conflict', code: 'sender_changed' },
    { kind: 'rateLimited' },
    { kind: 'unavailable', status: 503 },
  ])('passes the error through: %p', async (error) => {
    const { client } = fakeRequester({ error });
    expect(await respondShare(client, S, true)).toEqual({ ok: false, error });
  });

  it('a malformed body is a validation error', async () => {
    const { client } = fakeRequester({ body: { status: 'accepted' } });
    expect(await respondShare(client, S, true)).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
  });
});
