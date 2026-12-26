import { refundPolicyText } from '@/features/customer/domain/refundPolicy';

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
