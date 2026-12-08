// Avatar artwork colours (owner decision 2026-12-08, recorded in DESIGN_SYSTEM §avatars): the one
// place outside photos where skin, hair and clothing colours appear. Used only by CustomerAvatar.

export const AVATAR_TONES = {
  deep: { skin: '#5A3825', shade: '#43291A', lip: '#4A2419' },
  brown: { skin: '#8A5A3C', shade: '#6E452C', lip: '#5E2E22' },
  medium: { skin: '#B57D54', shade: '#95633F', lip: '#8A4436' },
  light: { skin: '#E2B48E', shade: '#C89672', lip: '#B8665A' },
} as const;

export type AvatarToneId = keyof typeof AVATAR_TONES;

export const AVATAR_COLORS = {
  hair: '#1B1411',
  hairHi: '#3B2A21',
  grey: '#BDB8B2',
  greyDark: '#8F8984',
  eyeWhite: '#FFFFFF',
  iris: '#2A1A12',
  ink: '#141414',
  gold: '#C9A227',
  blush: '#E07A5F',
  bgSky: '#E6EEF3',
  bgSand: '#F3ECE3',
  bgSage: '#E6EFE9',
  bgStone: '#EEEBE7',
  bgLilac: '#EEEAF4',
  bgMint: '#E3F0EC',
  bgRose: '#F5E9E8',
  bgButter: '#F6F0DD',
  navy: '#2B3A55',
  navyDark: '#1E2A40',
  rust: '#B85C34',
  rustDark: '#93462A',
  olive: '#5E6B3A',
  oliveDark: '#47512B',
  wine: '#6E2639',
  wineDark: '#531B2A',
  blue: '#3D5A80',
  blueDark: '#2D4462',
  gele: '#1F6F5C',
  geleDark: '#155244',
  geleLight: '#3A9179',
  plum: '#5B3B63',
  plumDark: '#432B49',
  mustard: '#C99A2E',
  mustardDark: '#A27A1F',
} as const;

export type AvatarColorKey = keyof typeof AVATAR_COLORS | keyof (typeof AVATAR_TONES)[AvatarToneId];
