import { Landmark } from 'lucide-react-native';
import { View } from 'react-native';

import { accountLabel, type Earnings, type PayoutAccount } from '@/features/vendor/domain/earnings';
import { MonthCard } from '@/features/vendor/ui/MonthCard';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Banner, Button, formatNaira, Icon, Text } from '@/shared/ui';

function MoneyRow({
  label,
  detail,
  value,
  first,
}: {
  label: string;
  detail: string;
  value: number;
  first: boolean;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${formatNaira(value)}. ${detail}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s4,
        paddingVertical: space.s5,
        borderTopWidth: first ? 0 : borderWidth.hairline,
        borderTopColor: color.border,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: space.s1 }}>
        <Text variant="label" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" tone="textSecondary" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Text variant="title" tabular numberOfLines={1}>
        {formatNaira(value)}
      </Text>
    </View>
  );
}

/** Where Bookhushly pays the wallet out. A failed read says so; it is never "no account". */
function PayoutAccountRow({
  account,
  onOpenWeb,
  onRetry,
}: {
  account: PayoutAccount;
  onOpenWeb: () => void;
  onRetry: () => void;
}) {
  if (account.state === 'set')
    return (
      <View style={{ flexDirection: 'row', gap: space.s4, alignItems: 'center' }}>
        <Icon as={Landmark} size="md" />
        <Text variant="bodySm" style={{ flex: 1 }}>
          {`Paid to ${accountLabel(account)}`}
        </Text>
      </View>
    );
  if (account.state === 'unknown')
    return (
      <View style={{ gap: space.s3 }}>
        <Text variant="bodySm" tone="textSecondary">
          Couldn’t load your payout account. Try again.
        </Text>
        <Button label="Try again" variant="secondary" onPress={onRetry} />
      </View>
    );
  if (account.state === 'refused')
    return (
      <View style={{ gap: space.s3 }}>
        <Text variant="bodySm">
          Your vendor account isn’t active, so payouts are paused. Check bookhushly.com.
        </Text>
        <Button label="Open bookhushly.com" variant="secondary" onPress={onOpenWeb} />
      </View>
    );
  return (
    <View style={{ gap: space.s3 }}>
      <Text variant="bodySm">
        {account.state === 'none'
          ? 'Add a payout account on bookhushly.com'
          : 'Choose a default payout account on bookhushly.com'}
      </Text>
      <Button label="Open bookhushly.com" variant="secondary" onPress={onOpenWeb} />
    </View>
  );
}

type Props = {
  earnings: Earnings;
  labels: { thisMonth: string; lastMonth: string };
  onOpenWeb: () => void;
  /** Reads Earnings again (the payout account couldn't be read). */
  onRetry: () => void;
};

/** The top of Earnings: the month, the balance and what's held, where it's paid. */
export function EarningsSummary({ earnings: e, labels, onOpenWeb, onRetry }: Props) {
  const w = e.wallet;
  return (
    <View style={{ gap: space.s6, paddingBottom: space.s4 }}>
      <Text variant="titleLg" accessibilityRole="header">
        Earnings
      </Text>
      <MonthCard
        now={e.month.now}
        then={e.month.then}
        daysInMonth={e.month.daysInMonth}
        thisMonth={labels.thisMonth}
        lastMonth={labels.lastMonth}
      />
      {w === null ? null : (
        <View
          style={{
            backgroundColor: color.wash,
            borderRadius: radius.r4,
            paddingHorizontal: space.s5,
          }}
        >
          <MoneyRow label="Balance" detail="Yours now" value={w.available} first />
          <MoneyRow
            label="On hold"
            detail={
              w.heldJobs === 0
                ? 'Nothing waiting'
                : `Until ${String(w.heldJobs)} ${w.heldJobs === 1 ? 'customer confirms' : 'customers confirm'}`
            }
            value={w.held}
            first={false}
          />
        </View>
      )}
      {e.rail === 'wallet' ||
      e.payoutAccount.state === 'unknown' ||
      e.payoutAccount.state === 'refused' ? (
        // A failed or refused read says so on either rail; never "add your bank details".
        <PayoutAccountRow account={e.payoutAccount} onOpenWeb={onOpenWeb} onRetry={onRetry} />
      ) : e.payoutAccount.state !== 'set' ? (
        <>
          <Banner
            tone="neutral"
            title="Add your bank details to be paid"
            message="Bookhushly can’t send your money until your settlement account is set up on bookhushly.com."
          />
          <Button label="Open bookhushly.com" variant="secondary" onPress={onOpenWeb} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.s4, alignItems: 'center' }}>
          <Icon as={Landmark} size="md" />
          <Text variant="bodySm" style={{ flex: 1 }}>
            {`Paystack pays your share to ${accountLabel(e.payoutAccount)} after each booking.`}
          </Text>
        </View>
      )}
      <Text variant="headline" accessibilityRole="header">
        Activity
      </Text>
    </View>
  );
}
