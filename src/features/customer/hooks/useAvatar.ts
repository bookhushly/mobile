import { useEffect, useRef, useState } from 'react';

import { parseAvatar, serialiseAvatar, type Avatar } from '@/features/customer/domain/avatars';
import { plainKv } from '@/shared/platform/storage';

const key = (userId: string) => `bh.customer.avatar.${userId}`;

/** Forget an account's picture on this phone (the account was deleted). Best effort. */
export function forgetAvatar(userId: string): Promise<void> {
  return plainKv.delete(key(userId)).catch(() => undefined);
}

/** The customer's picked avatar, kept on this phone per account. A pick can hint at who someone
 * is (a hijab, a skin tone), so it never leaves the phone and is wiped when the account goes. */
export function useAvatar(userId: string): {
  avatar: Avatar | null;
  choose: (next: Avatar | null) => void;
} {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  // A pick made before the stored one has loaded wins: the late read must not paint over it.
  const picked = useRef(false);
  useEffect(() => {
    if (userId === '') return;
    let live = true;
    void plainKv
      .get(key(userId))
      .catch(() => null)
      .then((raw) => {
        if (live && !picked.current) setAvatar(parseAvatar(raw));
      });
    return () => {
      live = false;
    };
  }, [userId]);
  const choose = (next: Avatar | null) => {
    picked.current = true;
    setAvatar(next);
    if (userId === '') return;
    const saved =
      next === null ? plainKv.delete(key(userId)) : plainKv.set(key(userId), serialiseAvatar(next));
    void saved.catch(() => undefined);
  };
  return { avatar, choose };
}
