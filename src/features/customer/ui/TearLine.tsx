import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { color, space } from '@/shared/theme';

const NOTCH = space.s7;
const INSET = 20;

type Props = {
  /** The dashes, on the ticket's own colour. */
  dash: string;
  /** What shows through the notches: the page behind the ticket. */
  behind?: string;
};

/**
 * Where a ticket tears: a dashed line down it with a notch at each end. The ticket clips
 * (`overflow: 'hidden'`), so each notch is half a circle. Drawn, because one dashed side doesn't
 * render on iOS.
 */
export function TearLine({ dash, behind = color.surface }: Props) {
  const [height, setHeight] = useState(0);
  const end = Math.max(INSET, height - INSET);
  const notch = {
    position: 'absolute' as const,
    left: -NOTCH / 2,
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    backgroundColor: behind,
  };
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={(e) => {
        setHeight(e.nativeEvent.layout.height);
      }}
      style={{ width: 0, alignSelf: 'stretch' }}
    >
      <View style={{ position: 'absolute', left: -1, top: 0 }}>
        <Svg width={2} height={height}>
          <Line
            x1={1}
            x2={1}
            y1={INSET}
            y2={end}
            stroke={dash}
            strokeWidth={2}
            strokeDasharray="6 5"
          />
        </Svg>
      </View>
      <View style={[notch, { top: -NOTCH / 2 }]} />
      <View style={[notch, { bottom: -NOTCH / 2 }]} />
    </View>
  );
}
