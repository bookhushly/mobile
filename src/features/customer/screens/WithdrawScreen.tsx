import { useQueryClient } from '@tanstack/react-query';
import { CreditCard, Landmark } from 'lucide-react-native';
import { useIsFocused } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import type { Listed } from '@/features/customer/domain/balance/activityPages';
import { amountText, readAmount } from '@/features/customer/domain/balance/amount';
import {
  amountHint,
  cantGoBack,
  placeName,
  splitFor,
  withdrawStep,
  type Split,
} from '@/features/customer/domain/balance/withdraw';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useAfterSheet } from '@/features/customer/hooks/useAfterSheet';
import { useWalletBalance } from '@/features/customer/hooks/useBalance';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { useWithdraw, type Refused } from '@/features/customer/hooks/useWithdraw';
import { useWithdrawOptions } from '@/features/customer/hooks/useWithdrawOptions';
import type { BankAccount, CanWithdraw } from '@/features/customer/schemas/balance';
import { FactRow, type FactRowProps } from '@/features/customer/ui/FactRow';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { AmountField } from '@/features/customer/ui/wallet/AmountField';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { BankForm } from '@/features/customer/ui/wallet/BankForm';
import { ConfirmWithdrawSheet } from '@/features/customer/ui/wallet/ConfirmWithdrawSheet';
import { IdentityForm } from '@/features/customer/ui/wallet/IdentityForm';
import { SentWithdrawal } from '@/features/customer/ui/wallet/SentWithdrawal';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { WalletLost } from '@/features/customer/ui/wallet/WalletLost';
import { formatNaira } from '@/shared/lib/formatNaira';
import { largeTextScale, space } from '@/shared/theme';
import { Button, Header, Screen, SectionHeader, Skeleton, Text, useAnnounce } from '@/shared/ui';

type Props = {
  userId: string;
  onBack: () => void;
  /** Back to the wallet. */
  onDone: () => void;
  onDetails: (entryId: string) => void;
  onBank: () => void;
  onHelp: () => void;
  onSignIn: () => void;
};

type FormProps = {
  can: CanWithdraw;
  bank: BankAccount | null;
  stuck: string | null;
  refused: Refused | null;
  now: number;
  onBack: () => void;
  onBank: () => void;
  onHelp: () => void;
  onContinue: (split: Split) => void;
};

/** One place money goes, with how much. At large text the amount is under the name. */
function PlaceRow({
  amount,
  ...row
}: Pick<FactRowProps, 'icon' | 'title' | 'sub' | 'ruled'> & { amount: number }) {
  const large = useWindowDimensions().fontScale >= largeTextScale;
  const size = <Text variant="bodyStrong">{formatNaira(amount)}</Text>;
  return (
    <FactRow
      {...row}
      {...(large ? { below: size } : { right: size })}
      spoken={[formatNaira(amount), row.title, row.sub].filter((w) => w != null).join(', ')}
    />
  );
}

function AmountForm({ can, bank, stuck, refused, now, ...on }: FormProps) {
  // Everything, unless they say otherwise: it is what most people come here for.
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? amountText(can.amount);
  const amount = readAmount(text);
  const { toBank, toSource, problem } = splitFor(can, amount, now);
  const { words, wrong } = amountHint(can, problem);
  useAnnounce(refused === null ? null : `We didn’t send it. ${refused.words}`);
  return (
    <Screen
      scroll
      gap="section"
      header={<Header title="Withdraw" left={<BackButton onPress={on.onBack} />} />}
      footer={
        <>
          <Text variant="bodySm" tone="textSecondary" align="center">
            Free. We pay the fees
          </Text>
          <Button
            label="Continue"
            disabled={problem !== null || (toBank > 0 && bank === null)}
            onPress={() => {
              if (amount !== null) on.onContinue({ amount, toBank, toSource });
            }}
          />
        </>
      }
    >
      <View style={{ gap: space.s5 }}>
        <AmountField value={text} onChange={setTyped} hint={words} wrong={wrong} />
        <Button
          variant="tonal"
          label={`Withdraw all ${formatNaira(can.amount)}`}
          onPress={() => {
            setTyped(null);
          }}
        />
      </View>
      {refused === null ? null : (
        <View style={{ gap: space.s3 }}>
          <StateCard heading="We didn’t send it" line={refused.words}>
            {refused.bank ? (
              <Button variant="tonal" label="Check my bank account" onPress={on.onBank} />
            ) : null}
          </StateCard>
          <HelpRow
            sub="We can see your wallet from here"
            onChat={on.onHelp}
            testID="withdraw-refused-help"
          />
        </View>
      )}
      {wrong || (toBank === 0 && toSource.length === 0) ? null : (
        <View>
          <SectionHeader label="Where it goes" />
          {toBank > 0 ? (
            <PlaceRow
              icon={Landmark}
              title={
                bank === null
                  ? 'Your bank'
                  : placeName({
                      destination: 'bank',
                      bank_name: bank.bank_name,
                      last4: bank.account_last4,
                    })
              }
              sub="Usually there within minutes"
              amount={toBank}
              ruled={toSource.length > 0}
            />
          ) : null}
          {toSource.map((part, i) => (
            <PlaceRow
              key={i}
              icon={part.source === 'card' ? CreditCard : Landmark}
              title={placeName({ destination: 'source', source: part.source, last4: part.last4 })}
              sub={
                part.source === 'card'
                  ? 'You added this by card, so it goes back there'
                  : 'You added this from there, so it goes back'
              }
              amount={part.amount}
              ruled={i < toSource.length - 1}
            />
          ))}
        </View>
      )}
      {stuck === null ? null : (
        <View>
          <Text variant="bodySm" tone="textSecondary">
            {stuck}
          </Text>
          <HelpRow sub="Ask us about the rest" onChat={on.onHelp} testID="withdraw-stuck-help" />
        </View>
      )}
    </Screen>
  );
}

type Flow = ReturnType<typeof useWithdraw>;

/** The page behind the question: what they can send, or the one thing it needs first. */
function Page({ flow, ...p }: Props & { flow: Flow }) {
  const isFocused = useIsFocused();
  const now = useServerMinute();
  const qc = useQueryClient();
  const { options, account, refresh } = useWithdrawOptions(p.userId, isFocused);
  const balance = useWalletBalance(p.userId, isFocused);
  const { profile } = useProfile(p.userId);
  const name = profile?.name.trim().split(/\s+/)[0] ?? null;

  if (flow.sent !== null) {
    const { sent } = flow;
    const seen = qc.getQueryData<Listed>(customerKeys.activity(p.userId));
    const known = balance.wallet?.known;
    return (
      <SentWithdrawal
        sent={sent}
        name={name}
        entries={seen?.data ?? []}
        left={
          balance.reading
            ? undefined
            : balance.wallet === null
              ? null
              : (known?.spendable ?? balance.wallet.balance)
        }
        now={now}
        onDone={p.onDone}
        onDetails={() => {
          p.onDetails(sent.id);
        }}
      />
    );
  }

  const can = options.data;
  const bank = account.data;
  const page = (title: string, body: ReactNode) => (
    <Screen scroll header={<Header title={title} left={<BackButton onPress={p.onBack} />} />}>
      {body}
    </Screen>
  );
  const lost = page(
    'Withdraw',
    <WalletLost name={name} trying={options.isFetching || account.isFetching} onRetry={refresh} />,
  );
  const loading = page(
    'Withdraw',
    <View accessible accessibilityLabel="Loading" style={{ gap: space.s7 }}>
      <Skeleton height={64} />
      <Skeleton height={48} radius="rFull" />
      <Skeleton height={64} />
    </View>,
  );
  if (can === undefined) return options.isError || p.userId === '' ? lost : loading;
  // With ₦0 to send, what the wallet holds says why.
  if (!(can.amount > 0) && can.enabled && balance.reading) return loading;

  const step = withdrawStep(can, { now, wallet: balance.wallet ?? undefined });
  switch (step.show) {
    case 'stopped': {
      const { heading, line, steps, contact } = step.state;
      return page(
        'Withdraw',
        <>
          <StateCard heading={heading} line={line} steps={steps} />
          {contact ? (
            <HelpRow
              sub={
                steps.length > 0
                  ? 'Didn’t change it? Talk to a person now'
                  : 'We can see your wallet from here'
              }
              onChat={p.onHelp}
              testID="withdraw-help"
            />
          ) : null}
        </>,
      );
    }
    case 'identity':
      return (
        <IdentityForm
          why="We check it once, so your money only ever goes to you."
          checking={options.isFetching}
          onVerified={refresh}
          onBack={p.onBack}
          onHelp={p.onHelp}
          onSignIn={p.onSignIn}
        />
      );
    case 'bank':
      return (
        <BankForm
          userId={p.userId}
          amount={can.to_bank}
          onBack={p.onBack}
          onSaved={refresh}
          onIdentity={refresh}
          onHelp={p.onHelp}
          onSignIn={p.onSignIn}
        />
      );
    case 'amount':
      // Money for the bank needs its name on screen before anyone confirms it.
      if (can.to_bank > 0 && bank === undefined) return account.isError ? lost : loading;
      return (
        <AmountForm
          can={can}
          bank={bank ?? null}
          stuck={cantGoBack(balance.wallet?.known ?? null, can)}
          refused={flow.refused}
          now={now}
          onBack={p.onBack}
          onBank={p.onBank}
          onHelp={p.onHelp}
          onContinue={(split) => {
            void flow.ask(split, bank ?? null);
          }}
        />
      );
  }
}

/** Sending money out of the wallet: how much, where it goes, one question, then what happened. */
export function WithdrawScreen(p: Props) {
  const flow = useWithdraw(p.userId);
  const { after, onDismissed } = useAfterSheet();
  const leave = (go: () => void) => {
    flow.close();
    after(go);
  };
  return (
    <>
      <Page {...p} flow={flow} />
      {/* Beside the page, not in it: after a lost answer the page may read ₦0 and change, and the
          question whether the money went has to stay. */}
      {flow.asked === null ? null : (
        <ConfirmWithdrawSheet
          visible={flow.open}
          asked={flow.asked}
          bank={flow.asked.bank}
          busy={flow.busy}
          onSend={() => {
            void flow.send();
          }}
          onClose={flow.close}
          onWallet={() => {
            leave(p.onDone);
          }}
          onSignIn={() => {
            leave(p.onSignIn);
          }}
          onDismissed={onDismissed}
        />
      )}
    </>
  );
}
