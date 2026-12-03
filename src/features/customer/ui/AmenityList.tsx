import { View } from 'react-native';

import { amenityIcon } from '@/features/customer/ui/amenityIcon';
import { space, typeVariants } from '@/shared/theme';
import { Button, Divider, Icon, Text } from '@/shared/ui';

/** How many amenities show before "All amenities". */
export const AMENITIES_SHOWN = 6;

type Props = {
  amenities: readonly string[];
  /** Absent: every item shows (the sheet itself). */
  onShowAll?: () => void;
  testID?: string;
};

/** Expedia's "About this property": each amenity with its own icon, two to a row. */
function AmenityLines({ items }: { items: readonly string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.s6 }}>
      {items.map((a) => (
        <View
          key={a}
          style={{
            width: '50%',
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: space.s3,
            paddingRight: space.s3,
          }}
        >
          {/* Level with the first line when the name wraps (icon rules §6). */}
          <View style={{ height: typeVariants.body.lineHeight, justifyContent: 'center' }}>
            <Icon as={amenityIcon(a)} size="md" />
          </View>
          <Text variant="body" style={{ flex: 1 }}>
            {a}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The "All amenities" sheet (Airbnb's "What this place offers", owner 2026-12-03: the two-column
 * grid read as one crowded block there): one amenity per row, the icon beside its name, a hairline
 * between rows.
 */
export function AmenityRows({ items }: { items: readonly string[] }) {
  return (
    <View testID="amenity-rows">
      {items.map((a, i) => (
        <View key={a}>
          {i > 0 ? <Divider /> : null}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.s5,
              paddingVertical: space.s6,
            }}
          >
            <Icon as={amenityIcon(a)} size="md" />
            <Text variant="body" style={{ flex: 1 }}>
              {a}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// Mobbin §4: the first six, then "All amenities" (a sheet the screen owns: one Modal at a time).
export function AmenityList({ amenities, onShowAll, testID }: Props) {
  if (amenities.length === 0) return null;
  const more = onShowAll !== undefined && amenities.length > AMENITIES_SHOWN;
  return (
    <View testID={testID} style={{ gap: space.s4 }}>
      <AmenityLines items={more ? amenities.slice(0, AMENITIES_SHOWN) : amenities} />
      {more ? (
        <Button
          variant="secondary"
          label={`All amenities (${String(amenities.length)})`}
          onPress={onShowAll}
        />
      ) : null}
    </View>
  );
}
