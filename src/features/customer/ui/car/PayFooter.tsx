import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { CarPayState } from '@/features/customer/hooks/useCarPayment';
import { PAYMENT_TAKEN } from '@/features/customer/domain/checkout/walletPay';
import type { WalletStep } from '@/features/customer/domain/checkout/walletChoice';
import { formatNaira } from '@/shared/lib/formatNaira';
import { space } from '@/shared/theme';
import { Banner, Button, Text } from '@/shared/ui';

const PAY_WORDS: Partial<Record<CarPayState['kind'], string>> = {
  checking: 'Checking your payment…',
  notYet:
    'Your payment isn’t confirmed yet. Don’t pay again: this page updates when it is. Check again in a minute.',
  failed: 'The payment didn’t go through and you weren’t charged. You can try again.',
  refunded:
    'Your payment arrived after this request had closed, so it’s being refunded to you. Nothing else is needed from you.',
};

type Props = {
  state: CarPayState;
  /** The quote plus any service charge. */
  amount: number | null;
  /** How the amount is made up, or that the payment page will say. */
  note: string | null;
  /** The wallet is picked: what its button does. */
  wallet: WalletStep | null;
  /** The checkout is about to open, or the balance is being read again after money came in. */
  waiting: boolean;
  onPay: () => void;
  onAdd: () => void;
  onCheckAgain: () => void;
  /** Our team has to look at the payment: how to reach them. */
  onReport: () => void;
  /** Cancel, when it's allowed (never while a payment may be under way). */
  cancel: ReactNode;
};

/** A chosen quote's footer: where the payment stands, the total above (owner's rule: never in
 * the button), then Pay (or Check again). */
export function PayFooter({
  state,
  amount,
  note,
  wallet,
  waiting,
  onPay,
  onAdd,
  onCheckAgain,
  onReport,
  cancel,
}: Props) {
  const taken = state.kind === 'notYet' && state.taken === true;
  const words =
    state.kind === 'error'
      ? state.words
      : taken
        ? PAYMENT_TAKEN
        : state.kind === 'refunded' && state.wallet !== undefined
          ? `This was cancelled, and your money is ${state.wallet === 'back' ? 'back in' : 'on its way back to'} your wallet.`
          : PAY_WORDS[state.kind];
  const idle = state.kind === 'idle' || state.kind === 'failed' || state.kind === 'error';
  return (
    <View style={{ gap: space.s3 }}>
      {words === undefined ? null : <Banner tone="neutral" message={words} />}
      {amount === null || state.kind === 'notYet' || state.kind === 'refunded' ? null : (
        <View style={{ gap: space.s2 }}>
          <Text variant="title" tabular testID="car-pay-total">
            {formatNaira(amount)}
          </Text>
          {note === null ? null : (
            <Text variant="bodySm" tone="textSecondary">
              {note}
            </Text>
          )}
          {wallet === null || !idle ? null : (
            <Text variant="bodySm" tone="textSecondary" testID="car-pay-wallet">
              {wallet.note}
            </Text>
          )}
        </View>
      )}
      {state.kind === 'refunded' ? null : state.kind === 'notYet' ? (
        <Button
          label="Check again"
          variant="secondary"
          onPress={onCheckAgain}
          testID="car-check-again"
        />
      ) : wallet?.action === 'add' && idle && !waiting ? (
        <Button label={`Add ${formatNaira(wallet.amount)}`} onPress={onAdd} testID="car-pay-add" />
      ) : (
        <Button
          label="Pay"
          accessibilityLabel={amount === null ? 'Pay' : `Pay ${formatNaira(amount)}`}
          loading={
            waiting ||
            state.kind === 'starting' ||
            state.kind === 'inBrowser' ||
            state.kind === 'checking'
          }
          disabled={state.kind === 'paid'}
          onPress={onPay}
          testID="car-pay"
        />
      )}
      {taken ? (
        <Button
          label="Report a problem"
          variant="ghost"
          onPress={onReport}
          testID="car-pay-report"
        />
      ) : null}
      {cancel}
    </View>
  );
}
