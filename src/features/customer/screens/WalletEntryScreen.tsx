import { Share2 } from 'lucide-react-native';
import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { Share, View } from 'react-native';

import { entryWords, stepTime } from '@/features/customer/domain/balance/entryWords';
import { useWalletEntry } from '@/features/customer/hooks/useBalance';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import type { ActivityDetail, WithdrawalPart } from '@/features/customer/schemas/balance';
import { FactRow } from '@/features/customer/ui/FactRow';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { EntryPicture } from '@/features/customer/ui/wallet/EntryPicture';
import { DOT, StateCard, StepDot } from '@/features/customer/ui/wallet/StateCard';
import { amountStyle } from '@/features/customer/ui/wallet/Transactions';
import { formatNaira } from '@/shared/lib/formatNaira';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Button, Card, Header, IconButton, Screen, Skeleton, Text } from '@/shared/ui';

const TITLES: ReadonlyMap<string, string> = new Map([
  ['withdrawal', 'Withdrawal'],
  ['added', 'Money added'],
  ['refund', 'Refund'],
  ['payment', 'Payment'],
  ['returned', 'Money returned'],
]);

export type WalletBooking = NonNullable<ActivityDetail['booking']>;

type Props = {
  userId: string;
  id: string;
  onBack: () => void;
  onOpenBooking: (booking: WalletBooking) => void;
  onHelp: () => void;
};

/** What the dot shows, for a screen reader. A finished step has its time. */
const SPOKEN: Partial<Record<string, string>> = {
  now: 'in progress',
  wait: 'waiting',
  next: 'not yet',
  back: 'came back',
};

function Steps({ steps, now }: { steps: ActivityDetail['steps']; now: number }) {
  return (
    <Card>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const at = stepTime(s.at, now);
        return (
          <View
            key={`${s.title}${String(i)}`}
            accessible
            accessibilityLabel={[s.title, at, SPOKEN[s.state]].filter((w) => w != null).join(', ')}
            style={{ flexDirection: 'row', gap: space.s5 }}
          >
            <View style={{ alignItems: 'center', width: DOT }}>
              <StepDot state={s.state} />
              {last ? null : (
                <View
                  style={{
                    flex: 1,
                    width: space.s2,
                    marginVertical: space.s2,
                    borderRadius: radius.r1,
                    backgroundColor: s.state === 'done' ? color.actionFill : color.border,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : space.s7 }}>
              <Text variant="bodyStrong">{s.title}</Text>
              {at === null ? null : (
                <Text variant="bodySm" tone="textMuted">
                  {at}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function Fact({ label, last, children }: { label: string; last?: boolean; children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.s5,
        minHeight: 56,
        borderBottomWidth: last === true ? 0 : borderWidth.hairline,
        borderBottomColor: color.border,
      }}
    >
      <Text variant="body" tone="textMuted" style={{ flexShrink: 1 }}>
        {label}
      </Text>
      {typeof children === 'string' ? (
        <Text variant="bodyStrong" align="right" tabular style={{ flexShrink: 1 }}>
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

const digits = (last4: string | null | undefined): string => (last4 == null ? '' : ` ••••${last4}`);

function partName({ destination, bank_name, source, last4, status }: WithdrawalPart): string {
  const place =
    destination === 'bank'
      ? `${bank_name ?? 'Your bank'}${digits(last4)}`
      : source === 'card'
        ? `Your card${digits(last4)}`
        : 'The account it came from';
  return ['failed', 'reversed'].includes(status) ? `${place}, came back` : place;
}

/** "To GTBank ••••4821", "To your card", or what it was for. */
function placeOf(entry: ActivityDetail, title: string): string | null {
  if (entry.title === title) return null;
  if (entry.kind !== 'withdrawal') return entry.title;
  return `To ${entry.title.replace(/^Your card/, 'your card').replace(/^The account/, 'the account')}`;
}

/** One transaction: how much, where it is, and what to tell us if something is wrong. */
export function WalletEntryScreen({ userId, id, onBack, onOpenBooking, onHelp }: Props) {
  const { entry, loading, gone, trying, refetch } = useWalletEntry(userId, id, useIsFocused());
  const now = useServerMinute();
  const title = entry === undefined ? 'Transaction' : (TITLES.get(entry.kind) ?? 'Adjustment');
  const header = <Header title={title} left={<BackButton onPress={onBack} />} />;

  if (entry === undefined)
    return (
      <Screen scroll header={header}>
        {loading ? (
          <View accessible accessibilityLabel="Loading this transaction" style={{ gap: space.s7 }}>
            <View style={{ alignItems: 'center', gap: space.s5 }}>
              <Skeleton height={56} width={56} radius="r3" />
              <Skeleton height={40} width={176} />
              <Skeleton height={20} width={144} />
            </View>
            <Skeleton height={192} radius="r4" />
          </View>
        ) : gone ? (
          <StateCard
            heading="We couldn’t find this transaction"
            line="Look for it in your wallet’s list."
          >
            <Button label="Back to my wallet" onPress={onBack} />
          </StateCard>
        ) : (
          <StateCard
            heading="We couldn’t load this transaction"
            line="Your money isn’t affected. Check your connection, then try again."
          >
            <Button
              label="Try again"
              loading={trying}
              onPress={() => {
                void refetch();
              }}
            />
          </StateCard>
        )}
      </Screen>
    );

  const words = entryWords(entry);
  const place = placeOf(entry, title);
  const { booking, parts, reference } = entry;
  return (
    <Screen scroll header={header} gap="section">
      <View style={{ alignItems: 'center', gap: space.s3 }}>
        <EntryPicture entry={entry} />
        <Text
          variant="displayLg"
          align="center"
          numberOfLines={1}
          shrinkToFit
          tabular
          style={words.tone === 'back' ? amountStyle('back') : undefined}
        >
          {words.amount}
        </Text>
        {place === null ? null : (
          <Text variant="body" tone="textSecondary" align="center">
            {place}
          </Text>
        )}
      </View>
      {entry.steps.length === 0 ? null : <Steps steps={entry.steps} now={now} />}
      <View>
        {parts.length > 1
          ? parts.map((part, i) => (
              <Fact key={i} label={partName(part)}>
                {formatNaira(part.amount)}
              </Fact>
            ))
          : null}
        {parts.length > 0 ? <Fact label="Transfer fee">Free</Fact> : null}
        {entry.kind === 'added' && entry.detail !== null && entry.detail !== '' ? (
          <Fact label="Paid">{entry.detail}</Fact>
        ) : null}
        <Fact label="Reference" last>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3, flexShrink: 1 }}
          >
            <Text variant="bodyStrong" selectable style={{ flexShrink: 1 }}>
              {reference}
            </Text>
            {/* The phone's own sheet copies it or sends it. */}
            <IconButton
              icon={Share2}
              accessibilityLabel="Copy or share the reference"
              onPress={() => {
                void Share.share({ message: reference }).catch(() => undefined);
              }}
            />
          </View>
        </Fact>
      </View>
      <View>
        {booking === null ? null : (
          <FactRow
            title="See your booking"
            ruled
            onPress={() => {
              onOpenBooking(booking);
            }}
            testID="wallet-entry-booking"
          />
        )}
        <HelpRow
          sub={`Something wrong? Tell us ${reference}`}
          onChat={onHelp}
          testID="wallet-entry-help"
        />
      </View>
    </Screen>
  );
}
