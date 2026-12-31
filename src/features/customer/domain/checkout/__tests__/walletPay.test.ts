import type { WalletPaid } from '@/features/customer/schemas/checkout';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';
import { walletPayAnswer } from '../walletPay';

const says = (status: number, code?: string, more: object = {}) =>
  err<ApiError>(
    errorFromResponse(status, { code, error: 'The reason.', ...more }, { get: () => null }),
  );
const paid = (status: string) =>
  ok<WalletPaid>({ success: true, payment: { reference: 'H1', status } });
const back = (status: string) => ok<WalletPaid>({ success: false, refunded: true, status });

describe('walletPayAnswer', () => {
  it('paid, or taken and still being confirmed', () => {
    expect(walletPayAnswer(paid('completed'))).toEqual({
      next: 'confirm',
      reference: 'H1',
      finished: true,
    });
    expect(walletPayAnswer(paid('processing'))).toMatchObject({ next: 'confirm', finished: false });
  });

  it('cancelled while it was being paid for', () => {
    expect(walletPayAnswer(back('refunded'))).toEqual({ next: 'refunded', pending: false });
    expect(walletPayAnswer(back('refund_pending'))).toEqual({ next: 'refunded', pending: true });
  });

  it('something changed: look at it again, nothing was taken', () => {
    const short = walletPayAnswer(says(402, 'insufficient_balance', { short_by: 8000 }));
    expect(short).toEqual({
      next: 'look_again',
      words: 'Your wallet is ₦8,000 short for this. Nothing was taken.',
    });
    expect(walletPayAnswer(says(402, 'insufficient_balance'))).toMatchObject({
      words: 'There isn’t enough in your wallet for this. Nothing was taken.',
    });
    expect(walletPayAnswer(says(409, 'price_changed'))).toMatchObject({ next: 'look_again' });
    // Never a button that says "check" and pays.
    expect(walletPayAnswer(says(409, 'payment_in_progress'))).toEqual({
      next: 'look_again',
      words: 'The reason.',
    });
    expect(walletPayAnswer(says(401))).toMatchObject({ next: 'look_again' });
  });

  it('already paid is checked, never paid again', () => {
    expect(walletPayAnswer(says(409, 'already_paid'))).toEqual({ next: 'already_paid' });
  });

  it.each([
    [409, 'event_ended'],
    [409, 'test_listing'],
    [409, 'booking_total_invalid'],
    [409, 'offer_amount_invalid'],
    [409, 'no_accepted_offer'],
    [400, 'not_ready'],
    [400, 'bad_request'],
    [403, 'wallet_locked'],
    [403, 'vendor_account'],
  ])('%i %s is refused in the server’s words, and nothing was taken', (status, code) => {
    expect(walletPayAnswer(says(status, code))).toEqual({
      next: 'stop',
      words: 'The reason. Nothing was taken.',
      over: false,
    });
  });

  it('words the refusals the server doesn’t, and says when the booking is over', () => {
    expect(walletPayAnswer(says(409, 'booking_cancelled'))).toMatchObject({
      next: 'stop',
      over: true,
    });
    expect(walletPayAnswer(says(403, 'forbidden'))).toMatchObject({
      words: 'This booking belongs to another account. Nothing was taken.',
    });
    expect(walletPayAnswer(says(404, 'not_found'))).toMatchObject({
      words: 'We couldn’t find this booking. Nothing was taken.',
    });
  });

  const lost: ApiError[] = [
    { kind: 'network' },
    { kind: 'timeout' },
    { kind: 'validation' },
    { kind: 'aborted' },
    { kind: 'notFound' },
    errorFromResponse(500, null, { get: () => null }),
    errorFromResponse(503, { code: 'payment_unknown' }, { get: () => null }),
  ];
  it.each(lost)('no clear answer (%j) is not known, never a refusal', (e) => {
    const said = walletPayAnswer(err(e));
    expect(said).toMatchObject({ next: 'try_again', unsure: true });
    expect('words' in said && said.words).toMatch(/won’t be charged twice/);
    expect('words' in said && said.words).not.toMatch(/refus|declin|fail|Nothing was taken/i);
  });

  it('says nothing was taken only when that is known', () => {
    for (const code of ['unavailable', 'listing_check_failed']) {
      expect(walletPayAnswer(says(503, code))).toMatchObject({ next: 'try_again', unsure: false });
      const second = walletPayAnswer(says(503, code), { unsure: true });
      expect(second).toMatchObject({ next: 'try_again', unsure: true });
      expect('words' in second && second.words).not.toMatch(/Nothing was taken/);
    }
    expect(walletPayAnswer(says(429, 'rate_limited'))).toMatchObject({ unsure: false });
    expect(walletPayAnswer(says(429, 'rate_limited'), { unsure: true })).toMatchObject({
      unsure: true,
    });
  });
});
