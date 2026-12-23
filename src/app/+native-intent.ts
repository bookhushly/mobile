import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { isPaymentReturn } from '@/features/customer/domain/checkout/paymentReturn';

// Every link the OS hands the app passes here first (Expo Router's native intent). A checkout's
// return link has no screen: warm, the pay screen is already open underneath and checks the payment
// itself, so nothing navigates. Cold (the app was killed), it starts at home: a booking's stored
// reference is resumed there, a car, logistics or security one when its request is opened.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!isPaymentReturn(path)) return path;
  if (initial) return '/';
  // Opened as a universal link instead of inside the session: close the session it left behind.
  if (Platform.OS === 'ios') WebBrowser.dismissAuthSession();
  return null;
}
