import { ShieldCheck, Wallet } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useSaveBank } from '@/features/customer/hooks/useBankAccount';
import type { Bank } from '@/features/customer/schemas/balance';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { BankPicker } from '@/features/customer/ui/wallet/BankPicker';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { formatNaira } from '@/shared/lib/formatNaira';
import { space } from '@/shared/theme';
import { Button, Header, Icon, Input, PageTitle, Screen, Text, useAnnounce } from '@/shared/ui';

const DIGITS = 10;

type Props = {
  userId: string;
  /** What could be sent there now, in naira. */
  amount: number;
  /** They have an account already. */
  changing?: boolean;
  onBack: () => void;
  onSaved: () => void;
  onIdentity: () => void;
  onCancel?: () => void;
  onHelp: () => void;
  onSignIn: () => void;
};

function Fact({ icon, children }: { icon: typeof Wallet; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s5 }}>
      <Icon as={icon} size="md" />
      <Text variant="bodySm" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

/** Where withdrawals go. The bank is asked whose account it is as it is saved. */
export function BankForm({
  userId,
  amount,
  changing = false,
  onBack,
  onSaved,
  onIdentity,
  onCancel,
  onHelp,
  onSignIn,
}: Props) {
  const [bank, setBank] = useState<Bank | null>(null);
  const [number, setNumber] = useState('');
  const { busy, said, save, clear } = useSaveBank(userId, onSaved);
  const wrong = said?.kind === 'field' ? said : null;
  const words = said !== null && 'heading' in said ? said : null;
  const again = said?.kind === 'cant_check' || said?.kind === 'unknown';
  const ready = bank !== null && number.length === DIGITS && wrong === null;
  const identity = said?.kind === 'identity';
  useEffect(() => {
    if (identity) onIdentity();
  }, [identity, onIdentity]);
  useAnnounce(words === null ? '' : `${words.heading}. ${words.line}`);
  return (
    <Screen
      scroll
      gap="section"
      header={<Header title="" left={<BackButton onPress={onBack} />} />}
      footer={
        <>
          <Button
            label={
              busy
                ? 'Checking with the bank…'
                : again
                  ? 'Try again'
                  : changing
                    ? 'Save account'
                    : 'Use this account'
            }
            loading={busy}
            disabled={!ready}
            onPress={() => {
              if (bank !== null) void save(bank, number);
            }}
          />
          {onCancel === undefined ? null : (
            <Button variant="tonal" label="Cancel" disabled={busy} onPress={onCancel} />
          )}
        </>
      }
    >
      <PageTitle
        title={
          changing
            ? 'Change your bank account'
            : amount > 0
              ? `Where should we send your ${formatNaira(amount)}?`
              : 'Add your bank account'
        }
        subtitle={
          changing
            ? 'Use an account in your own name. It must match your ID.'
            : 'To a bank account in your own name.'
        }
      />
      <View style={{ gap: space.s5 }}>
        <BankPicker
          userId={userId}
          bank={bank}
          disabled={busy}
          onChange={(next) => {
            setBank(next);
            clear();
          }}
        />
        <Input
          label="Account number"
          value={number}
          onChangeText={(t) => {
            setNumber(t.replace(/\D/g, '').slice(0, DIGITS));
            clear();
          }}
          keyboardType="number-pad"
          autoComplete="off"
          // Not offered to the phone's autofill, nor learned by its keyboard.
          textContentType="none"
          importantForAutofill="no"
          autoCorrect={false}
          editable={!busy}
          error={wrong === null ? undefined : `${wrong.heading}. ${wrong.line}`}
        />
      </View>
      {words === null || wrong !== null ? null : (
        <>
          <StateCard heading={words.heading} line={words.line}>
            {words.kind === 'cant_check' ? (
              <View style={{ gap: space.s5 }}>
                <Fact icon={ShieldCheck}>We only send to an account in your name</Fact>
                {amount > 0 ? (
                  <Fact icon={Wallet}>{`Your ${formatNaira(amount)} stays in your wallet`}</Fact>
                ) : null}
              </View>
            ) : words.kind === 'signed_out' ? (
              <Button variant="tonal" label="Sign in" onPress={onSignIn} />
            ) : null}
          </StateCard>
          {words.kind === 'stop' ? (
            <HelpRow
              sub="A person can look at it with you"
              onChat={onHelp}
              testID="bank-form-help"
            />
          ) : null}
        </>
      )}
      {changing ? (
        <Fact icon={ShieldCheck}>
          After a change, withdrawals wait 3 days (72 hours). It keeps your money safe if someone
          else gets into your account.
        </Fact>
      ) : null}
    </Screen>
  );
}
