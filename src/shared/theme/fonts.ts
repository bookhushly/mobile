import { Platform } from 'react-native';
import type { FontKind } from './type';

type Weight = 400 | 500 | 600 | 700;

// Android: family name = file name without .ttf. iOS: PostScript name read from the file.
// Only these files are bundled: Hanken Grotesk 400/500/600 and Nunito 700.
const android = {
  sans: {
    400: 'HankenGrotesk_400Regular',
    500: 'HankenGrotesk_500Medium',
    600: 'HankenGrotesk_600SemiBold',
  },
  warm: 'Nunito_700Bold',
} as const;

const ios = {
  sans: {
    400: 'HankenGrotesk-Regular',
    500: 'HankenGrotesk-Medium',
    600: 'HankenGrotesk-SemiBold',
  },
  warm: 'Nunito-Bold',
} as const;

export function fontFamily(kind: FontKind, weight: Weight): string {
  const table = Platform.OS === 'ios' ? ios : android;
  if (kind === 'warm') return table.warm;
  // Hanken's heaviest bundled weight is 600.
  return table.sans[weight === 700 ? 600 : weight];
}
