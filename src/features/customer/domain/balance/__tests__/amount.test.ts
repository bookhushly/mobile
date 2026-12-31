import {
  amountText,
  readAmount,
  tidyAmount,
  coverAmounts,
} from '@/features/customer/domain/balance/amount';

it.each([
  ['1234567', '1,234,567'],
  ['₦5,00', '500'],
  ['12.345', '12.34'],
  ['.5', '0.5'],
  ['007', '7'],
  ['1.2.3', '1.23'],
  ['', ''],
  ['abc', ''],
])('tidies %s as %s', (typed, shown) => {
  expect(tidyAmount(typed)).toBe(shown);
});

it('reads it back, and writes a server amount as it would be typed', () => {
  expect(readAmount('52,500.50')).toBe(52500.5);
  expect(readAmount('')).toBeNull();
  expect(amountText(52500)).toBe('52,500');
  expect(amountText(52500.5)).toBe('52,500.50');
});

it('covers every amount in a sentence, for a hidden balance', () => {
  expect(coverAmounts('Your ₦52,500 is safe here. ₦1,000.50 is on hold')).toBe(
    'Your ₦•••••• is safe here. ₦•••••• is on hold',
  );
});
