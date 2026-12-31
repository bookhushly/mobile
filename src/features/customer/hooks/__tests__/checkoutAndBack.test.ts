import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { checkoutAndBack } from '@/features/customer/hooks/checkoutBrowser';

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(),
  openBrowserAsync: jest.fn(),
  WebBrowserResultType: { CANCEL: 'cancel', OPENED: 'opened' },
}));
const URL = 'https://checkout.paystack.com/abc';
const real = Platform.OS;
afterEach(() => {
  Platform.OS = real;
  jest.restoreAllMocks();
});

it('iOS: back once the page has closed', async () => {
  Platform.OS = 'ios';
  jest
    .mocked(WebBrowser.openAuthSessionAsync)
    .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.CANCEL });
  await expect(checkoutAndBack(URL)).resolves.toBe('back');
});

it('Android: opening isn’t coming back; the app turning active is', async () => {
  Platform.OS = 'android';
  let change: (s: AppStateStatus) => void = () => undefined;
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, on) => {
    change = on;
    return { remove };
  });
  jest
    .mocked(WebBrowser.openBrowserAsync)
    .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
  const back = jest.fn();
  void checkoutAndBack(URL).then(back);
  await Promise.resolve();
  change('background');
  await new Promise(setImmediate);
  expect(back).not.toHaveBeenCalled();
  change('active');
  await new Promise(setImmediate);
  expect(back).toHaveBeenCalledWith('back');
  expect(remove).toHaveBeenCalled();
});

it('knows when the page never opened', async () => {
  Platform.OS = 'android';
  jest.mocked(WebBrowser.openBrowserAsync).mockRejectedValue(new Error('no browser'));
  await expect(checkoutAndBack(URL)).resolves.toBe('failed');
});
