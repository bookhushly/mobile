import {
  COVER_CLOCK,
  COVER_HEIGHT,
  PROFILE_COVER_HEIGHT,
} from '@/features/customer/ui/AccountCover';
import { color } from '@/shared/theme';

// The white clock sits in the status bar, over whatever part of the cover has scrolled under it.
// Until it turns dark (COVER_CLOCK), the tint must still be at full strength there.
it.each([
  ['the usual cover', COVER_HEIGHT, color.coverFade.locations[1]],
  ['the shorter Account cover', PROFILE_COVER_HEIGHT, color.coverFadeLow.locations[1]],
])('%s keeps its tint behind the clock until the clock turns dark', (_name, height, held) => {
  for (const top of [20, 47, 59, 62])
    expect((COVER_CLOCK + top) / (top + height)).toBeLessThanOrEqual(held);
});
