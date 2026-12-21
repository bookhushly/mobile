import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { joinWaitlist, leaveWaitlist, fetchWaitlist } from '@/features/customer/api/waitlistApi';
import { waitlistFailure, type WaitlistAction } from '@/features/customer/domain/waitlist';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import {
  EVENT_GONE,
  JOIN_FAILED,
  JOIN_REFUSED,
  LEAVE_FAILED,
  LEAVE_REFUSED,
  LEFT_WAITLIST,
  ON_WAITLIST,
} from '@/features/customer/ui/waitlistWords';
import { api } from '@/shared/api/instance';
import { successHaptic } from '@/shared/platform/haptics';
import { announce } from '@/shared/ui/announce';

export type Waitlist = {
  /** Only when the server said so (GET) or a join just succeeded; never a guess. */
  onList: boolean;
  /** A join or leave is in flight. */
  pending: boolean;
  /** A neutral line under the action after a failure (the action stays). */
  note: string | null;
  join: () => void;
  leave: () => void;
};

const FAILED: Record<WaitlistAction, string> = { join: JOIN_FAILED, leave: LEAVE_FAILED };
const REFUSED: Record<WaitlistAction, string> = { join: JOIN_REFUSED, leave: LEAVE_REFUSED };

/**
 * An event's waitlist for the signed-in customer (routes only, never RLS). A guest's tap opens the
 * sign-in sheet. `onTicketsBack`: the join answered 409 `tickets_available`; the screen refetches
 * the listing and resolves true when it is on sale again (booking shows). False (the re-read
 * failed, or still reads sold out): the neutral "try again" line here.
 */
export function useWaitlist(
  userId: string,
  eventId: string,
  onTicketsBack: () => Promise<boolean>,
): Waitlist {
  const qc = useQueryClient();
  const signedIn = userId !== '';
  const key = customerKeys.waitlist(userId, eventId);
  const q = useQuery({
    queryKey: key,
    enabled: signedIn,
    queryFn: async ({ signal }) => {
      const r = await fetchWaitlist(api, eventId, signal);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
  });
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const busy = useRef(false);

  const run = async (action: WaitlistAction) => {
    if (busy.current) return;
    if (!signedIn) {
      useSignInPrompt.getState().ask('waitlist');
      return;
    }
    busy.current = true;
    setPending(true);
    setNote(null);
    const r =
      action === 'join' ? await joinWaitlist(api, eventId) : await leaveWaitlist(api, eventId);
    busy.current = false;
    setPending(false);
    if (r.ok) {
      // A slower GET started earlier must not land after this and flip the state back.
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData(key, action === 'join');
      successHaptic();
      announce(action === 'join' ? ON_WAITLIST : LEFT_WAITLIST);
      return;
    }
    switch (waitlistFailure(r.error, action)) {
      case 'signIn':
        useSignInPrompt.getState().ask('waitlist');
        return;
      case 'ticketsBack': {
        let back = false;
        try {
          back = await onTicketsBack();
        } catch {
          back = false;
        }
        if (!back) setNote(FAILED[action]);
        return;
      }
      case 'refused':
        setNote(REFUSED[action]);
        return;
      case 'gone':
        setNote(EVENT_GONE);
        return;
      case 'retry':
        setNote(FAILED[action]);
        return;
    }
  };

  return {
    onList: signedIn && q.data === true,
    pending,
    note,
    join: () => {
      void run('join');
    },
    leave: () => {
      void run('leave');
    },
  };
}
