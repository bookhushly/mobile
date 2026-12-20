import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { api, APP_VERSION } from '@/shared/api/instance';
import {
  registerAfterSignedOut,
  registerBeforeSignOut,
  registerSignOutUndone,
} from '@/shared/lib/signOutGuard';
import { readNotificationPermission } from '@/shared/platform/notificationPermission';
import { secureKv } from '@/shared/platform/secureStore';
import { claimFromTask, isClaimPush } from '@/shared/push/pushTarget';
import { createPushRegistration } from '@/shared/push/registration';

// The device side of push (expo-notifications, SDK 57). Imported once, early, from the root
// layout: the background task must be defined at module scope before the app finishes loading.

const DEVICE_KEY = 'bh.push.device';
const CLAIM_TASK = 'bh-push-claim';

/**
 * A random per-install secret in SecureStore (web PUSH_API: the server keeps only its hash and
 * never lets it change). One read at a time; a new one only when none is stored (never after a
 * failed read), and never sent unless it was saved. Kept across sign-outs: it proves the install.
 */
let deviceIdOnce: Promise<string> | null = null;
function deviceId(): Promise<string> {
  deviceIdOnce ??= (async () => {
    const saved = await secureKv.get(DEVICE_KEY);
    if (saved !== null && saved !== '') return saved;
    const id = Crypto.randomUUID();
    await secureKv.set(DEVICE_KEY, id);
    return id;
  })();
  // A failure (a locked phone, a keystore error) is retried on the next call, not cached.
  deviceIdOnce.catch(() => {
    deviceIdOnce = null;
  });
  return deviceIdOnce;
}

/** The Expo push token, only with permission; null when it can't be had (offline, no project). */
async function token(): Promise<string | null> {
  if ((await readNotificationPermission()) !== 'granted') return null;
  try {
    // The project id comes from the EAS config (`extra.eas.projectId` in app.json, SDK 57 docs).
    return (await Notifications.getExpoPushTokenAsync()).data;
  } catch {
    return null;
  }
}

/**
 * Set by `usePush`: nothing is shown on screen, and nothing registers, while nobody is signed in.
 */
let signedIn = false;
export function setPushSignedIn(v: boolean): void {
  signedIn = v;
}

export const pushRegistration = createPushRegistration({
  api,
  token,
  deviceId,
  signedIn: () => signedIn,
  platform: Platform.OS === 'ios' ? 'ios' : 'android',
  appVersion: APP_VERSION,
  now: () => Date.now(),
});

// Foreground: show every push except the silent claim, which is answered, never shown; and
// nothing at all while signed out (a token the server didn't drop must not show account news).
Notifications.setNotificationHandler({
  handleNotification: (n) => {
    const nonce = isClaimPush(n.request.content.data);
    if (nonce !== null) void pushRegistration.confirm(nonce);
    const show = nonce === null && signedIn;
    return Promise.resolve({
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    });
  },
});

// Open: a data-only claim push may skip the handler (iOS), so it is also answered here; the
// nonce is confirmed once whichever path sees it first.
Notifications.addNotificationReceivedListener((n) => {
  const nonce = isClaimPush(n.request.content.data);
  if (nonce !== null) void pushRegistration.confirm(nonce);
});

// Background or killed: a data-only claim push runs this task (iOS needs
// `enableBackgroundRemoteNotifications`, set in app.json).
TaskManager.defineTask<Notifications.NotificationTaskPayload>(CLAIM_TASK, async ({ data }) => {
  const nonce = claimFromTask(data);
  if (nonce !== null) await pushRegistration.confirm(nonce);
});
void Notifications.registerTaskAsync(CLAIM_TASK).catch(() => undefined);

// Before sign-out drops the session, this phone stops getting the account's pushes; a sign-out
// that couldn't finish leaves the user signed in, so the phone registers again.
registerBeforeSignOut(() => pushRegistration.remove());
// A sign-out the app didn't choose (the session expired or was revoked) had no session to remove
// the token with: it goes without one, by device id. Skipped when the chosen removal worked; a
// register (a sign-in) waits for it, and nothing registers while signed out.
registerAfterSignedOut(() => pushRegistration.removeSignedOut());
registerSignOutUndone(async () => {
  await pushRegistration.register();
});
