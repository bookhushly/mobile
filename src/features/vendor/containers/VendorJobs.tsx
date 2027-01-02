import { useState } from 'react';

import type { JobTab, VendorJob as JobItem } from '@/features/vendor/domain/jobs';

import { useVendorJobs } from '@/features/vendor/hooks/useVendorJobs';

import { JobsScreen } from '@/features/vendor/screens/JobsScreen';
import { clock } from '@/shared/api/instance';

import { useLoad, useWho } from '@/features/vendor/hooks/useVendorScreen';

export function VendorJobs({ onOpen }: { onOpen: (j: JobItem) => void }) {
  const load = useLoad(useVendorJobs(useWho()));
  const [tab, setTab] = useState<JobTab>('upcoming');
  return (
    <JobsScreen
      nowMs={clock.serverNow()}
      tab={tab}
      onTab={setTab}
      onOpen={onOpen}
      state={load.status === 'ready' ? { ...load, jobs: load.data } : load}
    />
  );
}
