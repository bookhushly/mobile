import { useIsFocused } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { bankStep } from '@/features/customer/domain/balance/bank';
import { placeName } from '@/features/customer/domain/balance/withdraw';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { useWithdrawOptions } from '@/features/customer/hooks/useWithdrawOptions';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { BankForm } from '@/features/customer/ui/wallet/BankForm';
import { IdentityForm } from '@/features/customer/ui/wallet/IdentityForm';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { WalletLost } from '@/features/customer/ui/wallet/WalletLost';
import { space } from '@/shared/theme';
import { Banner, Button, Header, Screen, Skeleton } from '@/shared/ui';

type Props = {
  userId: string;
  onBack: () => void;
  onHelp: () => void;
  onSignIn: () => void;
};

/** The one bank account withdrawals go to. */
export function BankScreen({ userId, onBack, onHelp, onSignIn }: Props) {
  const now = useServerMinute();
  const { options, account, refresh } = useWithdrawOptions(userId, useIsFocused());
  const { profile } = useProfile(userId);
  const [changing, setChanging] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const page = (body: ReactNode) => (
    <Screen scroll header={<Header title="My bank" left={<BackButton onPress={onBack} />} />}>
      {body}
    </Screen>
  );

  if (userId === '' || (account.data === undefined && account.isError))
    return page(
      <WalletLost
        name={profile?.name.trim().split(/\s+/)[0] ?? null}
        trying={account.isFetching}
        onRetry={refresh}
      />,
    );
  if (account.data === undefined || options.isPending)
    return page(
      <View accessible accessibilityLabel="Loading your bank account" style={{ gap: space.s5 }}>
        <Skeleton height={120} radius="r4" />
      </View>,
    );

  const saved = account.data;
  const step = bankStep({ account: saved, can: options.data, now });
  if (step.show === 'identity')
    return (
      <IdentityForm
        why="We check it once, so your money only ever goes to you."
        checking={options.isFetching}
        onVerified={refresh}
        onBack={onBack}
        onHelp={onHelp}
        onSignIn={onSignIn}
      />
    );
  if (step.show === 'stopped')
    return page(<StateCard heading={step.state.heading} line={step.state.line} />);
  if (saved === null || changing) {
    const stop = () => {
      setChanging(false);
    };
    return (
      <BankForm
        userId={userId}
        amount={options.data?.to_bank ?? 0}
        changing={saved !== null}
        // Back leaves the change, not the page.
        onBack={saved === null ? onBack : stop}
        {...(saved === null ? {} : { onCancel: stop })}
        onSaved={() => {
          stop();
          setJustSaved(true);
          refresh();
        }}
        onIdentity={refresh}
        onHelp={onHelp}
        onSignIn={onSignIn}
      />
    );
  }
  const { state } = step;
  return page(
    <>
      {justSaved ? <Banner tone="success" message="Your bank account is saved" /> : null}
      <StateCard
        heading={placeName({
          destination: 'bank',
          bank_name: saved.bank_name,
          last4: saved.account_last4,
        })}
        line="Your withdrawals go to this account."
      >
        <Button
          variant="tonal"
          label="Change"
          onPress={() => {
            setJustSaved(false);
            setChanging(true);
          }}
        />
      </StateCard>
      {state == null ? null : (
        <>
          <StateCard heading={state.heading} line={state.line} steps={state.steps} />
          <HelpRow
            sub="Didn’t change it? Talk to a person now"
            onChat={onHelp}
            testID="bank-help"
          />
        </>
      )}
    </>,
  );
}
