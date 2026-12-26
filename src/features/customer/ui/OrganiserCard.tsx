import type { ReactNode } from 'react';

import { EventFact } from '@/features/customer/ui/EventFact';
import { initials } from '@/features/customer/ui/initials';
import { FOLLOW_HINT } from '@/features/customer/ui/waitlistWords';
import { Text, useAnnounce } from '@/shared/ui';

type Props = {
  name: string;
  /** The Follow pill (behind ORGANISER_FOLLOW_ENABLED); none: the row is information only. */
  follow?: { button: ReactNode; following: boolean; note: string | null };
};

/**
 * The organiser, the last line of an event's "Good to know" (owner, 2026-12-26, event page F):
 * their initials where the other lines have an icon, their name, and what they are; with following
 * on, a Follow pill beside them and, until followed, why. No followers count, no message button.
 */
export function OrganiserCard({ name, follow }: Props) {
  const note = follow?.note ?? null;
  useAnnounce(note);
  return (
    <EventFact
      testID="organiser"
      leading={
        <Text variant="label" maxScale={1} numberOfLines={1}>
          {initials(name, name)}
        </Text>
      }
      title={name}
      sub="Organiser"
      spoken={`Organised by ${name}`}
      action={follow?.button}
    >
      {follow !== undefined && !follow.following ? (
        <Text variant="bodySm" tone="textSecondary" testID="organiser-hint">
          {FOLLOW_HINT}
        </Text>
      ) : null}
      {note !== null ? (
        <Text
          variant="bodySm"
          tone="textSecondary"
          accessibilityLiveRegion="polite"
          testID="organiser-note"
        >
          {note}
        </Text>
      ) : null}
    </EventFact>
  );
}
