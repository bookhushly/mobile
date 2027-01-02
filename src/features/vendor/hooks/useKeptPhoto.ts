import { useEffect, useRef, useState } from 'react';

import { deleteLocalFile } from '@/shared/platform/deleteLocalFile';

/**
 * A delivery photo whose upload was lost stays on the phone while the job is open, so trying again
 * sends the same photo: by then the driver may have left the address. It goes once it is uploaded
 * or refused, or when the job closes.
 */
export function useKeptPhoto() {
  const [kept, setKept] = useState<string | null>(null);
  const waiting = useRef<string | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      if (waiting.current !== null) deleteLocalFile(waiting.current);
      waiting.current = null;
    };
  }, []);
  return {
    kept,
    /** Call before sending: from here the send decides what happens to the file. */
    sending: (uri: string) => {
      // A new photo was taken instead: the one waiting isn't wanted any more.
      if (waiting.current !== null && waiting.current !== uri) deleteLocalFile(waiting.current);
      waiting.current = null;
    },
    /** `lost`: no answer came back, as opposed to done or refused. */
    settled: (uri: string, lost: boolean) => {
      const keep = lost && open.current;
      waiting.current = keep ? uri : null;
      if (!keep) deleteLocalFile(uri);
      if (open.current) setKept(keep ? uri : null);
    },
  };
}
