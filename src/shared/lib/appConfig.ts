import { z } from 'zod';

// `GET /api/app/config` (web #231, `lib/app-platform/config.js`): public and cached for a minute.
// Display-only fields are tolerant, so an odd value never blocks the app.

const per = z.object({
  ios: z.string().nullable().catch(null),
  android: z.string().nullable().catch(null),
});

export const appConfigBody = z.object({
  min_version: per.catch({ ios: null, android: null }),
  maintenance: z
    .object({ active: z.boolean().catch(false), message: z.string().nullable().catch(null) })
    .catch({ active: false, message: null }),
  store_url: per.catch({ ios: null, android: null }),
});
export type AppConfigBody = z.infer<typeof appConfigBody>;

export type AppGate = {
  /** The oldest version the server still serves on this platform; null when none is set. */
  minVersion: string | null;
  /** The store page to update from (https, Apple or Google stores only). */
  storeUrl: string | null;
  /** The words to show while maintenance is on; null otherwise. Advisory: nothing enforces it. */
  maintenance: string | null;
};

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
/** The update button opens a store page only: the config is public and cached, never trusted. */
const STORE_HOSTS = new Set(['apps.apple.com', 'itunes.apple.com', 'play.google.com']);

function storePage(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && STORE_HOSTS.has(u.hostname) ? url : null;
  } catch {
    return null;
  }
}
const MAINTENANCE_WORDS = 'Bookhushly is under maintenance. Some things may not work for a while.';

export function appGateFrom(c: AppConfigBody, platform: 'ios' | 'android'): AppGate {
  const min = c.min_version[platform]?.trim() ?? '';
  const store = c.store_url[platform]?.trim() ?? '';
  return {
    minVersion: VERSION.test(min) ? min : null,
    storeUrl: store === '' ? null : storePage(store),
    maintenance: c.maintenance.active ? c.maintenance.message?.trim() || MAINTENANCE_WORDS : null,
  };
}
