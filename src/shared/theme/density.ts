export type DensityName = 'customer' | 'work' | 'gate';

export const density = {
  // Every size is on the 8 pt grid (2026-12-22): 48 is both Android's 48 dp and above iOS's 44 pt.
  // minTarget: smallest touch target for secondary controls (links, icon buttons).
  // fieldHeight: text fields, tall enough for the title inside the box above the value (64 since
  // the 2026-11-15 type sizes: a 15/22 title over a 19/28 value; 58 squeezed the value).
  // buttonText: the button label's type variant, chosen for controlHeight.
  customer: {
    controlHeight: 56,
    buttonText: 'button',
    fieldHeight: 64,
    rowMin: 56,
    targetGap: 16,
    minTarget: 48,
  },
  work: {
    controlHeight: 48,
    buttonText: 'buttonSm',
    fieldHeight: 64,
    rowMin: 64,
    targetGap: 16,
    minTarget: 48,
  },
  gate: {
    controlHeight: 64,
    buttonText: 'button',
    fieldHeight: 72,
    rowMin: 72,
    targetGap: 16,
    minTarget: 48,
  },
} as const satisfies Record<
  DensityName,
  {
    controlHeight: number;
    buttonText: 'button' | 'buttonSm';
    fieldHeight: number;
    rowMin: number;
    targetGap: number;
    minTarget: number;
  }
>;
