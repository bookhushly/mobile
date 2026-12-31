import { ArrowLeft, Check, CircleAlert, Clock } from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import type { Step } from '@/features/customer/domain/balance/walletState';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Card, Icon, Text } from '@/shared/ui';

export const DOT = 28;
const CORE = 12;
const LINE = 4;

const circle = {
  width: DOT,
  height: DOT,
  borderRadius: radius.rFull,
  alignItems: 'center',
  justifyContent: 'center',
} as const;

export function StepDot({ state }: { state: string }) {
  if (state === 'done')
    return (
      <View style={[circle, { backgroundColor: color.actionFill }]}>
        <Icon as={Check} size="xs" tone="onAction" strokeWidth={2.5} />
      </View>
    );
  if (state === 'wait')
    return (
      <View style={circle}>
        <Icon as={Clock} size="md" />
      </View>
    );
  if (state === 'back')
    return (
      <View style={circle}>
        <Icon as={CircleAlert} size="md" color={color.status.warning.solid} />
      </View>
    );
  const now = state === 'now';
  return (
    <View
      style={[
        circle,
        {
          borderWidth: borderWidth.thick,
          borderColor: now ? color.actionFill : color.borderStrong,
          backgroundColor: color.surface,
        },
      ]}
    >
      {now ? (
        <View
          style={{
            width: CORE,
            height: CORE,
            borderRadius: radius.rFull,
            backgroundColor: color.actionFill,
          }}
        />
      ) : null}
    </View>
  );
}

function Track({ from, to }: { from: string; to: string }) {
  if (to === 'back')
    return (
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Icon as={ArrowLeft} size="sm" color={color.status.warning.solid} />
      </View>
    );
  return (
    <View
      style={{
        flex: 1,
        height: LINE,
        borderRadius: radius.r1,
        backgroundColor: from === 'done' ? color.actionFill : color.border,
      }}
    />
  );
}

/** A long word ("Bookhushly") at the normal size, and what the card's sides take. */
const WORD = 76;
const SIDES = 83;

/** Where the money is, left to right; one under the other when the words wouldn't fit. */
export function Steps({ steps }: { steps: readonly Step[] }) {
  const last = steps.length - 1;
  const { width, fontScale } = useWindowDimensions();
  if (WORD * fontScale > (width - SIDES) / steps.length)
    return (
      <View style={{ gap: space.s5 }}>
        {steps.map((s) => (
          <View
            key={s.label}
            accessible
            accessibilityLabel={[s.label, s.note].filter((w) => w !== '').join(', ')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.s5 }}
          >
            <StepDot state={s.state} />
            <View style={{ flex: 1 }}>
              <Text variant="labelSm">{s.label}</Text>
              <Text variant="caption" tone="textMuted">
                {s.note}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  return (
    <View style={{ gap: space.s3 }}>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}
      >
        {steps.map((s, i) => (
          <Fragment key={s.label}>
            {i > 0 ? <Track from={steps[i - 1]?.state ?? ''} to={s.state} /> : null}
            <StepDot state={s.state} />
          </Fragment>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.s3 }}>
        {steps.map((s, i) => {
          const align = i === 0 ? 'left' : i === last ? 'right' : 'center';
          return (
            <View
              key={s.label}
              accessible
              accessibilityLabel={[s.label, s.note].filter((w) => w !== '').join(', ')}
              style={{ flex: 1 }}
            >
              <Text variant="labelSm" align={align}>
                {s.label}
              </Text>
              <Text variant="caption" tone="textMuted" align={align}>
                {s.note}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

type Props = {
  heading: string;
  line: string;
  steps?: readonly Step[];
  children?: ReactNode;
};

/** What is happening with their money, in words. Only its words change; the page stays. */
export function StateCard({ heading, line, steps = [], children }: Props) {
  return (
    <Card>
      <View testID="wallet-state" style={{ gap: space.s5 }}>
        <View accessibilityLiveRegion="polite">
          <Text variant="bodyStrong" accessibilityRole="header">
            {heading}
          </Text>
          <Text variant="bodySm" tone="textSecondary">
            {line}
          </Text>
        </View>
        {steps.length === 0 ? null : <Steps steps={steps} />}
        {children}
      </View>
    </Card>
  );
}
