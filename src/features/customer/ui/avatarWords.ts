import type { AvatarPerson, AvatarTone } from '@/features/customer/domain/avatars';

/** What each person is called aloud (the picker reads "Woman with braids, selected"). */
export const AVATAR_NAMES: Record<AvatarPerson, string> = {
  beard: 'Man with a beard',
  glasses: 'Man with glasses',
  locs: 'Man with locs',
  elder: 'Older man',
  braids: 'Woman with braids',
  gele: 'Woman in a gele',
  hijab: 'Woman in a hijab',
  puff: 'Woman with an afro puff',
};

export const AVATAR_TONE_NAMES: Record<AvatarTone, string> = {
  deep: 'Deep skin tone',
  brown: 'Brown skin tone',
  medium: 'Medium skin tone',
  light: 'Light skin tone',
};
