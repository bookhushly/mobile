import { ArrowLeft } from 'lucide-react-native';

import {
  quoteErrorWords,
  useQuoteSetup,
  useSendQuote,
  useVendorRequest,
} from '@/features/vendor/hooks/useVendorRequests';
import { QuoteScreen } from '@/features/vendor/screens/QuoteScreen';

import { ErrorState, Header, IconButton, Screen, SkeletonRows } from '@/shared/ui';
import { itemLoad, useWho } from '@/features/vendor/hooks/useVendorScreen';

export function VendorQuote({
  id,
  onBack,
  onSent,
}: {
  id: string;
  onBack: () => void;
  onSent: () => void;
}) {
  const who = useWho();
  const q = useVendorRequest(who, id);
  const { vehicles, feeRate } = useQuoteSetup(who);
  const send = useSendQuote(who, id);
  const load = itemLoad(q);
  // A quote being typed stays on screen whatever a refresh says.
  if (q.data === undefined)
    return (
      <Screen
        header={
          <Header
            title=""
            left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
          />
        }
      >
        {load.status === 'error' ? (
          <ErrorState
            title={load.notFound ? 'This request isn’t available' : 'We couldn’t load this request'}
            message={
              load.notFound ? 'It may have been cancelled.' : 'Check your connection and try again.'
            }
            onRetry={load.notFound ? onBack : load.retry}
          />
        ) : (
          <SkeletonRows count={5} />
        )}
      </Screen>
    );
  return (
    <QuoteScreen
      request={q.data}
      vehicles={vehicles.data ?? null}
      feeRate={feeRate.isPending ? undefined : (feeRate.data ?? null)}
      sending={send.isPending}
      problem={send.isError ? quoteErrorWords(send.error) : null}
      onBack={onBack}
      onSend={(input) => {
        if (send.isPending) return;
        send.mutate(input, { onSuccess: onSent });
      }}
    />
  );
}
