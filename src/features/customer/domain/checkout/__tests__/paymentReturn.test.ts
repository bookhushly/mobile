import { isPaymentReturn } from '@/features/customer/domain/checkout/paymentReturn';

it.each([
  'bookhushly://payment/return?reference=HTL_1&provider=paystack',
  'https://bookhushly.com/payment/app-return?reference=HTL_1&provider=paystack&trxref=HTL_1',
  '/payment/return',
  '/payment/app-return?status=cancelled',
])('%s only brings the app forward', (link) => {
  expect(isPaymentReturn(link)).toBe(true);
});

it.each([
  'bookhushly://my-booking/hotel/1',
  'https://bookhushly.com/payment/callback?reference=HTL_1',
  'https://evil.example/payment/app-return',
  'bookhushly://payment/returned',
  '/',
])('%s is left to the router', (link) => {
  expect(isPaymentReturn(link)).toBe(false);
});
