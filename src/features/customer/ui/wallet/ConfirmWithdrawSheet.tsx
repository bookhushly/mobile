import {
  Check,
  Clock,
  CreditCard,
  Landmark,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { View } from 'react-native';

import { confirmView, earlierWords } from '@/features/customer/domain/balance/withdraw';
import type { Asked } from '@/features/customer/hooks/useWithdraw';
import type { BankAccount } from '@/features/customer/schemas/balance';
import { FactRow } from '@/features/customer/ui/FactRow';
import { formatNaira } from '@/shared/lib/formatNaira';
import { space } from '@/shared/theme';
import { Banner, Button, Sheet, Text } from '@/shared/ui';

type Props = {
  visible: boolean;
  asked: Asked;
  bank: BankAccount | null;
  busy: boolean;
  onSend: () => void;
  onClose: () => void;
  onWallet: () => void;
  onSignIn: () => void;
  /** iOS: the sheet has slid away. */
  onDismissed: () => void;
};

const iconFor = (kind: string): LucideIcon => (kind === 'card' ? CreditCard : Landmark);

/** The last question before money is sent. It can't be put away while sending. */
export function ConfirmWithdrawSheet({
  visible,
  asked,
  bank,
  busy,
  onSend,
  onClose,
  onWallet,
  onSignIn,
  onDismissed,
}: Props) {
  const view = confirmView(asked, bank);
  const { doubt, earlier } = asked;
  const unsure = doubt ?? (earlier === null ? null : earlierWords(earlier));
  return (
    <Sheet
      visible={visible}
      title="Check and send"
      onClose={onClose}
      onDismissed={onDismissed}
      closeDisabled={busy}
      scroll
      footer={
        <>
          {doubt?.signIn === true ? (
            <Button label="Sign in" onPress={onSignIn} />
          ) : (
            <Button
              label={doubt === null ? `Send ${formatNaira(asked.amount)}` : 'Try again'}
              loading={busy}
              onPress={onSend}
            />
          )}
          {unsure === null ? (
            <Button variant="tonal" label="Not now" disabled={busy} onPress={onClose} />
          ) : (
            <Button variant="tonal" label="Check my wallet" disabled={busy} onPress={onWallet} />
          )}
        </>
      }
    >
      {/* First: it is the news, and on a small phone the end of the sheet is out of sight. */}
      {unsure === null ? null : (
        <Banner
          tone="neutral"
          title={unsure.heading}
          message={unsure.line}
          testID="withdraw-doubt"
        />
      )}
      <View style={{ gap: space.s2 }}>
        <Text variant="title" align="center" accessibilityRole="header">
          {view.heading}
        </Text>
        {view.line === null ? null : (
          <Text variant="body" tone="textSecondary" align="center">
            {view.line}
          </Text>
        )}
      </View>
      {asked.changed ? (
        <Banner tone="neutral" message="Where this money goes has changed. Check it, then send." />
      ) : null}
      <View>
        {view.places.map((p, i) => (
          <FactRow
            key={`${p.title}${String(i)}`}
            icon={iconFor(p.kind)}
            title={p.title}
            sub={p.line}
            ruled
          />
        ))}
        {view.toBank ? <FactRow icon={UserRound} title="An account in your own name" /> : null}
        <FactRow icon={Check} title="Free. We pay the fees" />
        {view.when === null ? null : <FactRow icon={Clock} title={view.when} />}
      </View>
    </Sheet>
  );
}
