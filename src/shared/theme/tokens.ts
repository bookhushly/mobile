export const palette = {
  white: '#FFFFFF',
  // Neutral foundation (2026-11-13): black, white and plain greys carry the UI; violet is kept
  // for the primary action and selected state only (the Booking.com balance).
  canvas: '#F7F7F7',
  wash: '#F2F2F2',
  line: '#E5E5E5',
  lineStrong: '#8C8C8C',
  inkMuted: '#6B6B6B',
  inkSoft: '#474747',
  ink: '#141414',
  // Secondary text on ink (9.8:1).
  onInkMuted: '#BDBDBD',
  violet50: '#F4F1FF',
  violet100: '#EBE5FF',
  violet600: '#7C3AED',
  violet700: '#6D28D9',
  // Customer accents (2026-11-14, Expedia/Booking reference): a rating badge, a deal tag, and the
  // tinted disc behind highlight icons. Small areas only; the page stays neutral.
  ratingGreen: '#1E7A46',
  dealYellow: '#FFD84D',
  success: '#15803D',
  successWash: '#DCFCE7',
  successInk: '#14532D',
  warning: '#B45309',
  warningWash: '#FEF3C7',
  warningInk: '#78350F',
  danger: '#B91C1C',
  dangerWash: '#FEE2E2',
  dangerInk: '#7F1D1D',
  info: '#1D4ED8',
  infoWash: '#DBEAFE',
  infoInk: '#1E3A8A',
  gateAdmitted: '#166534',
  gateRefused: '#991B1B',
  gateUsedBg: '#FBBF24',
  gateRetry: '#474747',
  // Neutral status ("couldn't reach", lookup/override markers): ink-soft text on wash.
  neutral: '#474747',
  // Legibility fade over auth photos (neutral black); the middle stop sits behind text.
  scrimClear: 'rgba(0,0,0,0)',
  scrimMid: 'rgba(0,0,0,0.55)',
  scrimEnd: 'rgba(0,0,0,0.8)',
  // Photo covers (owner, 2026-12-25): an ink tint behind the white title at the top, then a slow
  // white fade at the foot. 24 % was tried first; on a bright photo the title fell under 2:1.
  coverTint: 'rgba(20,20,20,0.52)',
  coverTintMid: 'rgba(20,20,20,0.40)',
  coverTintEnd: 'rgba(20,20,20,0.08)',
  coverClear: 'rgba(255,255,255,0)',
  coverWhite06: 'rgba(255,255,255,0.06)',
  coverWhite18: 'rgba(255,255,255,0.18)',
  coverWhite38: 'rgba(255,255,255,0.38)',
  coverWhite62: 'rgba(255,255,255,0.62)',
  coverWhite84: 'rgba(255,255,255,0.84)',
  coverWhite96: 'rgba(255,255,255,0.96)',
  // The event pages (owner, 2026-12-26): the event's own photo, blurred, under a deep violet tint,
  // with one gold line. At 66 % the tint keeps gold text at 4.5:1 or more on any photo.
  eventNight: '#1F1147',
  eventTint: 'rgba(20,10,48,0.66)',
  eventGold: '#FDE68A',
  // The wallet's header (owner, 2026-12-31): the last place they booked under an ink tint, which
  // keeps white text at 4.5:1 or more on any photo; its loading bars, and the chip on a card.
  walletTint: 'rgba(20,20,20,0.66)',
  walletBar: '#2B2B2B',
  cardChip: '#D9C08A',
  // Confetti once a booking is paid, with gold and white. Never text, never a state.
  confettiPink: '#F472B6',
  confettiViolet: '#A78BFA',
  confettiGreen: '#34D399',
  // The "Next stay" pill over the cover: white text at 12:1 or more on any photo.
  coverPill: 'rgba(20,20,20,0.72)',
} as const;

// 8 pt grid (2026-12-22, owner): every step is a multiple of 8, with 4 as the one half-step for
// tight inline pairs (icon beside label, title over its subline). The off-grid steps s1 (2), s4 (12)
// and s6 (20) were removed and their uses rounded up to s2, s5 and s7. Keys keep their names so the
// remaining steps read the same everywhere.
export const space = {
  s2: 4,
  s3: 8,
  s5: 16,
  s7: 24,
  s8: 32,
  s9: 40,
  s10: 48,
  s11: 64,
} as const;
export type SpaceKey = keyof typeof space;

export const radius = { r1: 4, r2: 8, r3: 12, r4: 16, rFull: 999 } as const;
export type RadiusKey = keyof typeof radius;
