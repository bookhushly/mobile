import { CreditCard, Landmark, Lock, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type ScrollView } from 'react-native';

import {
  addHint,
  addProblem,
  amountToAdd,
  quickAmounts,
  usualAmount,
  waysToAdd,
  type WayKey,
} from '@/features/customer/domain/balance/addMoney';
import { amountText, readAmount } from '@/features/customer/domain/balance/amount';
import type { WalletCard } from '@/features/customer/domain/balance/walletState';
import type { AddSaid } from '@/features/customer/hooks/useAddMoney';
import type { CanAdd } from '@/features/customer/schemas/balance';
import { ChoiceCard, choiceInside, choiceOutline } from '@/features/customer/ui/ChoiceCard';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { AmountField } from '@/features/customer/ui/wallet/AmountField';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { formatNaira } from '@/shared/lib/formatNaira';
import { radius, space } from '@/shared/theme';
import {
  Button,
  Header,
  Icon,
  Screen,
  SectionHeader,
  Text,
  useAnnounce,
  useDensity,
} from '@/shared/ui';

const ICONS: Record<WayKey, LucideIcon> = { card: CreditCard, bank_transfer: Landmark };
type Choice = { chosen: boolean; disabled: boolean; onPress: () => void };

function Quick({ amount, chosen, disabled, onPress }: Choice & { amount: number }) {
  const d = useDensity();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={formatNaira(amount)}
      accessibilityState={{ checked: chosen, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        minHeight: d.minTarget,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: choiceInside(space.s3, chosen),
        borderRadius: radius.rFull,
        ...choiceOutline(chosen, pressed),
      })}
    >
      <Text variant="label" numberOfLines={1} maxScale={1.3} tabular>
        {formatNaira(amount)}
      </Text>
    </Pressable>
  );
}

type Props = {
  can: CanAdd;
  /** What they chose before, when they are trying again. */
  chosen: { amount: number; method: WayKey } | null;
  /** How much a booking costs over what they have, when they are adding for one. */
  short: number | null;
  /** Undefined while it isn't known, or they hid it. */
  spendable: number | undefined;
  busy: boolean;
  said: AddSaid | null;
  /** How the last one ended. */
  notice: WalletCard | null;
  onEdit: () => void;
  onAdd: (amount: number, method: WayKey) => void;
  onBack: () => void;
  onHelp: () => void;
  onSignIn: () => void;
};

/** How much, and how they will pay. They pay on Paystack's page. */
export function AddForm({
  can,
  chosen,
  short,
  spendable,
  busy,
  said,
  notice,
  onEdit,
  onAdd,
  ...on
}: Props) {
  const need = short === null ? null : amountToAdd(short, can);
  const [text, setText] = useState(() =>
    amountText(chosen?.amount ?? need?.amount ?? usualAmount(can)),
  );
  const [picked, setPicked] = useState<WayKey | null>(chosen?.method ?? null);
  const ways = waysToAdd(can);
  const method = ways.find((w) => w.key === picked)?.key ?? ways[0]?.key ?? 'card';
  const amount = readAmount(text);
  const problem = addProblem(can, amount, method);
  const { words, wrong } = addHint(problem, spendable);
  const quick = need === null ? quickAmounts(can) : [];
  const edit = (next: string) => {
    if (busy) return;
    setText(next);
    onEdit();
  };
  const shown = said ?? notice;
  useAnnounce(shown === null ? '' : `${shown.heading}. ${shown.line}`);
  const page = useRef<ScrollView>(null);
  // It is said at the top, and they may have scrolled down to the button.
  useEffect(() => {
    if (said !== null) page.current?.scrollTo({ y: 0 });
  }, [said]);
  return (
    <Screen
      scroll
      scrollRef={page}
      gap="section"
      header={<Header title="Add money" left={<BackButton onPress={on.onBack} />} />}
      footer={
        <>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: space.s3,
            }}
          >
            <Icon as={Lock} size="sm" tone="textSecondary" />
            <Text variant="bodySm" tone="textSecondary" style={{ flexShrink: 1 }}>
              No fee. You pay on Paystack’s secure page
            </Text>
          </View>
          <Button
            label={
              busy
                ? 'Opening Paystack…'
                : amount !== null && amount > 0
                  ? `Add ${formatNaira(amount)}`
                  : 'Add money'
            }
            loading={busy}
            disabled={problem !== null}
            onPress={() => {
              if (amount !== null) onAdd(amount, method);
            }}
          />
        </>
      }
    >
      {shown === null ? null : (
        <StateCard heading={shown.heading} line={shown.line}>
          {said?.signIn === true ? (
            <Button variant="tonal" label="Sign in" onPress={on.onSignIn} />
          ) : null}
        </StateCard>
      )}
      <View style={{ gap: space.s7 }}>
        <AmountField value={text} onChange={edit} hint={words} wrong={wrong} />
        {need === null || short === null ? null : (
          <Text variant="bodySm" align="center">
            {need.note === 'minimum'
              ? `The least you can add is ${formatNaira(can.min)}. What’s left over stays in your wallet.`
              : need.note === 'in_parts'
                ? `The most you can add at once is ${formatNaira(can.max)}. Add this first, then the rest.`
                : `Your booking is ${formatNaira(short)} more than you have.`}
          </Text>
        )}
        {quick.length === 0 ? null : (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Usual amounts"
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s3 }}
          >
            {quick.map((n) => (
              <Quick
                key={n}
                amount={n}
                chosen={amount === n}
                disabled={busy}
                onPress={() => {
                  edit(amountText(n));
                }}
              />
            ))}
          </View>
        )}
      </View>
      <View>
        <SectionHeader label="How will you pay?" />
        <View accessibilityRole="radiogroup" style={{ gap: space.s5 }}>
          {ways.map((way) => (
            <ChoiceCard
              key={way.key}
              icon={ICONS[way.key]}
              name={way.name}
              line={way.line}
              chosen={way.key === method}
              disabled={busy}
              onPress={() => {
                setPicked(way.key);
                onEdit();
              }}
            />
          ))}
        </View>
        {can.card_blocked ? (
          <HelpRow
            sub="You can’t add by card right now, because of a disputed payment"
            onChat={on.onHelp}
            testID="add-card-help"
          />
        ) : null}
      </View>
    </Screen>
  );
}
