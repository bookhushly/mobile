import { Image } from 'expo-image';
import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import type { Journey, Stamp } from '@/features/customer/domain/journey';
import type { MyBooking } from '@/features/customer/domain/myBookings';
import { borderWidth, color, elevation, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

const PHOTO = 72;
const RING = 4;
const TICK = 24;
// The dotted line runs through the photos' centres.
const LINE_TOP = RING + PHOTO / 2;

type Props = {
  journey: Journey;
  onOpen: (b: MyBooking) => void;
};

function StampView({ stamp, onOpen }: { stamp: Stamp; onOpen: (b: MyBooking) => void }) {
  const said = stamp.next
    ? `Next: ${stamp.label}, ${stamp.date}`
    : `${stamp.label}, ${stamp.date}, done`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said}
      onPress={() => {
        onOpen(stamp.booking);
      }}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: space.s5,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          padding: RING - borderWidth.thick,
          borderRadius: radius.rFull,
          borderWidth: borderWidth.thick,
          borderStyle: stamp.next ? 'dashed' : 'solid',
          borderColor: stamp.next ? color.borderStrong : color.selectedWash,
          backgroundColor: color.surface,
        }}
      >
        <Image
          source={stamp.booking.thumbUrl ?? stamp.booking.imageUrl ?? undefined}
          contentFit="cover"
          accessible={false}
          style={{
            width: PHOTO,
            height: PHOTO,
            borderRadius: radius.rFull,
            backgroundColor: color.wash,
          }}
        />
        {stamp.next ? (
          <View
            style={{
              position: 'absolute',
              bottom: -space.s3,
              alignSelf: 'center',
              paddingHorizontal: space.s3,
              borderRadius: radius.rFull,
              backgroundColor: color.inverse,
            }}
          >
            <Text variant="labelSm" tone="onInverse" maxScale={1.2}>
              Next
            </Text>
          </View>
        ) : (
          <View
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              width: TICK,
              height: TICK,
              borderRadius: radius.rFull,
              backgroundColor: color.selectedFill,
              borderWidth: borderWidth.thick,
              borderColor: color.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon as={Check} size={16} tone="onAction" />
          </View>
        )}
      </View>
      <View style={{ alignItems: 'center', alignSelf: 'stretch' }}>
        <Text variant="label" align="center" numberOfLines={1}>
          {stamp.label}
        </Text>
        <Text variant="caption" tone="textSecondary" align="center" numberOfLines={1}>
          {stamp.date}
        </Text>
      </View>
    </Pressable>
  );
}

// Account, "Your journey so far" (owner, 2026-12-25, M2): every place they went, as stamps on a
// line, the next trip dashed at the end. Built from their own bookings: nothing is made up.
export function JourneyCard({ journey, onOpen }: Props) {
  const { count, since, stamps } = journey;
  const trips = `${String(count)} ${count === 1 ? 'booking' : 'bookings'}`;
  return (
    <View
      testID="account-journey"
      style={{
        gap: space.s7,
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
        ...elevation.e3,
      }}
    >
      <View>
        <Text variant="headline" accessibilityRole="header">
          Your journey so far
        </Text>
        <Text variant="bodySm" tone="textSecondary">
          {since === null ? trips : `${trips} since ${since}`}
        </Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {stamps.length > 1 ? (
          // From the first photo's centre to the last's: half a column in from each side.
          <View
            pointerEvents="none"
            style={{ position: 'absolute', top: LINE_TOP, left: 0, right: 0, flexDirection: 'row' }}
          >
            <View style={{ flex: 1 }} />
            <View
              style={{
                flex: 2 * (stamps.length - 1),
                height: borderWidth.thick,
                borderWidth: borderWidth.hairline,
                borderStyle: 'dashed',
                borderColor: color.border,
              }}
            />
            <View style={{ flex: 1 }} />
          </View>
        ) : null}
        {stamps.map((s) => (
          <StampView key={`${s.booking.kind}:${s.booking.id}`} stamp={s} onOpen={onOpen} />
        ))}
      </View>
    </View>
  );
}
