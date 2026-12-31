import { unreachable } from '@/features/customer/domain/balance/walletState';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { Button } from '@/shared/ui';

type Props = { name: string | null; trying: boolean; onRetry: () => void };

/** Nothing about their money could be read: said plainly, and no amount is shown. */
export function WalletLost({ name, trying, onRetry }: Props) {
  return (
    <StateCard {...unreachable({ name, seen: false })}>
      <Button label="Try again" loading={trying} onPress={onRetry} />
    </StateCard>
  );
}
