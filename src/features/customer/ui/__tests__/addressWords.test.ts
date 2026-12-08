import { MIN_ADDRESS } from '@/features/customer/domain/addressLength';
import { addressHint } from '@/features/customer/ui/addressWords';

describe('addressHint', () => {
  it('counts down while the address is too short to continue', () => {
    expect(addressHint('1')).toBe('Type at least 3 characters to continue (2 more).');
    expect(addressHint('12')).toBe('Type at least 3 characters to continue (1 more).');
  });

  it('has a line for every count below the minimum', () => {
    for (let typed = 1; typed < MIN_ADDRESS; typed += 1) {
      expect(addressHint('x'.repeat(typed))).toContain(`(${String(MIN_ADDRESS - typed)} more)`);
    }
  });

  it('shows the usual hint when empty or long enough', () => {
    expect(addressHint('')).toBeUndefined();
    expect(addressHint('12A')).toBeUndefined();
    expect(addressHint('', 'A street the driver can find')).toBe('A street the driver can find');
    expect(addressHint('12A', 'A street the driver can find')).toBe('A street the driver can find');
  });
});
