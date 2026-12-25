import { Check, ChevronDown, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { borderWidth, color, space } from '@/shared/theme';

import { useDensity, useDensityName } from './DensityProvider';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Extra line under the subtitle (e.g. a needs-attention reason). Read as part of the row. */
  note?: ReactNode;
  /**
   * Controls (buttons) under the row, outside its accessible group: a screen reader reaches each
   * one on its own instead of reading the row as a single element without them.
   */
  actions?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  numberOfLines?: number;
  /**
   * A static row reads as one element by default. Pass false when `trailing` is a control
   * (a button) so iOS does not fold it into the row's label and off the swipe order.
   */
  groupAccessibility?: boolean;
  /** Two-pane lists: the row whose detail is open (spoken as "selected" by the OS). */
  selected?: boolean;
  /** A single-choice option: the row is a radio and this is its state (needs `onPress`). */
  checked?: boolean;
  testID?: string;
};

export function ListRow(p: Props) {
  if (p.actions === undefined) return <Row {...p} ruled />;
  // The rule goes under the controls: row and controls read as one item on screen.
  const rule = { borderBottomWidth: borderWidth.hairline, borderBottomColor: color.border };
  return (
    <View testID={p.testID} style={{ ...rule, paddingBottom: space.s3, gap: space.s2 }}>
      <Row {...p} testID={undefined} ruled={false} />
      {p.actions}
    </View>
  );
}

function Row({
  title,
  subtitle,
  leading,
  trailing,
  note,
  onPress,
  accessibilityLabel,
  numberOfLines = 1,
  groupAccessibility = true,
  selected,
  checked,
  testID,
  ruled,
}: Omit<Props, 'actions'> & { ruled: boolean }) {
  const d = useDensity();
  const name =
    accessibilityLabel ?? [title, subtitle].filter((s) => s !== undefined && s !== '').join(', ');
  const body = (
    <>
      {leading}
      <View style={{ flex: 1, gap: space.s2 }}>
        <Text variant="bodyStrong" numberOfLines={numberOfLines}>
          {title}
        </Text>
        {subtitle !== undefined ? (
          <Text variant="bodySm" tone="textSecondary" numberOfLines={numberOfLines}>
            {subtitle}
          </Text>
        ) : null}
        {note}
      </View>
    </>
  );
  const content = (
    <>
      {body}
      {trailing}
      {/* The chosen option shows, not only speaks: a violet tick (selected state, §1). */}
      {checked === true && trailing === undefined ? (
        <Icon as={Check} size="md" color={color.actionFill} />
      ) : null}
    </>
  );
  const line = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.s5 };
  const style = {
    minHeight: d.rowMin,
    ...line,
    paddingVertical: space.s3,
    ...(ruled ? { borderBottomWidth: borderWidth.hairline, borderBottomColor: color.border } : {}),
  };
  if (onPress === undefined) {
    if (groupAccessibility)
      return (
        <View testID={testID} accessible accessibilityLabel={name} style={style}>
          {content}
        </View>
      );
    return (
      <View testID={testID} style={style}>
        <View accessible accessibilityLabel={name} style={{ flex: 1, ...line }}>
          {body}
        </View>
        {trailing}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole={checked === undefined ? 'button' : 'radio'}
      accessibilityLabel={name}
      accessibilityState={
        checked !== undefined ? { checked } : selected === undefined ? undefined : { selected }
      }
      onPress={onPress}
      style={({ pressed }) => [style, { backgroundColor: pressed ? color.wash : 'transparent' }]}
    >
      {content}
    </Pressable>
  );
}

type SectionProps = { label: string; count?: number; expanded?: boolean; onToggle?: () => void };

export function SectionHeader({ label, count, expanded, onToggle }: SectionProps) {
  const d = useDensity();
  const text = count === undefined ? label : `${label} (${String(count)})`;
  // Customers: the section title role, 23/600 (DESIGN_SYSTEM §3, heading roles; raised from 20 by
  // the owner on 2026-12-25: 20 read small, and the same size as an inner page's title). Staff: a
  // compact label, so dense desk and gate lists keep their rows on screen.
  const customer = useDensityName() === 'customer';
  if (onToggle === undefined)
    return (
      <View
        style={{
          minHeight: d.minTarget,
          justifyContent: 'flex-end',
          paddingTop: customer ? space.s5 : 0,
          paddingBottom: customer ? space.s3 : space.s2,
        }}
      >
        <Text
          variant={customer ? 'title' : 'label'}
          tone={customer ? 'textPrimary' : 'textSecondary'}
          accessibilityRole="header"
        >
          {text}
        </Text>
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ expanded: expanded === true }}
      onPress={onToggle}
      style={{ minHeight: d.minTarget, flexDirection: 'row', alignItems: 'center', gap: space.s2 }}
    >
      <Text variant="label" tone="textSecondary" style={{ flex: 1 }}>
        {text}
      </Text>
      <Icon as={expanded === true ? ChevronDown : ChevronRight} size="sm" tone="textSecondary" />
    </Pressable>
  );
}
