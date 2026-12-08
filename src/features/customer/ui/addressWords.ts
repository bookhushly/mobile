import { addressShortBy } from '@/features/customer/domain/addressLength';

// The line under an address field in the request forms while it is too short to continue
// (MIN_ADDRESS is 3: one line per count still needed, whole sentences for translation).
const SHORT: Record<number, string> = {
  1: 'Type at least 3 characters to continue (1 more).',
  2: 'Type at least 3 characters to continue (2 more).',
};

/** The countdown hint, or `fallback` (the field's usual hint, if any) once it's long enough. */
export function addressHint(address: string, fallback?: string): string | undefined {
  const short = addressShortBy(address);
  return short > 0 ? (SHORT[short] ?? SHORT[1]) : fallback;
}
