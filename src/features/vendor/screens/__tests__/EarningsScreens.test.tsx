import { fireEvent, render, screen } from '@testing-library/react-native';

import { sampleEarnings } from '@/features/vendor/api/sampleEarnings';
import type { Earnings } from '@/features/vendor/domain/earnings';
import { EarningsScreen } from '@/features/vendor/screens/EarningsScreen';

const NOW = Date.parse('2026-11-29T07:20:00Z');
const noop = () => undefined;
const labels = { thisMonth: '1–29 Nov', lastMonth: '1–29 Oct' };
const ready = (earnings: Earnings, refresh: () => void = noop) => ({
  status: 'ready' as const,
  earnings,
  refreshing: false,
  refresh,
});
const quote = (payoutAccount: Earnings['payoutAccount']): Earnings => ({
  ...sampleEarnings('logistics', NOW),
  payoutAccount,
});

describe('EarningsScreen', () => {
  it('quote vendors: the month, the balance, what’s held, every payment, and how payouts happen', async () => {
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready(sampleEarnings('logistics', NOW))}
      />,
    );
    expect(screen.getByLabelText('Balance, ₦326,500. Yours now')).toBeTruthy();
    expect(screen.getByLabelText('On hold, ₦86,000. Until 2 customers confirm')).toBeTruthy();
    expect(screen.getByText('To GTBank ••42')).toBeTruthy();
    expect(screen.getByText('−₦150,000')).toBeTruthy();
    expect(screen.getByText('Bookhushly sends your earnings to your bank account.')).toBeTruthy();
    expect(screen.getByText('Paid to GTBank •••• 0042')).toBeTruthy();
  });

  it('withdraw is gone (web #274): no button, no sheet', async () => {
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready(sampleEarnings('security', NOW))}
      />,
    );
    expect(screen.queryByTestId('vendor-withdraw')).toBeNull();
    expect(screen.queryByText(/withdraw/i)).toBeNull();
  });

  it('no payout account: says where to add one', async () => {
    const onOpenWeb = jest.fn();
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={onOpenWeb}
        state={ready(quote({ state: 'none' }))}
      />,
    );
    expect(screen.getByText('Add a payout account on bookhushly.com')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open bookhushly.com'));
    expect(onOpenWeb).toHaveBeenCalled();
  });

  it('accounts but no default: says to choose one', async () => {
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready(quote({ state: 'noDefault' }))}
      />,
    );
    expect(screen.getByText('Choose a default payout account on bookhushly.com')).toBeTruthy();
  });

  it('a payout account that couldn’t be read says try again, never “no account”', async () => {
    const refresh = jest.fn();
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready(quote({ state: 'unknown' }), refresh)}
      />,
    );
    expect(screen.getByText('Couldn’t load your payout account. Try again.')).toBeTruthy();
    expect(screen.queryByText(/Add a payout account/)).toBeNull();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refresh).toHaveBeenCalled();
  });

  it('a vendor the server won’t pay out right now is told why, never “try again”', async () => {
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready(quote({ state: 'refused' }))}
      />,
    );
    expect(
      screen.getByText(
        'Your vendor account isn’t active, so payouts are paused. Check bookhushly.com.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('bank rail: a payout account that couldn’t be read never reads as “add your bank details”', async () => {
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready({ ...sampleEarnings('hotel', NOW), payoutAccount: { state: 'unknown' } })}
      />,
    );
    expect(screen.getByText('Couldn’t load your payout account. Try again.')).toBeTruthy();
    expect(screen.queryByText(/Add your bank details/)).toBeNull();
  });

  it('hotels, apartments and events are paid to their bank by Paystack', async () => {
    await render(
      <EarningsScreen
        labels={labels}
        onOpenWeb={noop}
        state={ready(sampleEarnings('hotel', NOW))}
      />,
    );
    expect(
      screen.getByText('Paystack pays your share to Access Bank •••• 0417 after each booking.'),
    ).toBeTruthy();
  });

  it('a failed load says the money is safe', async () => {
    await render(
      <EarningsScreen labels={labels} onOpenWeb={noop} state={{ status: 'error', retry: noop }} />,
    );
    expect(
      screen.getByText('Your money is safe. Check your connection and try again.'),
    ).toBeTruthy();
  });
});
