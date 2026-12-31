import { useEffect, useState } from 'react';

import { formatNaira } from '@/shared/lib/formatNaira';
import { Text, useMotionTier } from '@/shared/ui';

const COUNT_MS = 800;
/** Once a visit: coming back from a transaction doesn't count it in again. */
let counted = false;

/** The balance counts up from ₦0 the first time it is seen, then is simply shown. */
export function CountedNaira({ amount }: { amount: number }) {
  const moves = useMotionTier() === 'full' && amount > 0;
  // Null: the amount itself. It starts at 0 so the full amount never flashes first.
  const [part, setPart] = useState<number | null>(() => (counted ? null : 0));
  useEffect(() => {
    if (counted || !moves) return;
    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / COUNT_MS);
      counted = t === 1;
      setPart(counted ? null : Math.round(amount * (1 - (1 - t) ** 4)));
      if (!counted) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [amount, moves]);
  return (
    <Text variant="displayLg" tone="onInverse" align="center" numberOfLines={1} shrinkToFit tabular>
      {formatNaira(moves && part !== null ? part : amount)}
    </Text>
  );
}
