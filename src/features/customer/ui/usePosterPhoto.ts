import type { ImageLoadEventData } from 'expo-image';
import { useState } from 'react';
import { PixelRatio, useWindowDimensions } from 'react-native';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';

/** Sharp enough for a poster as wide as the phone; past this only the download grows. */
const WIDEST = 1080;

/** How wide a copy of a poster to ask for: the same on every screen, so it downloads once. */
export function posterPixels(window: { width: number; height: number }, scale: number): number {
  return Math.min(WIDEST, Math.round(Math.min(window.width, window.height) * scale));
}

/** An event's poster width everywhere it is shown whole, large or small. */
export function usePosterPixels(): number {
  return posterPixels(useWindowDimensions(), PixelRatio.get());
}

/**
 * An event photo and its own shape. The resized copy is tried first, then the original; after both
 * fail, `failed`. Only the first shape counts: on Android a new size loads the picture again, and
 * its rounded size would change the shape again, for ever.
 */
export function usePosterPhoto(uri: string, pixels: number, onShape?: (ratio: number) => void) {
  const [ratio, setRatio] = useState<number | null>(null);
  const small = thumbnailUrl(uri, pixels) ?? uri;
  const [tries, setTries] = useState(0);
  return {
    ratio,
    failed: tries >= (small === uri ? 1 : 2),
    source: { uri: tries === 0 ? small : uri },
    onError: () => {
      setTries((n) => n + 1);
    },
    onLoad: ({ source }: Pick<ImageLoadEventData, 'source'>) => {
      if (ratio !== null || source.width <= 0 || source.height <= 0) return;
      const shape = source.width / source.height;
      setRatio(shape);
      onShape?.(shape);
    },
  };
}
