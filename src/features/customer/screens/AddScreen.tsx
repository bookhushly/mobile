import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import { addStep, amountToAdd, type Reachable } from '@/features/customer/domain/balance/addMoney';
import type { WalletCard } from '@/features/customer/domain/balance/walletState';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { apiErrorOf } from '@/features/customer/hooks/discoverRetry';
import {
  useAddMoney,
  useAddOptions,
  useTopup,
  type Watched,
} from '@/features/customer/hooks/useAddMoney';
import { isVendorWallet, useWalletBalance } from '@/features/customer/hooks/useBalance';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { AddedMoney } from '@/features/customer/ui/wallet/AddedMoney';
import { AddForm } from '@/features/customer/ui/wallet/AddForm';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { IdentityForm } from '@/features/customer/ui/wallet/IdentityForm';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { VendorAway } from '@/features/customer/ui/wallet/VendorAway';
import { WalletLost } from '@/features/customer/ui/wallet/WalletLost';
import { formatNaira } from '@/shared/lib/formatNaira';
import { space } from '@/shared/theme';
import { Button, Header, Screen, Skeleton, Text, useAnnounce } from '@/shared/ui';

type Props = {
  userId: string;
  /** They are adding for a booking: Back and the end of it both lead there. */
  payFor?: {
    /** How much it is short by, when that is known. */
    short: number | null;
    /** Our server says the money is in. Nothing is paid: `onBack` leads to its Pay button. */
    onCredited: (amount: number) => void;
  } | null;
  onBack: () => void;
  /** Back to the wallet. */
  onDone: () => void;
  onDetails: (entryId: string) => void;
  onOpenListing: (kind: Reachable['kind'], id: string) => void;
  onHelp: () => void;
  onSignIn: () => void;
  onAccount: () => void;
  /** The wallet page with this said on it. `onAdd`: they want to add money again. */
  renderWallet: (about: WalletCard, onAdd: () => void) => ReactNode;
};

/** `words`: also on screen, for someone who has just paid. */
const Loading = ({
  label,
  words = false,
  onBack,
}: {
  label: string;
  words?: boolean;
  onBack: () => void;
}) => (
  <Screen scroll header={<Header title="Add money" left={<BackButton onPress={onBack} />} />}>
    <View accessible accessibilityLabel={label} style={{ gap: space.s7 }}>
      {words ? <Text variant="bodyStrong">{label}</Text> : null}
      <Skeleton height={64} />
      <Skeleton height={48} radius="rFull" />
      <Skeleton height={80} radius="r4" />
      <Skeleton height={80} radius="r4" />
    </View>
  </Screen>
);

type Flow = ReturnType<typeof useAddMoney>;

function Form({ flow, notice, ...p }: Props & { flow: Flow; notice: WalletCard | null }) {
  const isFocused = useIsFocused();
  const qc = useQueryClient();
  const options = useAddOptions(p.userId, isFocused);
  const { wallet } = useWalletBalance(p.userId, isFocused);
  const { profile } = useProfile(p.userId);
  const { userId } = p;
  const { hidden, load } = useBalanceHidden();
  useEffect(() => {
    void load();
  }, [load]);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
  };
  const can = options.data;
  const page = (body: ReactNode) => (
    <Screen scroll header={<Header title="Add money" left={<BackButton onPress={p.onBack} />} />}>
      {body}
    </Screen>
  );
  if (can?.vendor === true || isVendorWallet(apiErrorOf(options.error)))
    return <VendorAway title="Add money" onBack={p.onBack} onAccount={p.onAccount} />;
  if (can === undefined)
    return options.isError || userId === '' ? (
      page(
        <WalletLost
          name={profile?.name.trim().split(/\s+/)[0] ?? null}
          trying={options.isFetching}
          onRetry={refresh}
        />,
      )
    ) : (
      <Loading label="Loading" onBack={p.onBack} />
    );
  const step = addStep(can);
  const short = p.payFor?.short ?? null;
  const toBooking =
    p.payFor == null ? null : (
      <Button variant="tonal" label="Back to my booking" onPress={p.onBack} />
    );
  switch (step.show) {
    case 'stopped':
      return page(
        <>
          {notice === null ? null : <StateCard heading={notice.heading} line={notice.line} />}
          <StateCard heading={step.state.heading} line={step.state.line}>
            {toBooking}
          </StateCard>
          {step.state.contact ? (
            <HelpRow sub="We can see your wallet from here" onChat={p.onHelp} testID="add-help" />
          ) : null}
        </>,
      );
    case 'identity':
      return (
        <IdentityForm
          checking={options.isFetching}
          onVerified={refresh}
          onBack={p.onBack}
          onHelp={p.onHelp}
          onSignIn={p.onSignIn}
        />
      );
    case 'amount':
      if (short !== null && amountToAdd(short, can).amount === null)
        return page(
          <StateCard
            heading="Your wallet can’t take enough for this booking"
            line={`It’s ${formatNaira(short)} more than you have. Pay for it by card instead.`}
          >
            {toBooking}
          </StateCard>,
        );
      return (
        <AddForm
          can={can}
          chosen={flow.chosen}
          short={short}
          spendable={hidden === false ? wallet?.known?.spendable : undefined}
          busy={flow.busy}
          said={flow.said}
          notice={notice}
          onEdit={flow.clear}
          onAdd={(amount, method) => {
            void flow.add(amount, method);
          }}
          onBack={p.onBack}
          onHelp={p.onHelp}
          onSignIn={p.onSignIn}
        />
      );
  }
}

function Returned({ flow, watched, ...p }: Props & { flow: Flow; watched: Watched }) {
  const { profile } = useProfile(p.userId);
  const name = profile?.name.trim().split(/\s+/)[0] ?? null;
  const isFocused = useIsFocused();
  const { view, loading } = useTopup(p.userId, watched, name, isFocused);
  const added = view.show === 'added';
  // "Added" says it itself, with the amount.
  useAnnounce(loading || added ? null : `${view.card.heading}. ${view.card.line}`, true);
  const { payFor, onBack } = p;
  // Known at once, but they go back only from this page: with another one open on top (the chat),
  // going back would close that one.
  const told = useRef(false);
  const left = useRef(false);
  useEffect(() => {
    if (!added || payFor == null) return;
    if (!told.current) {
      told.current = true;
      payFor.onCredited(watched.amount);
    }
    if (isFocused && !left.current) {
      left.current = true;
      onBack();
    }
  }, [added, payFor, watched.amount, isFocused, onBack]);
  if (loading || (added && payFor != null))
    return <Loading label="Checking your payment" words onBack={p.onBack} />;
  switch (view.show) {
    case 'added':
      return (
        <AddedMoney
          userId={p.userId}
          topup={watched}
          heading={view.card.heading}
          onDone={p.onDone}
          onDetails={() => {
            p.onDetails(watched.id);
          }}
          onOpenListing={p.onOpenListing}
        />
      );
    case 'again':
      return <Form {...p} flow={flow} notice={view.card} />;
    case 'confirming':
    case 'stopped':
      return p.renderWallet(view.card, flow.again);
  }
}

/** Adding money: how much and how, Paystack's page, then what our server says happened. */
export function AddScreen(p: Props) {
  const flow = useAddMoney(p.userId);
  return flow.watched === null ? (
    <Form {...p} flow={flow} notice={null} />
  ) : (
    <Returned key={flow.watched.id} {...p} flow={flow} watched={flow.watched} />
  );
}
