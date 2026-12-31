import { Image } from 'expo-image';
import { View } from 'react-native';

import { pictureFor } from '@/features/customer/domain/balance/entryWords';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import type { Activity } from '@/features/customer/schemas/balance';
import { color, radius, space } from '@/shared/theme';
import { Text } from '@/shared/ui';

const SIZE = 56;
const CARD_HEIGHT = 40;

/** The booking's photo, the card that was used, or letters. All take the same room, so rows line up. */
export function EntryPicture({ entry }: { entry: Activity }) {
  const picture = pictureFor(entry);
  const box = { width: SIZE, height: SIZE, borderRadius: radius.r3 } as const;
  if ('photo' in picture)
    return (
      <Image
        source={{ uri: thumbnailUrl(picture.photo) ?? picture.photo }}
        recyclingKey={entry.id}
        contentFit="cover"
        accessible={false}
        style={[box, { backgroundColor: color.wash }]}
      />
    );
  if ('letters' in picture)
    return (
      <View
        style={[
          box,
          { backgroundColor: color.wash, alignItems: 'center', justifyContent: 'center' },
        ]}
      >
        <Text variant="bodyStrong" maxScale={1}>
          {picture.letters}
        </Text>
      </View>
    );
  return (
    <View style={{ width: SIZE, height: SIZE, justifyContent: 'center' }}>
      <View
        style={{
          height: CARD_HEIGHT,
          borderRadius: radius.r2,
          backgroundColor: color.wallet.base,
          paddingHorizontal: space.s3,
          paddingBottom: space.s2 / 2,
          alignItems: 'flex-end',
          justifyContent: 'flex-end',
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: space.s3,
            top: space.s3,
            width: 12,
            height: space.s3,
            borderRadius: radius.r1,
            backgroundColor: color.wallet.chip,
          }}
        />
        <Text variant="labelSm" tone="onInverse" maxScale={1}>
          {picture.card}
        </Text>
      </View>
    </View>
  );
}
