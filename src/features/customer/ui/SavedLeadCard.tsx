import { View } from 'react-native';

import type { SavedLead } from '@/features/customer/domain/savedPage';
import { HeartButton } from '@/features/customer/ui/HeartButton';
import { savedPrice } from '@/features/customer/ui/savedPrice';
import { useStacked } from '@/features/customer/ui/useStacked';
import { color, elevation, radius, space } from '@/shared/theme';
import { Button, Text } from '@/shared/ui';

const ACTION = {
  event: 'Get tickets',
  hotel: 'See rooms',
  apartment: 'See the apartment',
} as const;
/** They may already have a ticket, so it opens the event rather than sells it. */
const UNSURE = 'See the event';

type Props = {
  lead: SavedLead;
  onOpen: () => void;
  onToggle: () => void;
};

function Fact({
  label,
  value,
  spoken,
  line,
  end,
}: {
  label: string;
  value: string;
  spoken: string;
  line: string | null;
  end: boolean;
}) {
  const align = end ? 'right' : 'left';
  return (
    <View
      accessible
      accessibilityLabel={[label, spoken, line].filter((s) => s !== null).join(', ')}
      // A long venue wraps in its own column rather than pushing the column to a new line.
      style={{ flexShrink: 1, ...(end ? { maxWidth: '60%' } : {}) }}
    >
      <Text variant="bodySm" tone="textSecondary" align={align}>
        {label}
      </Text>
      <Text variant="headline" align={align}>
        {value}
      </Text>
      {line === null ? null : (
        <Text variant="bodySm" align={align} numberOfLines={2}>
          {line}
        </Text>
      )}
    </View>
  );
}

// Saved, D (owner, 2026-12-25): the one saved thing to act on now, said to the person, with what
// they need to decide and the one button. The rest of the page is theirs to browse.
export function SavedLeadCard({ lead, onOpen, onToggle }: Props) {
  const price = savedPrice(lead.price);
  const stacked = useStacked();
  return (
    <View
      testID="saved-lead"
      style={{
        gap: space.s5,
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
        ...elevation.e3,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s3 }}>
        <View style={{ flex: 1 }}>
          <Text variant="headline" accessibilityRole="header">
            {lead.heading}
          </Text>
          {lead.sub === '' ? null : (
            <Text variant="bodySm" tone="textSecondary">
              {lead.sub}
            </Text>
          )}
        </View>
        {/* Its 48 target reaches into the padding, so the heart sits level with the heading. */}
        <View style={{ marginTop: -space.s3, marginRight: -space.s3 }}>
          <HeartButton bare title={lead.title} saved onToggle={onToggle} />
        </View>
      </View>
      {lead.left === null ? (
        price === null ? null : (
          <View accessible accessibilityLabel={price.spoken}>
            <Text variant="headline">{price.shown}</Text>
          </View>
        )
      ) : (
        <View
          style={{
            flexDirection: stacked ? 'column' : 'row',
            justifyContent: 'space-between',
            gap: space.s5,
          }}
        >
          <Fact {...lead.left} spoken={lead.left.value} end={false} />
          {lead.right === null ? null : price !== null ? (
            <Fact {...lead.right} value={price.shown} spoken={price.spoken} end={!stacked} />
          ) : lead.right.line !== null ? (
            <Fact
              label="Where"
              value={lead.right.line}
              spoken={lead.right.line}
              line={null}
              end={!stacked}
            />
          ) : null}
        </View>
      )}
      <Button label={lead.unsure ? UNSURE : ACTION[lead.item.kind]} onPress={onOpen} />
    </View>
  );
}
