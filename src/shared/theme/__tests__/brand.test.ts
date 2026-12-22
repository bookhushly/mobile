import { color } from '@/shared/theme/theme';

// Must equal the web (../web/tailwind.config.js brand-*, app/globals.css --primary/--foreground).
describe('brand parity with the web', () => {
  it('violet, pressed violet and the selected wash match the web values', () => {
    expect(color.actionFill).toBe('#7C3AED');
    expect(color.actionPressed).toBe('#6D28D9');
    expect(color.selectedWash).toBe('#EBE5FF');
  });
});

// Owner decisions: neutral text (2026-11-13); violet back as the brand's 10 % (2026-12-22): links
// in violet 700, selected states in violet 600, the focus ring.
describe('60/30/10', () => {
  it('text is neutral ink; links, selection and focus carry the brand violet', () => {
    expect(color.textPrimary).toBe('#141414');
    expect(color.linkText).toBe(color.actionPressed);
    expect(color.selectedFill).toBe(color.actionFill);
    expect(color.focus).toBe(color.actionFill);
  });
});
