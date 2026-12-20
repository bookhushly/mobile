import { accountLabel, activityLine, type Activity } from '@/features/vendor/domain/earnings';

describe('accountLabel', () => {
  it('the bank and the last four digits only', () => {
    expect(accountLabel({ bankName: 'GTBank', last4: '1234' })).toBe('GTBank •••• 1234');
  });
});

describe('activityLine', () => {
  const a = (over: Partial<Activity>): Activity => ({
    id: 'a',
    kind: 'payout',
    title: 'Parcel to V.I.',
    at: '2026-11-24T10:00:00Z',
    amount: 22_500,
    status: 'completed',
    ...over,
  });
  it('payouts and withdrawals, in words with their state', () => {
    expect(activityLine(a({}))).toBe('Tue 24 Nov · customer confirmed');
    expect(activityLine(a({ kind: 'withdrawal', status: 'pending' }))).toBe(
      'Tue 24 Nov · being checked by Bookhushly',
    );
    expect(activityLine(a({ kind: 'withdrawal', status: 'processing' }))).toBe(
      'Tue 24 Nov · on its way',
    );
    expect(activityLine(a({ kind: 'withdrawal', status: 'completed' }))).toBe('Tue 24 Nov · sent');
    expect(activityLine(a({ kind: 'withdrawal', status: 'failed' }))).toBe(
      'Tue 24 Nov · didn’t go through, money returned',
    );
    expect(activityLine(a({ kind: 'bankPayout' }))).toBe('Tue 24 Nov · paid to your bank');
  });
});
