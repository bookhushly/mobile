import { openWeb } from '@/features/customer/ui/links';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { Button } from '@/shared/ui';

const PAGE = 'https://bookhushly.com/dashboard/customer/wallet/bank';

/** Until the check is in the app too: once per person, before their first withdrawal. */
export function IdentityCard({ checking, onDone }: { checking: boolean; onDone: () => void }) {
  return (
    <StateCard
      heading="First, confirm it’s you"
      line="We check your NIN once, so your money only ever goes to you. For now you do this on our website, then come back here."
    >
      <Button
        label="Confirm on the website"
        accessibilityHint="Opens our website"
        onPress={() => {
          openWeb(PAGE);
        }}
      />
      <Button variant="tonal" label="I’ve done this" loading={checking} onPress={onDone} />
    </StateCard>
  );
}
