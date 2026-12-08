import {
  addressLongEnough,
  addressShortBy,
  MIN_ADDRESS,
} from '@/features/customer/domain/addressLength';

describe('address length (the request forms’ only typed minimum)', () => {
  it('needs at least MIN_ADDRESS characters, spaces at the ends not counted', () => {
    expect(MIN_ADDRESS).toBe(3);
    expect(addressLongEnough('12')).toBe(false);
    expect(addressLongEnough('  12  ')).toBe(false);
    expect(addressLongEnough('12A')).toBe(true);
  });

  it('counts what is still needed, and nothing for an empty field', () => {
    expect(addressShortBy('')).toBe(0);
    expect(addressShortBy('   ')).toBe(0);
    expect(addressShortBy('1')).toBe(2);
    expect(addressShortBy(' 12 ')).toBe(1);
    expect(addressShortBy('12A')).toBe(0);
    expect(addressShortBy('12 Allen Avenue')).toBe(0);
  });
});
