import { MapPin } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { useGeocode } from '@/features/customer/hooks/useGeocode';
import { DetailSection } from '@/features/customer/ui/DetailSection';
import { IconRow } from '@/features/customer/ui/IconRow';
import { openMaps } from '@/features/customer/ui/links';
import { color, pressedOpacity, radius, space } from '@/shared/theme';
import { Text, TextLink } from '@/shared/ui';

/** About a neighbourhood across: close enough to place the listing, wide enough to orient. */
const SPAN = 0.012;
const MAP_RATIO = 16 / 9;

type Props = {
  /** "Lekki, Lagos"; the map's caption. */
  place: string;
  /** The full address, geocoded for the pin and handed to Maps. */
  query: string;
};

/**
 * "Where you'll be" (owner, 2026-12-03): a real map with a pin instead of a text link, still opening
 * the Maps app on a tap. iOS only until the Google key (Apple Maps needs none); Android, a failed
 * lookup or no match keep the address row. The map is a still picture: no pan, zoom or rotate, one
 * tap target over it.
 */
export function WhereSection({ place, query }: Props) {
  // While the lookup runs the address row shows, so a failed lookup never collapses the page; the
  // map replaces it once a point lands (perf review, 2026-12-03).
  const { point } = useGeocode(query);
  const open = () => {
    openMaps(query);
  };
  const label = `${place}, open in Maps`;
  let body;
  if (point !== null) {
    body = (
      <View style={{ gap: space.s5 }}>
        <View
          style={{
            aspectRatio: MAP_RATIO,
            borderRadius: radius.r3,
            borderCurve: 'continuous',
            overflow: 'hidden',
            backgroundColor: color.wash,
          }}
        >
          <MapView
            style={{ flex: 1 }}
            initialRegion={{ ...point, latitudeDelta: SPAN, longitudeDelta: SPAN }}
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            toolbarEnabled={false}
            showsPointsOfInterests={false}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            <Marker coordinate={point} pinColor={color.textPrimary} />
          </MapView>
          {/* One tap target over the still map. */}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={label}
            onPress={open}
            testID="listing-map"
            style={({ pressed }) => ({
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: color.surface,
              opacity: pressed ? 1 - pressedOpacity : 0,
            })}
          />
        </View>
        <View style={{ gap: space.s2 }}>
          <Text variant="bodyStrong">{place}</Text>
          <Text variant="bodySm" tone="textSecondary">
            {query}
          </Text>
          {/* Apple's map tells JS nothing when its tiles fail, so a map that draws only its grey
            grid never stands alone: the address above and this link still work. */}
          <View style={{ alignSelf: 'flex-start' }}>
            <TextLink label="Open in Maps" size="sm" inline onPress={open} />
          </View>
        </View>
      </View>
    );
  } else {
    body = (
      <IconRow
        icon={MapPin}
        title={place}
        subtitle="Open in Maps"
        accessibilityLabel={label}
        onPress={open}
      />
    );
  }
  return (
    <DetailSection label="Where you’ll be" testID="listing-where">
      {body}
    </DetailSection>
  );
}
