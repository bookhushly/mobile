import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { ErrorState, Header, Screen } from '@/shared/ui';

type Props = { title: string; onBack?: (() => void) | undefined; onAccount: () => void };

/** An approved vendor has earnings, not a customer wallet. */
export const VendorAway = ({ title, onBack, onAccount }: Props) => (
  <Screen
    header={
      onBack === undefined ? (
        <Header title={title} />
      ) : (
        <Header title={title} left={<BackButton onPress={onBack} />} />
      )
    }
  >
    <ErrorState
      title="Your money is in your earnings"
      message="Vendors are paid into their earnings. Switch to your business from Account to see them."
      retryLabel="Go to Account"
      onRetry={onAccount}
    />
  </Screen>
);
