import { useEffect, useState } from 'react';

import { plainKv } from '@/shared/platform/storage';

const key = (userId: string) => `bh.nora-consent.${userId}`;

/**
 * Has this person agreed to their chats going to an outside AI provider? Asked once per account on
 * this phone, before anything is sent (App Store rule 5.1.2(i)). Null while it is read; a failed
 * read asks again.
 */
export function useNoraConsent(userId: string): { agreed: boolean | null; agree: () => void } {
  const [agreed, setAgreed] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    plainKv
      .get(key(userId))
      .catch(() => null)
      .then((v) => {
        // They may have agreed while it was read.
        if (live) setAgreed((now) => now ?? v === '1');
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [userId]);
  return {
    agreed,
    agree: () => {
      setAgreed(true);
      // Not kept: it is only asked again next time.
      void plainKv.set(key(userId), '1').catch(() => undefined);
    },
  };
}
