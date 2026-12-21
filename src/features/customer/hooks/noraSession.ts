import * as Crypto from 'expo-crypto';

import { plainKv } from '@/shared/platform/storage';

const KEY = 'bh.nora.session';

/**
 * The route's `sessionId`: a random id per install, in plain storage. Not a secret (the route keys
 * its hourly limit on it). If storage fails, an id for this launch is used.
 */
let once: Promise<string> | null = null;
export function noraSessionId(): Promise<string> {
  once ??= (async () => {
    try {
      const saved = await plainKv.get(KEY);
      if (saved !== null && saved !== '') return saved;
    } catch {
      // Fall through to a new id.
    }
    const id = Crypto.randomUUID();
    await plainKv.set(KEY, id).catch(() => undefined);
    return id;
  })();
  return once;
}
