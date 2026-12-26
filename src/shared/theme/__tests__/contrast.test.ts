import { contrastRatio } from '@/shared/theme/contrast';
import { color } from '@/shared/theme/theme';

const AA_TEXT = 4.5;
const AA_UI = 3;

/** A see-through token as it looks over a pure white photo. */
function overWhite(rgba: string): string {
  const [r = 0, g = 0, b = 0, a = 1] = (rgba.match(/[\d.]+/g) ?? []).map(Number);
  const mix = (c: number) => Math.round(c * a + 255 * (1 - a));
  return `#${[r, g, b].map((c) => mix(c).toString(16).padStart(2, '0')).join('')}`;
}

describe('contrast', () => {
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#7C3AED', '#FFFFFF')).toBeCloseTo(5.7, 1);
  });

  const textPairs: [string, string][] = [
    [color.textPrimary, color.surface],
    [color.textPrimary, color.canvas],
    [color.textSecondary, color.surface],
    [color.textMuted, color.surface],
    [color.textMuted, color.canvas],
    [color.textMuted, color.wash],
    [color.onAction, color.actionFill],
    [color.linkText, color.surface],
    [color.outcome.admitted.fg, color.outcome.admitted.bg],
    [color.outcome.used.fg, color.outcome.used.bg],
    [color.outcome.refused.fg, color.outcome.refused.bg],
    [color.outcome.retry.fg, color.outcome.retry.bg],
    [color.status.success.fg, color.status.success.bg],
    [color.status.danger.fg, color.status.danger.bg],
    [color.status.warning.fg, color.status.warning.bg],
    [color.status.info.fg, color.status.info.bg],
    [color.status.success.fg, color.surface],
    [color.status.warning.fg, color.surface],
    [color.status.danger.fg, color.surface],
    [color.status.info.fg, color.surface],
    [color.status.neutral.fg, color.status.neutral.bg],
    [color.status.danger.solid, color.surface],
    [color.linkText, color.selectedWash],
    [color.linkText, color.canvas],
    [color.onInverse, color.inverse],
    // The event pages: the tint over a pure white photo, the worst case.
    [color.onInverse, overWhite(color.event.tint)],
    [color.event.accent, overWhite(color.event.tint)],
  ];
  it.each(textPairs)('text %s on %s meets AA', (fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('input borders meet 3:1 on surface', () => {
    expect(contrastRatio(color.borderStrong, color.surface)).toBeGreaterThanOrEqual(AA_UI);
  });

  it('white button text on ink fill (dark outcome action on amber) reaches 7:1', () => {
    expect(contrastRatio(color.onInverse, color.textPrimary)).toBeGreaterThanOrEqual(7);
  });

  it('white text clears AA over the fade stop behind text, on a pure white photo', () => {
    // scrimMid (60% of 10,6,30) composited over white.
    expect(contrastRatio('#FFFFFF', '#6C6A78')).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('gate outcome fills reach 7:1 for sunlight legibility', () => {
    for (const o of [
      color.outcome.admitted,
      color.outcome.used,
      color.outcome.refused,
      color.outcome.retry,
    ]) {
      expect(contrastRatio(o.fg, o.bg)).toBeGreaterThanOrEqual(7);
    }
  });
});

it('the phone’s clock reads on a black photo behind the booking page’s fade', () => {
  // The clock ends by the second stop: that white over black is the faintest ground it gets.
  const alpha = Number(/,([\d.]+)\)$/.exec(color.photoClock.colors[1])?.[1]);
  const grey = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  expect(contrastRatio('#000000', `#${grey.repeat(3)}`)).toBeGreaterThanOrEqual(AA_TEXT);
});
