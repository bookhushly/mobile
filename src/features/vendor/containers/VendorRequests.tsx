import { useState } from 'react';

import type { RequestTab, VendorRequest as RequestItem } from '@/features/vendor/domain/requests';

import { useVendorRequests } from '@/features/vendor/hooks/useVendorRequests';

import { RequestsScreen } from '@/features/vendor/screens/RequestsScreen';
import { clock } from '@/shared/api/instance';

import { useLoad, useWho } from '@/features/vendor/hooks/useVendorScreen';

export function VendorRequests({ onOpen }: { onOpen: (r: RequestItem) => void }) {
  const load = useLoad(useVendorRequests(useWho()));
  const [tab, setTab] = useState<RequestTab>('new');
  return (
    <RequestsScreen
      nowMs={clock.serverNow()}
      tab={tab}
      onTab={setTab}
      onOpen={onOpen}
      state={load.status === 'ready' ? { ...load, requests: load.data } : load}
    />
  );
}
