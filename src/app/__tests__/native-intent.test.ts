import { dismissAuthSession } from 'expo-web-browser';
import { Platform } from 'react-native';

import { redirectSystemPath } from '@/app/+native-intent';

jest.mock('expo-web-browser', () => ({ dismissAuthSession: jest.fn() }));

const RETURN = 'bookhushly://payment/return?reference=HOT_1&provider=paystack';

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it('leaves every other link to the router', () => {
  const path = 'bookhushly://my-booking/hotel/1';
  expect(redirectSystemPath({ path, initial: false })).toBe(path);
  expect(redirectSystemPath({ path, initial: true })).toBe(path);
  expect(dismissAuthSession).not.toHaveBeenCalled();
});

it('a return link that starts the app opens home', () => {
  expect(redirectSystemPath({ path: RETURN, initial: true })).toBe('/');
});

it('ios, app open: goes nowhere and closes the checkout left behind', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect(redirectSystemPath({ path: RETURN, initial: false })).toBeNull();
  expect(dismissAuthSession).toHaveBeenCalledTimes(1);
});

it('android, app open: goes nowhere and dismisses nothing', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  expect(redirectSystemPath({ path: RETURN, initial: false })).toBeNull();
  expect(dismissAuthSession).not.toHaveBeenCalled();
});
