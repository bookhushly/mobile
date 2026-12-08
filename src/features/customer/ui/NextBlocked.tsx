import { useAnnounce } from '@/shared/ui/announce';
import { Text } from '@/shared/ui';

type Props = { why: string | null; testID?: string };

// The line above a flow's Next while it is off: what to do to go on, so a greyed button never
// leaves a person guessing. Calm secondary text, not a banner (nothing has gone wrong); read out
// when it changes.
export function NextBlocked({ why, testID }: Props) {
  useAnnounce(why);
  if (why === null) return null;
  return (
    <Text variant="bodySm" tone="textSecondary" accessibilityLiveRegion="polite" testID={testID}>
      {why}
    </Text>
  );
}
