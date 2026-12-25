import { ArrowLeft, List } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, View, type ScrollView } from 'react-native';

import { useLegal } from '@/features/customer/hooks/useContent';
import type { LegalSlug } from '@/features/customer/schemas/content';
import { LegalBlocks } from '@/features/customer/ui/LegalBlocks';
import { LoadFailed } from '@/features/customer/ui/LoadFailed';
import { PillButton } from '@/features/customer/ui/PillButton';
import { PRIVACY_URL, TERMS_URL } from '@/shared/config/store';
import { skeletonLine, space } from '@/shared/theme';
import {
  Header,
  IconButton,
  ListRow,
  Screen,
  Sheet,
  Skeleton,
  Text,
  useMotionTier,
} from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

const PAGE: Record<LegalSlug, { title: string; url: string; failed: string }> = {
  terms: { title: 'Terms', url: TERMS_URL, failed: 'Couldn’t load the Terms' },
  privacy: { title: 'Privacy policy', url: PRIVACY_URL, failed: 'Couldn’t load the policy' },
};

const LINES = ['100%', '92%', '97%', '60%'] as const;
// Android reports no end to the sheet's slide; this is just past it.
const SHEET_GONE_MS = 400;

/** Paragraphs, as the page will be. */
function LoadingWords() {
  return (
    <View accessible accessibilityLabel="Loading" style={{ gap: space.s8 }}>
      {[0, 1, 2].map((p) => (
        <View key={p} style={{ gap: space.s3 }}>
          {LINES.map((width) => (
            <Skeleton key={width} height={skeletonLine.caption} width={width} />
          ))}
        </View>
      ))}
    </View>
  );
}

type Props = { slug: LegalSlug; onBack: () => void };

// Owner, 2026-12-25 (T1): one page to read, top to bottom, with a way to jump to a section. Nothing
// is folded away: people must be able to scan what they agree to.
export function LegalScreen({ slug, onBack }: Props) {
  const page = PAGE[slug];
  const legal = useLegal(slug);
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<Record<string, number>>({});
  const headings = useRef<Record<string, View | null>>({});
  /** The section just jumped to, until a screen reader has been moved there. */
  const target = useRef<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const animated = useMotionTier() !== 'none';
  // Scrolling alone leaves a screen reader where it was, so it follows once the sheet has gone.
  const focusTarget = () => {
    const heading = target.current === null ? null : headings.current[target.current];
    target.current = null;
    if (heading) AccessibilityInfo.sendAccessibilityEvent(heading, 'focus');
  };
  useEffect(() => {
    if (Platform.OS === 'ios' || choosing || target.current === null) return;
    const t = setTimeout(focusTarget, SHEET_GONE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [choosing]);
  const jump = (id: string) => {
    target.current = id;
    setChoosing(false);
    scroll.current?.scrollTo({ y: tops.current[id] ?? 0, animated });
  };
  const sections = legal.data?.sections ?? [];
  return (
    <>
      {/* The sign-in pages' white icons stay mounted underneath; this page is white. */}
      <FocusStatusBar style="dark" />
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
            error={legal.error}
            onRetry={() => {
              void legal.refetch();
            }}
          />
        ) : (
          <LoadingWords />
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
            <View
              ref={(v) => {
                headings.current[s.id] = v;
              }}
              accessible
              accessibilityRole="header"
              accessibilityLabel={s.title}
            >
              <Text variant="title">{s.title}</Text>
            </View>
            <LegalBlocks blocks={s.blocks} />
          </View>
        ))}
      </Screen>
      <Sheet
        visible={choosing}
        title="Sections"
        testID="sections"
        scroll
        onDismissed={focusTarget}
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
