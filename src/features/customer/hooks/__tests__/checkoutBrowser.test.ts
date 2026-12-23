import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { openCheckout } from '@/features/customer/hooks/checkoutBrowser';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
  openAuthSessionAsync: jest.fn(() => Promise.resolve({ type: 'success', url: 'x' })),
}));

const URL1 = 'https://checkout.paystack.com/abc';

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it('ios: a session that closes itself on the return link, private so iOS shows no sign-in prompt', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect((await openCheckout(URL1)).type).toBe('success');
  expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
    URL1,
    'bookhushly://payment/return',
    { preferEphemeralSession: true },
  );
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});

it('android: a Custom Tab in the app’s own task, which the return link closes', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  expect((await openCheckout(URL1)).type).toBe('opened');
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(URL1, {
    createTask: false,
    showInRecents: false,
  });
  expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
});
