import { CloudOff, Phone, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, View } from 'react-native';

import {
  actionsFor,
  latestFor,
  unreachable,
  walletState,
  type WalletAction,
  type WalletCard,
} from '@/features/customer/domain/balance/walletState';
import { coverAmounts } from '@/features/customer/domain/balance/amount';
import { asOf } from '@/features/customer/domain/balance/entryWords';
import type { Category } from '@/features/customer/domain/discover';
import { useBalance } from '@/features/customer/hooks/useBalance';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { BrowseTiles } from '@/features/customer/ui/BrowseTiles';
import { FactRow } from '@/features/customer/ui/FactRow';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { callSupport } from '@/features/customer/ui/links';
import { CALL_SUPPORT } from '@/features/customer/ui/noraWords';
import { useOffline } from '@/features/customer/ui/useOffline';
import { BalanceHeader, HIDDEN, WalletSkeleton } from '@/features/customer/ui/wallet/BalanceHeader';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { Transactions } from '@/features/customer/ui/wallet/Transactions';
import { VendorAway } from '@/features/customer/ui/wallet/VendorAway';
import { WalletActions } from '@/features/customer/ui/wallet/WalletActions';
import { formatNaira } from '@/shared/lib/formatNaira';
import { borderWidth, color, layout, radius, space } from '@/shared/theme';
import { Button, Icon, refreshColors, Screen, SectionHeader, Text, useWide } from '@/shared/ui';

// The white clock strip shows once the balance has scrolled under the clock.
const HEADER_PAST = 320;

type Props = {
  userId: string;
  /** In place of what the page would say by itself: money they are adding now. */
  about?: WalletCard;
  /** Left out on the Wallet tab. */
  onBack?: (() => void) | undefined;
  onAdd: () => void;
  onWithdraw: () => void;
  onBank: () => void;
  /** Opens the support chat. */
  onHelp: () => void;
  onOpenEntry: (id: string) => void;
  onBrowse: (category: Category) => void;
  /** A vendor's money is in their earnings; Account is where they switch. */
  onAccount: () => void;
};

function Reassurance({ icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s5 }}>
      <Icon as={icon} size="md" />
      <Text variant="bodySm" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

/** The customer's wallet: what they have, what is happening with it, and everything that did. */
export function WalletScreen(p: Props) {
  const isFocused = useIsFocused();
  const view = useBalance(p.userId, isFocused);
  const { profile } = useProfile(p.userId);
  const { hidden, load, toggle } = useBalanceHidden();
  const now = useServerMinute();
  const offline = useOffline();
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    void load();
  }, [load]);

  if (view.vendor) return <VendorAway title="Wallet" onBack={p.onBack} onAccount={p.onAccount} />;

  const { wallet, status, entries } = view;
  const name = profile?.name.trim().split(/\s+/)[0] ?? null;
  const lost = status === 'lost' || status === 'never';
  // What they can use. While that isn't known, or the wallet is locked, what is in it.
  const usable = wallet?.known != null && !wallet.locked;
  const amount =
    status === 'never'
      ? 'unknown'
      : wallet === null
        ? null
        : usable
          ? (wallet.known?.spendable ?? wallet.balance)
          : wallet.balance;
  const onHold = wallet?.known?.on_hold ?? 0;
  const canWithdraw = lost ? undefined : view.canWithdraw;
  const canAdd = lost ? undefined : view.canAdd;
  const own =
    status === 'ready' && wallet !== null && view.settled
      ? walletState({
          name,
          wallet,
          canAdd,
          canWithdraw,
          latest: entries === undefined ? undefined : latestFor(entries),
          now,
        })
      : null;
  const state = lost ? null : (p.about ?? own);
  const actions = actionsFor({ canAdd, canWithdraw, wallet: wallet ?? undefined });
  const act: Record<WalletAction['key'], () => void> = {
    add: p.onAdd,
    withdraw: p.onWithdraw,
    bank: p.onBank,
    help: offline ? callSupport : p.onHelp,
  };
  const tryAgain = () => {
    void view.refresh();
  };
  const empty = status === 'ready' && entries?.length === 0 && wallet?.balance === 0;
  // Hiding the balance covers the amounts in the card's words too.
  const say = (words: string) => (hidden === false ? words : coverAmounts(words));
  const back = offline ? 'once you’re back online' : 'once we can reach it';

  return (
    <Screen
      scroll
      overlayHeader
      overlayUntil={HEADER_PAST}
      refreshControl={
        <RefreshControl
          {...refreshColors}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void view.refresh().finally(() => {
              setRefreshing(false);
            });
          }}
        />
      }
    >
      <BalanceHeader
        onBack={p.onBack}
        hidden={hidden}
        onToggleHidden={toggle}
        label={
          status === 'lost'
            ? `Balance as of ${asOf(view.at, now)}`
            : usable || wallet === null
              ? 'Available balance'
              : 'Balance'
        }
        amount={amount}
        note={
          onHold > 0 && hidden !== null
            ? `${hidden ? HIDDEN : formatNaira(onHold)} more is on hold`
            : null
        }
        entries={status === 'never' ? undefined : entries}
      >
        <WalletActions
          actions={actions}
          onPress={(key) => {
            act[key]();
          }}
        />
      </BalanceHeader>
      <View
        style={{
          marginTop: -space.s8,
          marginHorizontal: -gutter,
          paddingHorizontal: gutter,
          paddingTop: space.s7,
          gap: space.s5,
          backgroundColor: color.surface,
          borderTopLeftRadius: radius.r4,
          borderTopRightRadius: radius.r4,
        }}
      >
        {status === 'loading' ? <WalletSkeleton /> : null}
        {lost ? (
          <>
            <StateCard {...unreachable({ name, seen: status === 'lost' })}>
              <View
                style={{
                  gap: space.s5,
                  paddingTop: space.s5,
                  borderTopWidth: borderWidth.hairline,
                  borderTopColor: color.border,
                }}
              >
                <Reassurance icon={ShieldCheck}>
                  Your money is with us, not on this phone
                </Reassurance>
                <Reassurance icon={CloudOff}>
                  {status === 'lost' ? `You can use it ${back}` : `It shows again ${back}`}
                </Reassurance>
              </View>
              <Button label="Try again" loading={view.trying} onPress={tryAgain} />
            </StateCard>
            <FactRow
              icon={Phone}
              title={CALL_SUPPORT}
              sub="Talk to a person about your money"
              onPress={callSupport}
              testID="wallet-call"
            />
          </>
        ) : null}
        {state === null ? null : (
          <>
            <StateCard heading={say(state.heading)} line={say(state.line)} steps={state.steps}>
              {state.action === null ? null : (
                <Button variant="tonal" label={state.action.label} onPress={p.onBank} />
              )}
            </StateCard>
            {state.contact ? (
              <HelpRow
                sub={
                  state.reference === undefined
                    ? 'A person can look at your wallet with you'
                    : `Tell us ${state.reference}`
                }
                onChat={p.onHelp}
                testID="wallet-help-row"
              />
            ) : null}
          </>
        )}
        {status === 'loading' || (lost && entries === undefined) ? null : empty ? (
          <View>
            <SectionHeader label="Find your next trip" />
            <BrowseTiles onBrowse={p.onBrowse} />
          </View>
        ) : (
          <Transactions
            entries={entries}
            failed={view.listFailed}
            now={now}
            hasMore={view.hasMore}
            loadingMore={view.loadingMore}
            moreFailed={view.moreFailed}
            onMore={view.loadMore}
            onRetry={tryAgain}
            onOpen={p.onOpenEntry}
          />
        )}
      </View>
    </Screen>
  );
}
