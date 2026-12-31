import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';

import { addStep, type Reachable } from '@/features/customer/domain/balance/addMoney';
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
import { useProfile } from '@/features/customer/hooks/useProfile';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { AddedMoney } from '@/features/customer/ui/wallet/AddedMoney';
import { AddForm } from '@/features/customer/ui/wallet/AddForm';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { IdentityForm } from '@/features/customer/ui/wallet/IdentityForm';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { VendorAway } from '@/features/customer/ui/wallet/VendorAway';
import { WalletLost } from '@/features/customer/ui/wallet/WalletLost';
import { space } from '@/shared/theme';
import { Header, Screen, Skeleton, Text, useAnnounce } from '@/shared/ui';

type Props = {
  userId: string;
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
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
  }, [qc, userId]);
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
  switch (step.show) {
    case 'stopped':
      return page(
        <>
          {notice === null ? null : <StateCard heading={notice.heading} line={notice.line} />}
          <StateCard heading={step.state.heading} line={step.state.line} />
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
      return (
        <AddForm
          can={can}
          chosen={flow.chosen}
          spendable={wallet?.known?.spendable}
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
  const { view, loading } = useTopup(p.userId, watched, name, useIsFocused());
  // "Added" says it itself, with the amount.
  useAnnounce(
    loading || view.show === 'added' ? null : `${view.card.heading}. ${view.card.line}`,
    true,
  );
  if (loading) return <Loading label="Checking your payment" words onBack={p.onBack} />;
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
