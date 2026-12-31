import { Pressable, useWindowDimensions, View } from 'react-native';

import { rowWords, type EntryTone } from '@/features/customer/domain/balance/entryWords';
import type { Activity } from '@/features/customer/schemas/balance';
import { TransactionsSkeleton } from '@/features/customer/ui/wallet/BalanceHeader';
import { EntryPicture } from '@/features/customer/ui/wallet/EntryPicture';
import { borderWidth, color, largeTextScale, radius, space } from '@/shared/theme';
import { Button, Text } from '@/shared/ui';

/** How an amount looks: money in is green, money not theirs yet is quiet, returned is struck out. */
export const amountStyle = (tone: EntryTone) => ({
  color:
    tone === 'in' ? color.wallet.amountIn : tone === 'out' ? color.textPrimary : color.textMuted,
  ...(tone === 'back' ? { textDecorationLine: 'line-through' as const } : {}),
});

const PRESS_IN = 12;
/** Beside the title there is room for about this much of an amount on a small phone. */
const NARROW = 340;
const LONG_AMOUNT = 10;

function Row({
  entry,
  now,
  last,
  onOpen,
}: {
  entry: Activity;
  now: number;
  last: boolean;
  onOpen: (id: string) => void;
}) {
  const words = rowWords(entry, now);
  const { width, fontScale } = useWindowDimensions();
  const under =
    fontScale >= largeTextScale ||
    (width / fontScale < NARROW && words.amount.length > LONG_AMOUNT);
  const amount = (
    <Text variant="bodyStrong" tabular style={amountStyle(words.tone)}>
      {words.amount}
    </Text>
  );
  return (
    <Pressable
      testID="wallet-entry"
      accessibilityRole="button"
      accessibilityLabel={[words.title, words.line, words.amount]
        .filter((w) => w !== '')
        .join(', ')}
      onPress={() => {
        onOpen(entry.id);
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s5,
        paddingLeft: space.s5,
        backgroundColor: pressed ? color.wash : undefined,
      })}
    >
      <EntryPicture entry={entry} />
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s3,
          paddingVertical: PRESS_IN,
          paddingRight: space.s5,
          borderBottomWidth: last ? 0 : borderWidth.hairline,
          borderBottomColor: color.border,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {words.title}
          </Text>
          {under ? amount : null}
          <Text variant="bodySm" tone="textMuted">
            {words.line}
          </Text>
        </View>
        {under ? null : amount}
      </View>
    </Pressable>
  );
}

type Props = {
  entries: readonly Activity[] | undefined;
  failed: boolean;
  now: number;
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
  onMore: () => void;
  onRetry: () => void;
  onOpen: (id: string) => void;
};

/** One list in one card, newest first. */
export function Transactions(p: Props) {
  const inset = { paddingHorizontal: space.s5, paddingBottom: space.s5 };
  return (
    <View
      style={{
        borderWidth: borderWidth.hairline,
        borderColor: color.border,
        borderRadius: radius.r4,
        overflow: 'hidden',
      }}
    >
      <View style={{ paddingHorizontal: space.s5, paddingTop: space.s5, paddingBottom: space.s2 }}>
        <Text variant="title" accessibilityRole="header">
          Transactions
        </Text>
      </View>
      {p.entries !== undefined ? (
        p.entries.length === 0 ? (
          <View style={inset}>
            <Text variant="bodySm" tone="textSecondary">
              Refunds, payments and withdrawals will be listed here.
            </Text>
          </View>
        ) : (
          p.entries.map((e, i) => (
            <Row
              key={e.id}
              entry={e}
              now={p.now}
              last={i === (p.entries?.length ?? 0) - 1}
              onOpen={p.onOpen}
            />
          ))
        )
      ) : p.failed ? (
        <View style={[inset, { gap: space.s5 }]}>
          <Text variant="bodySm" tone="textSecondary">
            We couldn’t load your transactions. Your money isn’t affected.
          </Text>
          <Button variant="tonal" label="Try again" onPress={p.onRetry} />
        </View>
      ) : (
        <View style={inset}>
          <TransactionsSkeleton />
        </View>
      )}
      {p.hasMore ? (
        <View style={{ padding: space.s5 }}>
          <Button
            variant="tonal"
            label={p.moreFailed && !p.loadingMore ? 'Try again' : 'Show older'}
            loading={p.loadingMore}
            onPress={p.onMore}
          />
        </View>
      ) : null}
    </View>
  );
}
