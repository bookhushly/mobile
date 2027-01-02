import { Clock, Lock, Mail, Undo2 } from 'lucide-react-native';
import { View } from 'react-native';

import type { WalletStep } from '@/features/customer/domain/checkout/walletChoice';
import type { PriceLine } from '@/features/customer/domain/checkout/reviewText';
import type { RefundNote } from '@/features/customer/domain/refundPolicy';
import { FactRow } from '@/features/customer/ui/FactRow';
import { openWeb, WEB_DASHBOARD } from '@/features/customer/ui/links';
import { PriceDetails } from '@/features/customer/ui/checkout/PriceDetails';
import { space } from '@/shared/theme';
import { Button, formatNaira, Icon, Text, TextLink, useAnnounce } from '@/shared/ui';

type ReviewProps = {
  event: boolean;
  /** The guest email the booking was made with (read-only, P16). */
  email: string;
  price: { lines: PriceLine[]; discountIncluded: number | null } | null;
  total: number;
  charge: PriceLine | null;
  /** The service charge couldn't be read: the total is shown without it. */
  chargeUnknown: boolean;
  /** The charge isn't known yet: Pay waits, and the screen says so. */
  chargeChecking: boolean;
  /** What comes back if they cancel; null when it can't be said for certain. */
  refund: RefundNote | null;
  /** The booking, and its refund terms, couldn't be read. */
  termsUnread: boolean;
  onReadTerms: () => void;
  /** Stays: "7:42 pm"; null for events. */
  holdUntil: string | null;
  /** Paystack is still clearing a payment for this booking (V4). */
  clearing: boolean;
  /** It was taken, and our team is checking it. Comes with `clearing`. */
  taken: boolean;
};

/** Review: who it is for, what comes back, and the price when there is more to it than one line. */
export function PayReview({
  event,
  email,
  price,
  total,
  charge,
  chargeUnknown,
  chargeChecking,
  refund,
  termsUnread,
  onReadTerms,
  holdUntil,
  clearing,
  taken,
}: ReviewProps) {
  const broken = price !== null || charge !== null || chargeUnknown || chargeChecking;
  return (
    <>
      <View>
        <FactRow
          icon={Mail}
          title={event ? `Tickets go to ${email}` : `Confirmation goes to ${email}`}
          sub="And to Bookings in the app"
          ruled={refund !== null || termsUnread || holdUntil !== null || clearing}
          testID="pay-details"
        />
        {termsUnread ? (
          <FactRow
            icon={Undo2}
            title="We couldn’t load the refund terms"
            sub="Check what you get back if you cancel before you pay"
            below={<TextLink label="Try again" onPress={onReadTerms} />}
            ruled={holdUntil !== null || clearing}
            testID="pay-terms-unread"
          />
        ) : null}
        {refund === null ? null : (
          <FactRow
            icon={Undo2}
            title={refund.title}
            sub={refund.after}
            ruled={holdUntil !== null || clearing}
            testID="pay-refund"
          />
        )}
        {holdUntil === null ? null : (
          <FactRow
            icon={Clock}
            title={`We’re holding this for you until ${holdUntil}`}
            ruled={clearing}
            testID="pay-hold"
          />
        )}
        {clearing ? (
          <FactRow
            icon={Clock}
            title={
              taken
                ? 'We’ve got your payment, but something doesn’t match'
                : 'An earlier payment is still going through'
            }
            sub={
              taken
                ? 'Our team is checking it, so please don’t pay again'
                : 'Paying again now could charge you twice'
            }
            testID="pay-provider-pending"
          />
        ) : null}
      </View>
      {broken ? (
        <PriceDetails
          lines={price?.lines ?? null}
          discountIncluded={price?.discountIncluded ?? null}
          total={total}
          charge={charge}
          chargeUnknown={chargeUnknown}
          chargeChecking={chargeChecking}
          testID="price-details"
        />
      ) : null}
    </>
  );
}

type CancelProps = {
  onCancel: () => void;
  /** Checking and cancelling (G1). */
  cancelling: boolean;
  /** Why it didn't cancel (G1). */
  error: string | null;
  disabled: boolean;
};

/** Only offered when leaving would cancel the booking anyway (P7). */
export function PayCancel({ onCancel, cancelling, error, disabled }: CancelProps) {
  useAnnounce(error);
  return (
    <View style={{ alignItems: 'center' }}>
      {error === null ? null : (
        <Text
          variant="bodySm"
          align="center"
          accessibilityLiveRegion="polite"
          testID="pay-cancel-error"
        >
          {error}
        </Text>
      )}
      <TextLink
        label={cancelling ? 'Cancelling…' : 'Cancel this booking'}
        tone="quiet"
        disabled={cancelling || disabled}
        onPress={onCancel}
        testID="pay-cancel"
      />
    </View>
  );
}

type FooterProps = {
  /** Null while the service charge is still being read. */
  payable: number | null;
  starting: boolean;
  canPay: boolean;
  /** CHECKOUT_PAYMENTS_ENABLED: off keeps the 4a web hand-off in place of Pay. */
  payInApp: boolean;
  /** The wallet is picked: what its button does. */
  wallet: WalletStep | null;
  onPay: () => void;
  onAdd: () => void;
};

export function PayFooter({
  payable,
  starting,
  canPay,
  payInApp,
  wallet,
  onPay,
  onAdd,
}: FooterProps) {
  return (
    <View style={{ gap: space.s3 }} testID="pay-footer">
      <View
        accessible
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.s3,
        }}
      >
        {payInApp && wallet === null ? <Icon as={Lock} size="sm" tone="textSecondary" /> : null}
        <View style={{ flexShrink: 1 }}>
          <Text variant="bodySm" tone="textSecondary" align={wallet === null ? 'left' : 'center'}>
            {wallet !== null
              ? wallet.note
              : payInApp
                ? 'You’ll pay on Paystack’s secure page'
                : 'Finish paying on bookhushly.com'}
          </Text>
        </View>
      </View>
      {payInApp && wallet?.action === 'add' ? (
        <Button
          label={`Add ${formatNaira(wallet.amount)}`}
          // While the new balance is read: the old one would have them add twice.
          loading={starting}
          disabled={!canPay}
          onPress={onAdd}
          testID="pay-add"
        />
      ) : payInApp ? (
        <Button
          label={payable === null ? 'Pay' : `Pay ${formatNaira(payable)}`}
          loading={starting}
          disabled={!canPay}
          onPress={onPay}
          testID="pay-button"
        />
      ) : (
        // P2: payments switched off: the 4a hand-off, as on the booking details screen.
        <Button
          label="Pay on bookhushly.com"
          onPress={() => {
            openWeb(WEB_DASHBOARD);
          }}
          testID="pay-on-web"
        />
      )}
    </View>
  );
}
