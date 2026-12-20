import { otherRefusal } from '@/features/vendor/hooks/vendorErrors';

describe('otherRefusal', () => {
  it.each(['auto_payout', 'manual_payout_admin'])(
    'a 409 %s (withdraw retired, web #274) is a refusal in plain words, not “couldn’t reach”',
    (code) => {
      expect(otherRefusal({ kind: 'conflict', code })).toEqual({
        title: 'Bookhushly pays you out',
        message: 'Bookhushly sends your earnings to your bank account.',
        transient: false,
      });
    },
  );

  it('a 503 is not a refusal', () => {
    expect(otherRefusal({ kind: 'unavailable', status: 503 })).toBeNull();
  });
});
