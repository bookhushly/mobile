import { create } from 'zustand';

import type { ApiClient } from '@/shared/api/client';
import { appConfigBody, appGateFrom, type AppGate } from '@/shared/lib/appConfig';

// What the server says about this build: its minimum version (config, or a 426 on any call) and
// any maintenance notice. In memory: the config is read again on every launch.

type Store = AppGate & {
  /** A call came back 426 `upgrade_required`. */
  upgradeRequired: boolean;
  /** The maintenance notice was closed for this run. */
  maintenanceSeen: boolean;
  setConfig: (g: AppGate) => void;
  markUpgradeRequired: () => void;
  closeMaintenance: () => void;
};

export const useAppGate = create<Store>((set) => ({
  minVersion: null,
  storeUrl: null,
  maintenance: null,
  upgradeRequired: false,
  maintenanceSeen: false,
  setConfig: (g) => {
    set(g);
  },
  markUpgradeRequired: () => {
    set({ upgradeRequired: true });
  },
  closeMaintenance: () => {
    set({ maintenanceSeen: true });
  },
}));

/**
 * Reads `GET /api/app/config` once per launch. Public and unauthenticated; any failure is ignored
 * (the app never blocks on it, and a too-old build still meets a 426 on its next call).
 */
export async function loadAppGate(
  c: Pick<ApiClient, 'request'>,
  platform: 'ios' | 'android',
): Promise<void> {
  const r = await c.request('/api/app/config', { schema: appConfigBody, auth: false });
  if (r.ok) useAppGate.getState().setConfig(appGateFrom(r.value, platform));
}
