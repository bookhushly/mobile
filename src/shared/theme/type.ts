// `sans` is Hanken Grotesk, for everything. `warm` is Nunito 700, for the `warm…` headings only.
export type FontKind = 'sans' | 'warm';

export type VariantSpec = {
  font: FontKind;
  weight: 400 | 500 | 600 | 700;
  size: number;
  lineHeight: number;
  letterSpacing: number;
  maxScale: number;
};

// Major-second scale (2026-12-22, owner): body is 18 and every size is 18 times a power of 1.125,
// rounded to whole points (14 · 16 · 18 · 20 · 23 · 26 · 29 · 32 · 36 · 41 · 46 · 52 · 58 · 66). Started
// at 16 the same day; the owner found it tiny (Hanken's x-height is small, so 18 reads like ~17 in
// SF). Every line height is a multiple of 4, so text sits on the 8 pt grid's half-step: about
// 1.33–1.5× for reading text, about 1.25× for headings, tighter for display sizes. Display tracking
// is −2 %. Gate result and counter sizes are fixed and sit outside the reading scale.
export const typeVariants = {
  caption: {
    font: 'sans',
    weight: 400,
    size: 14,
    lineHeight: 20,
    letterSpacing: 0.2,
    maxScale: 1.6,
  },
  labelSm: {
    font: 'sans',
    weight: 600,
    size: 14,
    lineHeight: 20,
    letterSpacing: 0.2,
    maxScale: 1.6,
  },
  label: { font: 'sans', weight: 600, size: 16, lineHeight: 20, letterSpacing: 0, maxScale: 1.6 },
  // Form field labels only; controls and links keep `label`.
  fieldLabel: {
    font: 'sans',
    weight: 500,
    size: 16,
    lineHeight: 20,
    letterSpacing: 0,
    maxScale: 1.6,
  },
  bodySm: { font: 'sans', weight: 400, size: 16, lineHeight: 24, letterSpacing: 0, maxScale: 1.6 },
  body: { font: 'sans', weight: 400, size: 18, lineHeight: 24, letterSpacing: 0, maxScale: 1.6 },
  // Button labels, sized to the button and not to body text (2026-12-24, owner: 18 read too small):
  // 20 on the 56 and 64 tall buttons, `buttonSm` 18 on the desk's 48. Hanken's
  // 600 matches the stroke of Nike's medium (Helvetica Neue Medium): measured stem/cap 0.166 vs
  // 0.175; Hanken 500 is 0.146, close to Helvetica's regular.
  button: { font: 'sans', weight: 600, size: 20, lineHeight: 28, letterSpacing: 0, maxScale: 1.6 },
  buttonSm: {
    font: 'sans',
    weight: 600,
    size: 18,
    lineHeight: 24,
    letterSpacing: 0,
    maxScale: 1.6,
  },
  // Standalone links (under a form, beside buttons): one step quieter than a button.
  linkLg: { font: 'sans', weight: 500, size: 18, lineHeight: 24, letterSpacing: 0, maxScale: 1.6 },
  bodyStrong: {
    font: 'sans',
    weight: 600,
    size: 18,
    lineHeight: 24,
    letterSpacing: 0,
    maxScale: 1.6,
  },
  // The line under a form headline (Airbnb, Nike): a step above body so it doesn't read as fine print.
  subtitle: {
    font: 'sans',
    weight: 400,
    size: 20,
    lineHeight: 28,
    letterSpacing: 0,
    maxScale: 1.6,
  },
  // Subline under a display headline.
  lead: { font: 'sans', weight: 400, size: 20, lineHeight: 28, letterSpacing: 0, maxScale: 1.3 },
  headline: {
    font: 'sans',
    weight: 600,
    size: 20,
    lineHeight: 28,
    letterSpacing: 0,
    maxScale: 1.3,
  },
  title: {
    font: 'sans',
    weight: 600,
    size: 23,
    lineHeight: 28,
    letterSpacing: -0.23,
    maxScale: 1.3,
  },
  titleLg: {
    font: 'sans',
    weight: 600,
    size: 26,
    lineHeight: 32,
    letterSpacing: -0.26,
    maxScale: 1.3,
  },
  // Avatar initials: 29 at 500. Not a heading; page titles are `display`.
  displaySm: {
    font: 'sans',
    weight: 500,
    size: 29,
    lineHeight: 36,
    letterSpacing: -0.58,
    maxScale: 1.15,
  },
  // Page titles (owner, 2026-12-26: 36 read too large on a phone). Scales to 1.3 like the titles
  // below it, so it stays the largest heading at large text.
  display: {
    font: 'sans',
    weight: 600,
    size: 29,
    lineHeight: 36,
    letterSpacing: -0.58,
    maxScale: 1.3,
  },
  displayLg: {
    font: 'sans',
    weight: 600,
    size: 41,
    lineHeight: 48,
    letterSpacing: -0.82,
    maxScale: 1.15,
  },
  // Onboarding only.
  hero: { font: 'sans', weight: 600, size: 66, lineHeight: 72, letterSpacing: -1.32, maxScale: 1 },
  // Warm headings (owner's typography rule, 2026-12-23): Nunito on the welcome, home, explore and
  // marketing screens for stays and events. Never on prices, payment, forms, account, security,
  // logistics or car rental; `warmType.test.ts` holds the list of files that may use them.
  warmTitle: {
    font: 'warm',
    weight: 700,
    size: 23,
    lineHeight: 28,
    letterSpacing: -0.23,
    maxScale: 1.3,
  },
  warmTitleLg: {
    font: 'warm',
    weight: 700,
    size: 26,
    lineHeight: 32,
    letterSpacing: -0.26,
    maxScale: 1.3,
  },
  warmDisplay: {
    font: 'warm',
    weight: 700,
    size: 29,
    lineHeight: 36,
    letterSpacing: -0.58,
    maxScale: 1.15,
  },
  // An event's name over its own photo (owner, 2026-12-26). Long names use `warmDisplay`.
  warmHero: {
    font: 'warm',
    weight: 700,
    size: 36,
    lineHeight: 44,
    letterSpacing: -0.72,
    maxScale: 1.15,
  },
  // Gate result titles: fixed size.
  outcome: {
    font: 'sans',
    weight: 600,
    size: 36,
    lineHeight: 44,
    letterSpacing: -0.72,
    maxScale: 1,
  },
  // Door counter.
  numLg: { font: 'sans', weight: 600, size: 46, lineHeight: 52, letterSpacing: -0.92, maxScale: 1 },
  num: { font: 'sans', weight: 600, size: 20, lineHeight: 28, letterSpacing: 0, maxScale: 1.3 },
  numXl: { font: 'sans', weight: 600, size: 66, lineHeight: 72, letterSpacing: -1.32, maxScale: 1 },
} as const satisfies Record<string, VariantSpec>;

export type Variant = keyof typeof typeVariants;
