import { refundPolicyText, stayRefund } from '@/features/customer/domain/refundPolicy';

describe('refundPolicyText', () => {
  it('reads as the web does', () => {
    expect(refundPolicyText('strict', 'apartment')).toBe(
      'Full refund if you cancel at least 7 days before check-in. After that, 50% back, and nothing in the last 48 hours. Any caution deposit comes back in full.',
    );
    expect(refundPolicyText('first_night_48h', 'hotel')).toBe(
      'Full refund if you cancel at least 48 hours before check-in. After that, one night is charged and the rest is refunded.',
    );
    expect(refundPolicyText('flexible', 'event')).toBe(
      'Full refund if you cancel at least 24 hours before the event starts. After that, 50% back. You can’t cancel on the day of the event.',
    );
    expect(refundPolicyText('non_refundable', 'event')).toBe(
      'Non-refundable. You get nothing back if you cancel.',
    );
    expect(refundPolicyText(null, 'event')).toBe(
      'Full refund if you cancel before the day of the event.',
    );
    expect(refundPolicyText(null, 'hotel')).toBe('Full refund if you cancel before check-in.');
  });

  it('promises nothing when the policy wasn’t read or isn’t known', () => {
    expect(refundPolicyText(undefined, 'hotel')).toBeNull();
    expect(refundPolicyText('brand_new', 'hotel')).toBeNull();
  });
});

describe('stayRefund', () => {
  const at = (
    policy: string | null | undefined,
    now: string,
    kind: 'hotel' | 'apartment' = 'hotel',
    nights = 3,
  ) =>
    stayRefund({ policy, checkIn: '2027-01-22', checkInTime: null, nights, kind }, Date.parse(now));
  const EARLY = '2027-01-05T09:00:00Z';

  it('gives the last moment for a full refund, from 2 pm when no check-in time is set', () => {
    expect(at('first_night_48h', EARLY)).toEqual({
      title: 'Full refund until Wed 20 Jan, 2:00 pm',
      after: 'After that, one night is charged',
    });
    expect(at('strict', EARLY)?.title).toBe('Full refund until Fri 15 Jan, 2:00 pm');
  });

  it('says what is left once that has passed', () => {
    expect(at('moderate', '2027-01-20T09:00:00Z')?.title).toBe('50% back if you cancel');
    expect(at('strict', '2027-01-18T09:00:00Z')?.title).toBe('50% back if you cancel');
    expect(at('strict', '2027-01-21T09:00:00Z')?.title).toBe('No refund if you cancel now');
    expect(at('first_night_24h', '2027-01-22T09:00:00Z')?.title).toBe(
      'One night is charged if you cancel',
    );
  });

  it('a caution deposit always comes back', () => {
    expect(at('non_refundable', EARLY, 'apartment')).toEqual({
      title: 'No refunds',
      after: 'Any caution deposit comes back in full',
    });
    expect(at('flexible', EARLY, 'apartment')?.after).toBe(
      'After that, 50% back. Any caution deposit comes back in full',
    );
  });

  it('still says the terms after check-in time, while the server still takes a cancel', () => {
    const TONIGHT = '2027-01-22T16:00:00Z';
    expect(at('non_refundable', TONIGHT)?.title).toBe('No refunds');
    expect(at('flexible', TONIGHT)?.title).toBe('50% back if you cancel');
    expect(at('strict', TONIGHT)?.title).toBe('No refund if you cancel now');
    expect(at(null, TONIGHT)?.title).toBe('Full refund if you cancel today');
  });

  it('one night charged is the whole of a one-night stay', () => {
    expect(at('first_night_24h', EARLY, 'hotel', 1)?.after).toBe(
      'After that, your night isn’t refunded',
    );
    expect(at('first_night_24h', '2027-01-22T09:00:00Z', 'hotel', 1)?.title).toBe(
      'Your night isn’t refunded if you cancel',
    );
  });

  it('promises nothing it can’t check', () => {
    expect(at(undefined, EARLY)).toBeNull();
    expect(at('brand_new', EARLY)).toBeNull();
    expect(at('flexible', '2027-01-22T23:30:00Z')).toBeNull();
    expect(at(null, EARLY)?.title).toBe('Full refund if you cancel before check-in');
  });
});
