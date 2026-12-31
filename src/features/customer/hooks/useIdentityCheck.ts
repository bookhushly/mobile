import { useRef, useState } from 'react';

import { isVerified, verifyIdentity } from '@/features/customer/api/identityApi';
import {
  identityAnswer,
  type IdentityAnswer,
  type IdentityForm,
} from '@/features/customer/domain/balance/identity';
import { api } from '@/shared/api/instance';

/** Sends the details once. They are never kept here: not in state, a cache or on disk. */
export function useIdentityCheck(onVerified: () => void) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<IdentityAnswer | null>(null);
  const [verified, setVerified] = useState(false);
  const sending = useRef(false);
  const send = async (form: IdentityForm) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setSaid(null);
    const r = await verifyIdentity(api, form);
    let answer = r.ok ? null : identityAnswer(r.error);
    if (answer?.kind === 'look') {
      // The answer was lost: it may have been confirmed.
      const found = await isVerified(api);
      if (found.ok && found.value) answer = null;
    }
    sending.current = false;
    setBusy(false);
    setSaid(answer);
    if (answer !== null) return;
    setVerified(true);
    onVerified();
  };
  return {
    busy,
    said,
    verified,
    send,
    clear: () => {
      setSaid(null);
    },
  };
}
