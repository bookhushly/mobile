import { ArrowLeft, List } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import { View } from 'react-native';

import { useLegal } from '@/features/customer/hooks/useContent';
import type { LegalSlug } from '@/features/customer/schemas/content';
import { LegalBlocks } from '@/features/customer/ui/LegalBlocks';
import { LoadFailed } from '@/features/customer/ui/LoadFailed';
import { PillButton } from '@/features/customer/ui/PillButton';
import { PRIVACY_URL, TERMS_URL } from '@/shared/config/store';
import { space } from '@/shared/theme';
import {
  Header,
  IconButton,
  ListRow,
  Screen,
  Sheet,
  SkeletonRows,
  Text,
  useMotionTier,
} from '@/shared/ui';

const PAGE: Record<LegalSlug, { title: string; url: string; failed: string }> = {
  terms: { title: 'Terms', url: TERMS_URL, failed: 'Couldn’t load the Terms' },
  privacy: { title: 'Privacy policy', url: PRIVACY_URL, failed: 'Couldn’t load the policy' },
};

type Props = { slug: LegalSlug; onBack: () => void };

// Owner, 2026-12-25 (T1): one page to read, top to bottom, with a way to jump to a section. Nothing
// is folded away: people must be able to scan what they agree to.
export function LegalScreen({ slug, onBack }: Props) {
  const page = PAGE[slug];
  const legal = useLegal(slug);
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<Record<string, number>>({});
  const [choosing, setChoosing] = useState(false);
  const animated = useMotionTier() !== 'none';
  const jump = (id: string) => {
    setChoosing(false);
    scroll.current?.scrollTo({ y: tops.current[id] ?? 0, animated });
  };
  const sections = legal.data?.sections ?? [];
  return (
    <>
      <Screen
        scroll
        gap="section"
        scrollRef={scroll}
        header={
          <Header
            title={page.title}
            left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
          />
        }
      >
        {legal.data !== null ? (
          <View style={{ gap: space.s5 }}>
            <Text variant="bodySm" tone="textSecondary">
              {`Last updated ${legal.data.updated}`}
            </Text>
            <PillButton
              icon={List}
              label="Jump to a section"
              onPress={() => {
                setChoosing(true);
              }}
            />
          </View>
        ) : legal.failed ? (
          <LoadFailed
            title={page.failed}
            url={page.url}
            onRetry={() => {
              void legal.refetch();
            }}
          />
        ) : (
          <SkeletonRows count={8} />
        )}
        {sections.map((s) => (
          <View
            key={s.id}
            testID={`section-${s.id}`}
            onLayout={(e) => {
              tops.current[s.id] = e.nativeEvent.layout.y;
            }}
            style={{ gap: space.s5 }}
          >
            <Text variant="title" accessibilityRole="header">
              {s.title}
            </Text>
            <LegalBlocks blocks={s.blocks} />
          </View>
        ))}
      </Screen>
      <Sheet
        visible={choosing}
        title="Sections"
        scroll
        onClose={() => {
          setChoosing(false);
        }}
      >
        <View>
          {sections.map((s) => (
            <ListRow
              key={s.id}
              title={s.title}
              numberOfLines={2}
              onPress={() => {
                jump(s.id);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
