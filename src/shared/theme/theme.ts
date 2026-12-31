import { palette } from './tokens';

const COVER_FADE = [
  palette.coverTint,
  palette.coverTintMid,
  palette.coverTintEnd,
  palette.coverClear,
  palette.coverWhite06,
  palette.coverWhite18,
  palette.coverWhite38,
  palette.coverWhite62,
  palette.coverWhite84,
  palette.coverWhite96,
  palette.white,
] as const;

export const color = {
  surface: palette.white,
  canvas: palette.canvas,
  wash: palette.wash,
  border: palette.line,
  borderStrong: palette.lineStrong,
  textPrimary: palette.ink,
  textSecondary: palette.inkSoft,
  textMuted: palette.inkMuted,
  actionFill: palette.violet600,
  actionPressed: palette.violet700,
  onAction: palette.white,
  // Brand violet carries the 10 % (2026-12-22, owner: "we pushed the brand colour away"): the
  // primary action, links (violet 700, 7.1:1, still underlined), selected states and focus. Pages,
  // text and structure stay white, grey and ink (the 60 and the 30).
  linkText: palette.violet700,
  selectedWash: palette.violet100,
  // A selected chip, toggle or tab: violet fill, white label (5.7:1); its text-only form is 700.
  selectedFill: palette.violet600,
  onSelected: palette.white,
  selectedText: palette.violet700,
  // The 2 px ring on a focused field.
  focus: palette.violet600,
  // The opening screen only: matches the native splash (app.json), so the hand-over is seamless.
  brand: palette.violet600,
  // The scanner's dark surface (camera letterbox, top/bottom bars over the camera).
  inverse: palette.ink,
  onInverse: palette.white,
  // Quieter text on ink.
  onInverseMuted: palette.onInkMuted,
  accent: {
    // Score badge: white on green (5.3:1), like Expedia's "9.0 Wonderful".
    rating: { bg: palette.ratingGreen, fg: palette.white },
    // A tag on promotions ("This weekend", "Free"): ink on yellow (12:1).
    deal: { bg: palette.dealYellow, fg: palette.ink },
    // The lead promo card: a flat ink block, white text, its art a softer grey (never yellow fills).
    dark: { bg: palette.ink, fg: palette.white, deep: palette.inkSoft },
    // The soft disc behind a highlight icon.
    tint: { bg: palette.violet50, fg: palette.violet700, deep: palette.violet100 },
  },
  scrim: [palette.scrimClear, palette.scrimMid, palette.scrimEnd] as const,
  /** The photo covers' fade (DESIGN_SYSTEM §6, the third gradient exception): colours and stops. */
  coverFade: {
    colors: COVER_FADE,
    // Held past the title: with a tall status bar it ends about a third of the way down.
    locations: [0, 0.34, 0.42, 0.46, 0.5, 0.6, 0.7, 0.79, 0.87, 0.93, 0.97] as const,
  },
  /** The same fade, its tint held lower: for a cover whose title sits under a Back button. */
  coverFadeLow: {
    colors: COVER_FADE,
    locations: [0, 0.52, 0.57, 0.6, 0.63, 0.69, 0.76, 0.83, 0.89, 0.94, 0.97] as const,
  },
  /** A booking's photo (2026-12-26): only the white foot (and `photoClock`), no tint. */
  photoFoot: {
    colors: COVER_FADE.slice(3) as unknown as readonly [string, string, ...string[]],
    locations: [0.5, 0.6, 0.7, 0.79, 0.87, 0.92, 0.96, 1] as const,
  },
  /** White behind the phone's clock and battery only (owner, 2026-12-26): they are dark, and so are some photos. */
  photoClock: {
    colors: [
      palette.coverWhite84,
      palette.coverWhite62,
      palette.coverWhite38,
      palette.coverWhite18,
      palette.coverClear,
    ] as const,
    // The clock ends about halfway down, where the white is still 62 %.
    locations: [0, 0.55, 0.72, 0.86, 1] as const,
  },
  coverPill: palette.coverPill,
  /** The blurred event photo behind an event's pages: its base, its tint and its accent text. */
  event: {
    base: palette.eventNight,
    tint: palette.eventTint,
    accent: palette.eventGold,
    confetti: [
      palette.eventGold,
      palette.confettiPink,
      palette.confettiViolet,
      palette.white,
      palette.confettiGreen,
    ],
  },
  /** The wallet's photo header, and the small bank card in its list. */
  wallet: {
    base: palette.ink,
    tint: palette.walletTint,
    bar: palette.walletBar,
    chip: palette.cardChip,
    amountIn: palette.success,
  },
  status: {
    neutral: { bg: palette.wash, fg: palette.neutral, solid: palette.neutral },
    success: { bg: palette.successWash, fg: palette.successInk, solid: palette.success },
    warning: { bg: palette.warningWash, fg: palette.warningInk, solid: palette.warning },
    danger: { bg: palette.dangerWash, fg: palette.dangerInk, solid: palette.danger },
    info: { bg: palette.infoWash, fg: palette.infoInk, solid: palette.info },
  },
  outcome: {
    admitted: { bg: palette.gateAdmitted, fg: palette.white },
    used: { bg: palette.gateUsedBg, fg: palette.ink },
    refused: { bg: palette.gateRefused, fg: palette.white },
    retry: { bg: palette.gateRetry, fg: palette.white },
  },
} as const;

export type StatusTone = keyof typeof color.status;

export const textTone = {
  textPrimary: color.textPrimary,
  textSecondary: color.textSecondary,
  textMuted: color.textMuted,
  onAction: color.onAction,
  linkText: color.linkText,
  selectedText: color.selectedText,
  onInverse: color.onInverse,
  onInverseMuted: color.onInverseMuted,
  onEvent: color.event.accent,
  successFg: color.status.success.fg,
  warningFg: color.status.warning.fg,
  dangerFg: color.status.danger.fg,
  infoFg: color.status.info.fg,
  neutralFg: color.status.neutral.fg,
  dangerSolid: color.status.danger.solid,
} as const;
export type ColorRole = keyof typeof textTone;

export const surfaceTone = {
  surface: color.surface,
  canvas: color.canvas,
  wash: color.wash,
  actionFill: color.actionFill,
  selectedWash: color.selectedWash,
  inverse: color.inverse,
  successBg: color.status.success.bg,
  warningBg: color.status.warning.bg,
  dangerBg: color.status.danger.bg,
  infoBg: color.status.info.bg,
  neutralBg: color.status.neutral.bg,
} as const;
export type SurfaceRole = keyof typeof surfaceTone;
