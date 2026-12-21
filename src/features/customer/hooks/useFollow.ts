import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { setFollowing } from '@/features/customer/api/followApi';
import { followDb } from '@/features/customer/api/followDb';
import { followFailure } from '@/features/customer/domain/waitlist';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import {
  FOLLOW_FAILED,
  FOLLOW_REFUSED,
  followingLabel,
  unfollowedLine,
} from '@/features/customer/ui/waitlistWords';
import { api } from '@/shared/api/instance';
import { announce } from '@/shared/ui/announce';

export type Follow = {
  following: boolean;
  /** The state is being read, or a change is in flight: the button is off. */
  pending: boolean;
  /** A neutral line after a failed change (the state is unchanged). */
  note: string | null;
  toggle: () => void;
};

/**
 * Following an organiser: the state is my own `organizer_follows` row (RLS); a change goes through
 * the route with an explicit `{following}`, and the state is what it answers. A failed read shows
 * Follow (the write is idempotent, so a tap can't flip it the wrong way). A guest's tap opens the
 * sign-in sheet.
 */
export function useFollow(userId: string, vendorId: string, name: string): Follow {
  const qc = useQueryClient();
  const signedIn = userId !== '';
  const key = customerKeys.following(userId, vendorId);
  const q = useQuery({
    queryKey: key,
    enabled: signedIn,
    // One retry at most: a failed read leaves Follow tappable (the write is explicit).
    retry: 1,
    queryFn: async () => {
      const r = await followDb.isFollowing(userId, vendorId);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
  });
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const busy = useRef(false);
  const following = signedIn && q.data === true;
  // The pending look only on the first load: never over known data, never after a failed read.
  const reading = signedIn && q.data === undefined && !q.isError && q.fetchStatus === 'fetching';

  const toggle = async () => {
    if (busy.current) return;
    if (!signedIn) {
      useSignInPrompt.getState().ask('follow');
      return;
    }
    busy.current = true;
    setSending(true);
    setNote(null);
    const r = await setFollowing(api, vendorId, !following);
    busy.current = false;
    setSending(false);
    if (r.ok) {
      // A slower read started earlier must not land after this and flip the state back.
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData(key, r.value);
      announce(r.value ? followingLabel(name) : unfollowedLine(name));
      return;
    }
    switch (followFailure(r.error)) {
      case 'signIn':
        useSignInPrompt.getState().ask('follow');
        return;
      case 'refused':
        setNote(FOLLOW_REFUSED);
        return;
      case 'retry':
        setNote(FOLLOW_FAILED);
        return;
    }
  };

  return {
    following,
    pending: sending || reading,
    note,
    toggle: () => {
      void toggle();
    },
  };
}
