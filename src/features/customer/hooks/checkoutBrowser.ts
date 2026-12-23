import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { PAYMENT_RETURN_URL } from '@/features/customer/domain/checkout/paymentReturn';

/**
 * Opens a provider's checkout. Web sends an app payment to `/payment/app-return`, which opens
 * `bookhushly://payment/return`.
 * iOS: the session closes itself on that link, and the promise resolves once it is closed. Private,
 * so iOS doesn't ask "wants to use paystack.com to sign in" before a payment.
 * Android: the promise resolves `opened` at once; the link brings the app forward over the Custom
 * Tab, and the caller sees AppState turn active.
 */
export function openCheckout(url: string): Promise<WebBrowser.WebBrowserAuthSessionResult> {
  if (Platform.OS === 'android')
    return WebBrowser.openBrowserAsync(url, { createTask: false, showInRecents: false });
  return WebBrowser.openAuthSessionAsync(url, PAYMENT_RETURN_URL, {
    preferEphemeralSession: true,
  });
}
