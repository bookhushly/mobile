import type { ReactElement, ReactNode, Ref } from 'react';
import { View, type RefreshControlProps, type ScrollView } from 'react-native';

import { AccountCover, COVER_CLOCK } from '@/features/customer/ui/AccountCover';
import { PhotoFan } from '@/features/customer/ui/PhotoFan';
import { space } from '@/shared/theme';
import { Screen, Stack, Text, useAnnounce } from '@/shared/ui';

/** How far the photo cards rise into the cover's foot. */
const FAN_RISE = 176;

type Props = {
  /** The page's title, white over the cover. */
  page: string;
  /** On the title's line (the bell). */
  right?: ReactNode;
  cover: number;
  photos: readonly [number, number, number];
  kind: 'booking' | 'saved';
  photosLabel: string;
  /** The cards look washed out: their content didn't load. */
  faded?: boolean;
  title: string;
  message: string;
  /** Between the words and the buttons: something that needs an answer first. */
  notice?: ReactNode;
  actions: ReactNode;
  /** Under the page (the Undo after a heart). */
  footer?: ReactNode;
  /** The sections under the buttons. */
  children?: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  scrollRef?: Ref<ScrollView>;
  /** The page reports a result (nothing loaded): its heading is read out when it appears. */
  announce?: boolean;
  testID?: string;
};

// Owner, 2026-12-25: a tab with nothing of its own to list yet (signed out, no bookings, nothing
// loaded) opens on a photo cover with three cards where the content will be, says why in a heading
// and a line, and gives one clear next step.
export function CoverPage(p: Props) {
  useAnnounce(p.announce === true ? `${p.title}. ${p.message}` : null, true);
  return (
    <Screen
      scroll
      overlayHeader
      overlayUntil={COVER_CLOCK}
      gap="section"
      footer={p.footer}
      {...(p.scrollRef === undefined ? {} : { scrollRef: p.scrollRef })}
      {...(p.refreshControl === undefined ? {} : { refreshControl: p.refreshControl })}
    >
      <AccountCover
        title={p.page}
        image={null}
        nextLine={null}
        fallback={p.cover}
        right={p.right}
      />
      <View
        testID={p.testID}
        style={{ marginTop: -(FAN_RISE + space.s8), alignItems: 'center', gap: space.s7 }}
      >
        <PhotoFan
          photos={p.photos}
          kind={p.kind}
          faded={p.faded}
          accessibilityLabel={p.photosLabel}
        />
        <Stack gap="s3" style={{ alignItems: 'center' }}>
          <Text variant="titleLg" align="center" accessibilityRole="header">
            {p.title}
          </Text>
          <Text variant="bodySm" tone="textSecondary" align="center">
            {p.message}
          </Text>
        </Stack>
        {/* One stack: a notice that turns out to be nothing leaves no gap behind. */}
        <Stack
          gap="s5"
          style={{ alignSelf: 'stretch' }}
          {...(p.testID === undefined ? {} : { testID: `${p.testID}-actions` })}
        >
          {p.notice}
          {p.actions}
        </Stack>
      </View>
      {p.children}
    </Screen>
  );
}
