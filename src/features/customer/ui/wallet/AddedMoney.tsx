import { Image } from 'expo-image';
import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { withinReach, type Reachable } from '@/features/customer/domain/balance/addMoney';
import { CARD_IMAGE_WIDTH, thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { useAfterTopup } from '@/features/customer/hooks/useAddMoney';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import { useSaved } from '@/features/customer/hooks/useSaved';
import { useSavedFacts } from '@/features/customer/hooks/useSavedFacts';
import type { Started } from '@/features/customer/offline/topupStore';
import { savedPrice } from '@/features/customer/ui/savedPrice';
import { useStacked } from '@/features/customer/ui/useStacked';
import { ResultHero, ResultRow } from '@/features/customer/ui/wallet/ResultHero';
import { clock } from '@/shared/api/instance';
import { formatNaira } from '@/shared/lib/formatNaira';
import { successHaptic } from '@/shared/platform/haptics';
import { color, radius, space } from '@/shared/theme';
import { Button, Screen, SectionHeader, Text, useAnnounce } from '@/shared/ui';

type Props = {
  userId: string;
  topup: Started;
  heading: string;
  onDone: () => void;
  onDetails: () => void;
  onOpenListing: (kind: Reachable['kind'], id: string) => void;
};

function Place({ place, onPress }: { place: Reachable; onPress: () => void }) {
  const price = savedPrice(place.price);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={price === null ? place.title : `${place.title}, ${price.spoken}`}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, gap: space.s3, opacity: pressed ? 0.85 : 1 })}
    >
      <Image
        source={
          place.image === null
            ? undefined
            : { uri: thumbnailUrl(place.image, CARD_IMAGE_WIDTH) ?? place.image }
        }
        contentFit="cover"
        accessible={false}
        style={{
          width: '100%',
          aspectRatio: 3 / 2,
          borderRadius: radius.r4,
          backgroundColor: color.wash,
        }}
      />
      <View>
        <Text variant="bodyStrong" numberOfLines={1}>
          {place.title}
        </Text>
        <Text variant="bodySm" tone="textSecondary">
          {price?.shown}
        </Text>
      </View>
    </Pressable>
  );
}

/** Shown once our server says the money is in, never before. */
export function AddedMoney({ userId, topup, heading, onDone, onDetails, onOpenListing }: Props) {
  const after = useAfterTopup(userId, topup);
  const hidden = useBalanceHidden((s) => s.hidden);
  const { items } = useSaved(userId);
  const { facts } = useSavedFacts(items);
  const stacked = useStacked();
  const { data } = after;
  const near = data === undefined ? [] : withinReach(items, facts, data.balance, clock.serverNow());
  useAnnounce(`${heading}. ${formatNaira(topup.amount)}`, true);
  useEffect(() => {
    successHaptic();
  }, []);
  return (
    <Screen
      scroll
      gap="section"
      overlayHeader
      footer={
        <>
          <Button label="Done" onPress={onDone} />
          <Button variant="tonal" label="See the details" onPress={onDetails} />
        </>
      }
    >
      <ResultHero
        icon={Check}
        good
        heading={heading}
        amount={topup.amount}
        entries={data?.entries ?? []}
      />
      {after.isError || hidden !== false ? null : (
        <View>
          {data?.had == null ? null : <ResultRow label="You had" value={formatNaira(data.had)} />}
          <ResultRow
            label="Balance now"
            value={data === undefined ? undefined : formatNaira(data.balance)}
          />
        </View>
      )}
      {near.length === 0 ? null : (
        <View>
          <SectionHeader label="From your saved, within reach" />
          <View style={{ flexDirection: stacked ? 'column' : 'row', gap: space.s5 }}>
            {near.map((place) => (
              <Place
                key={`${place.kind}:${place.id}`}
                place={place}
                onPress={() => {
                  onOpenListing(place.kind, place.id);
                }}
              />
            ))}
          </View>
        </View>
      )}
    </Screen>
  );
}
