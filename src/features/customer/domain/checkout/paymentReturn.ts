/** Where web's `/payment/app-return` page hands the payer back (web APP_PLATFORM_API §4). */
export const PAYMENT_RETURN_URL = 'bookhushly://payment/return';

const RETURN_LINK =
  /^(?:bookhushly:\/\/|https:\/\/bookhushly\.com\/|\/)payment\/(?:app-)?return\/?(?:[?#]|$)/;

/**
 * The link that ends a checkout. It is only a signal that the payer is back: the pay screen
 * underneath confirms the payment itself, so the link has no screen and proves nothing.
 */
export function isPaymentReturn(link: string): boolean {
  return RETURN_LINK.test(link);
}
