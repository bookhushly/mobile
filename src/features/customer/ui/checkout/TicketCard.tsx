import { Minus, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { spokenNaira } from '@/features/customer/ui/PriceTag';
import { TearLine } from '@/features/customer/ui/TearLine';
import { color, radius, space } from '@/shared/theme';
import { formatNaira, IconButton, Text, useDensity } from '@/shared/ui';

const STUB = 90;

type Props = {
  name: string;
  /** 0 → Free. */
  price: number;
  description: string | null;
  /** "Sold out" or "4 left". */
  stock: string | null;
  /** The organiser's VIP ticket: the deep violet card with a gold price. */
  vip: boolean;
  /** Null when it can't be bought now: no stub. */
  count: { value: number; max: number } | null;
  onChange: (n: number) => void;
  /** The count is tapped, to type a number. */
  onAsk: () => void;
};

/** One ticket type as a ticket (owner, 2026-12-26, Choose tickets B): what it is, and a stub to count on. */
export function TicketCard({
  name,
  price,
  description,
  stock,
  vip,
  count,
  onChange,
  onAsk,
}: Props) {
  const d = useDensity();
  const strong = vip ? 'onInverse' : 'textPrimary';
  const quiet = vip ? 'onInverseMuted' : 'textSecondary';
  const cost = price > 0 ? `${spokenNaira(price)} each` : 'Free';
  return (
    <View
      testID={`ticket-${name}`}
      style={{
        flexDirection: 'row',
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: vip ? color.event.base : color.wash,
      }}
    >
      <View
        accessible
        accessibilityLabel={[name, cost, stock, description].filter((s) => s !== null).join(', ')}
        style={{ flex: 1, justifyContent: 'space-between', gap: space.s5, padding: space.s7 }}
      >
        <View style={{ gap: space.s2 }}>
          <Text variant="headline" tone={strong}>
            {name}
          </Text>
          {description === null ? null : (
            <Text variant="bodySm" tone={quiet}>
              {description}
            </Text>
          )}
          {stock === null ? null : (
            <Text variant="bodySm" tone={vip ? 'onEvent' : count === null ? quiet : 'warningFg'}>
              {stock}
            </Text>
          )}
        </View>
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.s3 }}
        >
          <Text variant="title" tone={vip ? 'onEvent' : 'textPrimary'} tabular>
            {price > 0 ? formatNaira(price) : 'Free'}
          </Text>
          {price > 0 ? (
            <Text variant="bodySm" tone={quiet}>
              each
            </Text>
          ) : null}
        </View>
      </View>
      {count === null ? null : (
        <>
          <TearLine dash={vip ? color.onInverseMuted : color.borderStrong} />
          <View
            testID={`qty-${name}`}
            style={{
              width: STUB,
              alignItems: 'center',
              justifyContent: 'center',
              // Three targets one above the other: the gap keeps + and − from being hit for the count.
              gap: d.targetGap,
              paddingVertical: space.s3,
            }}
          >
            <IconButton
              icon={Plus}
              accessibilityLabel={`Increase ${name}`}
              disabled={count.value >= count.max}
              onPress={() => {
                onChange(count.value + 1);
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${String(count.value)} chosen`}
              accessibilityHint="Type a number"
              accessibilityLiveRegion="polite"
              onPress={onAsk}
              testID={`count-${name}`}
              style={{
                minWidth: d.minTarget,
                minHeight: d.minTarget,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                variant="headline"
                tone={strong}
                tabular
                style={{ textDecorationLine: 'underline' }}
              >
                {String(count.value)}
              </Text>
            </Pressable>
            <IconButton
              icon={Minus}
              accessibilityLabel={`Decrease ${name}`}
              disabled={count.value <= 0}
              onPress={() => {
                onChange(count.value - 1);
              }}
            />
          </View>
        </>
      )}
    </View>
  );
}
