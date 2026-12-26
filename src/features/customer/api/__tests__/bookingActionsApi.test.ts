import {
  cancelBooking,
  fetchCancelQuote,
  requestRefund,
  transferTickets,
} from '@/features/customer/api/bookingActionsApi';
import { cancelBody } from '@/features/customer/schemas/actions';

import { fakeRequester } from './fakeRequester';

describe('cancelBooking', () => {
  it.each(['event', 'hotel', 'apartment'] as const)(
    'POSTs /api/bookings/%s/{id}/cancel with no body, never idempotent',
    async (kind) => {
      const { client, calls } = fakeRequester({ body: { success: true, refunded: false } });
      await cancelBooking(client, kind, 'b/1');
      expect(calls[0]?.path).toBe(`/api/bookings/${kind}/b%2F1/cancel`);
      expect(calls[0]?.opts.method).toBe('POST');
      expect(calls[0]?.opts.schema).toBe(cancelBody);
      expect('body' in (calls[0]?.opts ?? {})).toBe(false);
      expect('idempotent' in (calls[0]?.opts ?? {})).toBe(false);
    },
  );

  it.each([
    ['event, card', { refunded: true, refund_method: 'paystack' }, true, 'paymentMethod'],
    ['apartment, crypto', { refunded: true, refund_method: 'wallet' }, true, 'wallet'],
    [
      'a method this version does not know',
      { refunded: true, refund_method: 'voucher' },
      true,
      null,
    ],
    [
      'hotel, card',
      {
        refund_initiated: true,
        refund_message: 'A refund of ₦52,500 is on its way to your original payment method.',
      },
      true,
      'paymentMethod',
    ],
    [
      'hotel, crypto',
      {
        refund_initiated: true,
        refund_message: '₦52,500 has been returned to your Bookhushly wallet.',
      },
      true,
      'wallet',
    ],
    [
      'hotel, a sentence it does not know',
      { refund_initiated: true, refund_message: 'Refund has been queued' },
      true,
      null,
    ],
    ['hotel, nothing sent', { refund_initiated: false }, false, null],
    ['a failed refund went nowhere', { refunded: false, refund_method: 'wallet' }, false, null],
  ] as const)('reads where the refund went: %s', async (_name, body, refunded, refundTo) => {
    const { client } = fakeRequester({ body: { success: true, ...body } });
    expect(await cancelBooking(client, 'hotel', 'b1')).toEqual({
      ok: true,
      value: { refunded, refundTo, refundAmount: null },
    });
  });
});

describe('the refund quote', () => {
  it('GETs the amounts, and the cancel sends the one that was shown', async () => {
    const { client, calls } = fakeRequester({
      body: {
        paid_amount: 300000,
        refund_amount: 150000,
        kept_amount: 150000,
        refund_policy: null,
      },
    });
    expect(await fetchCancelQuote(client, 'hotel', 'b/1')).toEqual({
      ok: true,
      value: { paid: 300000, refund: 150000, policy: null },
    });
    expect(calls[0]?.path).toBe('/api/bookings/hotel/b%2F1/cancel');
    expect(calls[0]?.opts.method).toBeUndefined();
    const post = fakeRequester({ body: { success: true } });
    await cancelBooking(post.client, 'hotel', 'b1', 0);
    expect(post.calls[0]?.opts.body).toEqual({ expected_refund: 0 });
  });

  it('a server without quotes (405) is null; any other failure stays one', async () => {
    const old = fakeRequester({ error: { kind: 'unknown', status: 405 } });
    expect(await fetchCancelQuote(old.client, 'event', 'b1')).toEqual({ ok: true, value: null });
    const down = fakeRequester({ error: { kind: 'unavailable', status: 503 } });
    expect((await fetchCancelQuote(down.client, 'event', 'b1')).ok).toBe(false);
  });
});

describe('requestRefund', () => {
  it('POSTs exactly {booking_id, reason} (trimmed)', async () => {
    const { client, calls } = fakeRequester({ body: { refund_request: { id: 'rr1', x: 1 } } });
    expect(await requestRefund(client, 'b1', '  Can’t make it  ')).toEqual({
      ok: true,
      value: { id: 'rr1' },
    });
    expect(calls[0]?.path).toBe('/api/refunds/request');
    expect(calls[0]?.opts.method).toBe('POST');
    expect(calls[0]?.opts.body).toEqual({ booking_id: 'b1', reason: 'Can’t make it' });
    expect('idempotent' in (calls[0]?.opts ?? {})).toBe(false);
  });

  it.each(['', '   ', 'x'.repeat(501)])('an empty or long reason is never sent', async (reason) => {
    const { client, calls } = fakeRequester({ body: {} });
    expect(await requestRefund(client, 'b1', reason)).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
    expect(calls).toHaveLength(0);
  });

  it('500 characters is allowed', async () => {
    const { client, calls } = fakeRequester({ body: { refund_request: { id: 'rr1' } } });
    await requestRefund(client, 'b1', 'x'.repeat(500));
    expect(calls).toHaveLength(1);
  });
});

describe('transferTickets', () => {
  it('POSTs exactly {new_email}, trimmed and lowercased', async () => {
    const { client, calls } = fakeRequester({ body: { transferred_to: 'bola@example.com' } });
    expect(await transferTickets(client, 'b/1', ' Bola@Example.com ')).toEqual({
      ok: true,
      value: { transferredTo: 'bola@example.com' },
    });
    expect(calls[0]?.path).toBe('/api/bookings/event/b%2F1/transfer');
    expect(calls[0]?.opts.method).toBe('POST');
    expect(calls[0]?.opts.body).toEqual({ new_email: 'bola@example.com' });
    expect('idempotent' in (calls[0]?.opts ?? {})).toBe(false);
  });

  it.each(['', 'bola', 'bola@'])('an invalid email %p is never sent', async (email) => {
    const { client, calls } = fakeRequester({ body: {} });
    expect(await transferTickets(client, 'b1', email)).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
    expect(calls).toHaveLength(0);
  });
});
