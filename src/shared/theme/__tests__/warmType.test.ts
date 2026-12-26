const fs = jest.requireActual<{
  readFileSync(path: string, enc: 'utf8'): string;
  readdirSync(path: string, opts: { recursive: true; encoding: 'utf8' }): string[];
}>('fs');
const cwd = jest.requireActual<{ cwd(): string }>('process').cwd();

// The owner's typography rule (2026-12-23): Nunito only on welcome, home, explore and marketing
// screens for stays and events. Prices, payment, forms, account, security, logistics and car rental
// stay Hanken Grotesk. Add a file here only when its screen is one of the warm ones.
const WARM_FILES = [
  'features/auth/components/WelcomeSlides.tsx',
  'features/customer/ui/CategoryTiles.tsx',
  'features/customer/ui/EventHero.tsx',
  'features/customer/ui/PromoCard.tsx',
  'features/customer/ui/Rail.tsx',
  'features/customer/ui/StayOverview.tsx',
];

const SRC = `${cwd}/src`;

it('warm headings are used only on the welcoming screens', () => {
  const found = fs
    .readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((p) => p.endsWith('.tsx') && !p.includes('__tests__'))
    .filter((p) =>
      /['"]warm(Title|TitleLg|Display|Hero)['"]/.test(fs.readFileSync(`${SRC}/${p}`, 'utf8')),
    )
    .sort();
  expect(found).toEqual(WARM_FILES);
});
