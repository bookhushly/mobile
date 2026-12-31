import * as WebBrowser from 'expo-web-browser';
import { Linking, Platform } from 'react-native';

import { mapsUrl } from '@/features/customer/domain/detailText';
import { SUPPORT_PHONE } from '@/features/customer/ui/noraWords';

// C5: pending bookings are paid for on the web (payment in the app is 4c).
export const WEB_DASHBOARD = 'https://bookhushly.com/dashboard/customer';

/** In-app browser; a failure to open leaves the user where they are. */
export function openWeb(url: string): void {
  void WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

/**
 * Handed to the OS (not the in-app browser), so a universal link opens its own app: Zoom, Meet or
 * Teams for an online event's join link. A failure to open leaves the user where they are.
 */
export function openExternal(url: string): void {
  void Linking.openURL(url).catch(() => undefined);
}

export function callSupport(): void {
  openExternal(`tel:${SUPPORT_PHONE}`);
}

export function openMaps(query: string): void {
  void Linking.openURL(mapsUrl(query, Platform.OS)).catch(() => undefined);
}
