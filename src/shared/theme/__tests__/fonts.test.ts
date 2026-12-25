import { fontFamily } from '@/shared/theme/fonts';
import { typeVariants } from '@/shared/theme/type';

describe('fontFamily', () => {
  it('returns a distinct family per weight for sans', () => {
    const set = new Set([400, 500, 600].map((w) => fontFamily('sans', w as 400 | 500 | 600)));
    expect(set.size).toBe(3);
  });
  it('uses Hanken Grotesk (iOS PostScript names in the jest default platform)', () => {
    expect(fontFamily('sans', 400)).toBe('HankenGrotesk-Regular');
    expect(fontFamily('sans', 500)).toBe('HankenGrotesk-Medium');
    expect(fontFamily('sans', 600)).toBe('HankenGrotesk-SemiBold');
  });
  it('warm headings are Nunito 700, the only Nunito file bundled', () => {
    expect(fontFamily('warm', 700)).toBe('Nunito-Bold');
    for (const name of ['warmTitle', 'warmTitleLg', 'warmDisplay'] as const) {
      expect(typeVariants[name].font).toBe('warm');
      expect(typeVariants[name].weight).toBe(700);
    }
  });
  it('onboarding headlines are 500 at -2%; size carries the hierarchy (major second, 2026-12-22)', () => {
    const v = typeVariants.displaySm;
    expect(v.weight).toBe(500);
    expect(v.letterSpacing).toBeCloseTo(v.size * -0.02);
    expect(typeVariants.displaySm.size).toBe(29);
    // Hanken 600 is the stroke weight of Nike's medium; 500 reads thin (measured 2026-11-14).
    expect(typeVariants.button.weight).toBe(600);
    expect(typeVariants.linkLg.weight).toBe(500);
  });
  it('page titles are 29 on 36 (owner, 2026-12-26: 36 read too large on a phone)', () => {
    const v = typeVariants.display;
    expect([v.size, v.lineHeight]).toEqual([29, 36]);
    // Still the largest heading at the largest text size.
    expect(v.size * v.maxScale).toBeGreaterThan(
      typeVariants.titleLg.size * typeVariants.titleLg.maxScale,
    );
  });
  it('recipe B: the larger display variants stay sans 600 at -2%', () => {
    for (const name of ['display', 'displayLg', 'hero'] as const) {
      const v = typeVariants[name];
      expect(v.font).toBe('sans');
      expect(v.weight).toBe(600);
      expect(v.letterSpacing).toBeCloseTo(v.size * -0.02);
    }
    expect(typeVariants.fieldLabel.weight).toBe(500);
    expect(typeVariants.label.weight).toBe(600);
  });
});
