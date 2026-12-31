import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform } from 'react-native';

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

/** Opens it and waits until they are back. That says nothing about whether they paid. */
export function checkoutAndBack(url: string): Promise<'back' | 'failed'> {
  if (Platform.OS !== 'android')
    return openCheckout(url).then(
      () => 'back' as const,
      () => 'failed' as const,
    );
  return new Promise((resolve) => {
    // The Custom Tab resolves at once; coming back is the app turning active.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') end('back');
    });
    const end = (how: 'back' | 'failed') => {
      sub.remove();
      resolve(how);
    };
    openCheckout(url).catch(() => {
      end('failed');
    });
  });
}
