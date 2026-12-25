import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { space } from '@/shared/theme';

import { useDensity, useDensityName } from './DensityProvider';
import { Text } from './Text';

type Props = {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  /**
   * Set by `Screen` on customer pages, which split the header in two (DESIGN_SYSTEM §3, heading
   * roles): `bar` is the row of buttons that stays put, `title` the page title that scrolls with
   * the content. Leave it unset elsewhere: the header draws both, on one line.
   */
  part?: 'bar' | 'title';
  /** With `part="bar"`: show the title small in the bar, once the page title has scrolled away. */
  compactTitle?: boolean;
};

/**
 * The page header (owner, 2026-12-24, heading roles option 1 with layout E). An inner page, one
 * with a Back or Close button, carries its title on that button's line, `headline` 20/600: centred
 * when it fits, beside the button when it is long, so the content starts 60 pt higher than with a
 * title under the button. A top-level page (no left button) leads with a `display` 36/600 page title, which
 * scrolls away and leaves a small copy in the bar. Staff pages always use the inline shape.
 */
export function Header({ title, subtitle, left, right, part, compactTitle = false }: Props) {
  const customer = useDensityName() === 'customer';
  if (!customer || left !== undefined) {
    return <InlineHeader title={title} subtitle={subtitle} left={left} right={right} />;
  }
  if (part === 'bar') return <Bar right={right} title={compactTitle ? title : ''} />;
  if (part === 'title') return <PageTitle title={title} subtitle={subtitle} />;
  if (title === '') return <Bar right={right} title="" />;
  // The title stays put here, so its buttons share its line (owner, 2026-12-25): a row of their
  // own above it wasted the top of the page.
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s5, paddingTop: space.s5 }}
    >
      <View style={{ flex: 1 }}>
        <PageTitle title={title} subtitle={subtitle} />
      </View>
      {right}
    </View>
  );
}

// The bar over a top-level page: its actions, and the small title once the page title is gone.
function Bar({ right, title }: { right: ReactNode; title: string }) {
  const d = useDensity();
  if (right === undefined && title === '') return null;
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: d.rowMin }}
    >
      <View style={{ flex: 1 }}>
        {title === '' ? null : (
          // A copy of the page title, which readers have already met: not a second heading.
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text variant="headline" numberOfLines={1}>
              {title}
            </Text>
          </View>
        )}
      </View>
      {right}
    </View>
  );
}

/** The large page title on its own, for pages that draw their header themselves (flows, done screens). */
export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  // No title (a back button over a page with its own heading): no empty heading for readers.
  if (title === '') return null;
  return (
    <View style={{ gap: space.s3 }}>
      <Text variant="display" accessibilityRole="header">
        {title}
      </Text>
      {subtitle !== undefined ? (
        <Text variant="bodySm" tone="textSecondary">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

// The title on the button line: every inner page, and every staff page, so the content leads.
type Widths = { row?: number; left?: number; right?: number; text?: number };

// The title on the button line: every inner page, and every staff page, so the content leads.
// Customers (owner, 2026-12-24, layout E): centred in the bar when it fits on one line between
// equal margins; a longer title moves left beside the button and may wrap to two lines rather than
// being cut. Staff keep one line, left-aligned, on their dense pages.
function InlineHeader({ title, subtitle, left, right }: Omit<Props, 'part' | 'compactTitle'>) {
  const d = useDensity();
  const customer = useDensityName() === 'customer';
  const [w, setW] = useState<Widths>({});
  const measure = (key: keyof Widths) => (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    setW((prev) => (prev[key] === width ? prev : { ...prev, [key]: width }));
  };
  const balance = customer && title !== '';
  // The centred title keeps equal margins: the wider of the two sides on both.
  const side = Math.max(
    left === undefined ? 0 : (w.left ?? Number.NaN),
    right === undefined ? 0 : (w.right ?? Number.NaN),
  );
  const room = (w.row ?? Number.NaN) - 2 * (side + space.s3);
  const known = balance && w.text !== undefined && !Number.isNaN(room);
  const centred = known && (w.text ?? 0) <= room;
  const subtitleText =
    subtitle === undefined ? null : (
      <Text
        variant="bodySm"
        tone="textSecondary"
        align={centred ? 'center' : undefined}
        numberOfLines={1}
      >
        {subtitle}
      </Text>
    );
  return (
    <View
      testID="header-bar"
      onLayout={balance ? measure('row') : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: d.rowMin }}
    >
      {left === undefined ? null : (
        <View testID="header-left" onLayout={balance ? measure('left') : undefined}>
          {left}
        </View>
      )}
      <View style={{ flex: 1, gap: space.s2 }}>
        {title === '' || centred ? null : (
          <Text
            variant="headline"
            accessibilityRole="header"
            numberOfLines={customer ? 2 : 1}
            // Hidden for the one frame before the widths are known, so it doesn't jump.
            style={balance && !known ? { opacity: 0 } : undefined}
          >
            {title}
          </Text>
        )}
        {centred ? null : subtitleText}
      </View>
      {right === undefined ? null : (
        <View onLayout={balance ? measure('right') : undefined}>{right}</View>
      )}
      {centred ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: side + space.s3,
            right: side + space.s3,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
            gap: space.s2,
          }}
        >
          <Text variant="headline" accessibilityRole="header" align="center" numberOfLines={1}>
            {title}
          </Text>
          {subtitleText}
        </View>
      ) : null}
      {balance ? (
        // The title's own width on one line, measured out of sight.
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, opacity: 0 }}
        >
          <View testID="header-measure" onLayout={measure('text')}>
            <Text variant="headline" numberOfLines={1}>
              {title}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
