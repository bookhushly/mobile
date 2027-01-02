import { Platform } from 'react-native';

import { useKeptPhoto } from '@/features/vendor/hooks/useKeptPhoto';
import { jobErrorWords, useJobAction, useVendorJob } from '@/features/vendor/hooks/useVendorJobs';
import { JobScreen } from '@/features/vendor/screens/JobScreen';

import { itemLoad, openOr, SUPPORT_EMAIL, useWho } from '@/features/vendor/hooks/useVendorScreen';

export function VendorJob({ id, onBack }: { id: string; onBack: () => void }) {
  const who = useWho();
  const load = itemLoad(useVendorJob(who, id));
  const action = useJobAction(who, id);
  const { kept, sending, settled } = useKeptPhoto();
  return (
    <JobScreen
      busy={action.isPending}
      keptPhoto={kept}
      problem={action.isError ? jobErrorWords(action.error) : null}
      onBack={onBack}
      onHelp={() => {
        const subject = encodeURIComponent(`Job ${id}`);
        openOr(
          `mailto:${SUPPORT_EMAIL}?subject=${subject}`,
          'Get help',
          `Email ${SUPPORT_EMAIL} and mention job ${id}.`,
        );
      }}
      onCall={(phone) => {
        openOr(`tel:${phone}`, 'Call the customer', `Their number is ${phone}.`);
      }}
      onDirections={(address) => {
        const q2 = encodeURIComponent(address);
        openOr(
          Platform.OS === 'ios'
            ? `https://maps.apple.com/?daddr=${q2}`
            : `https://www.google.com/maps/dir/?api=1&destination=${q2}`,
          'Directions',
          `Search for ${address} in your maps app.`,
        );
      }}
      onAction={(a) => {
        if (action.isPending) return;
        const uri = a.kind === 'milestone' ? a.photoUri : null;
        if (uri !== null) sending(uri);
        // A promise, not `mutate`'s callbacks: those don't run once the page is closed, and the
        // photo must still go.
        void action.mutateAsync(a).then(
          () => {
            if (uri !== null) settled(uri, false);
          },
          (e: unknown) => {
            if (uri !== null) settled(uri, jobErrorWords(e).transient);
          },
        );
      }}
      state={load.status === 'ready' ? { status: 'ready', job: load.data } : load}
    />
  );
}
