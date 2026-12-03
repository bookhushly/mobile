import { useContext } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { useAppGate } from '@/shared/api/appGate';
import { elevation, radius, space } from '@/shared/theme';
import { Banner } from '@/shared/ui';

/**
 * The server's maintenance notice (`/api/app/config`). Advisory only: nothing on the server
 * enforces it, so the app keeps working and the notice can be closed for this run.
 */
/** `mode`: the resolved route. Never over the gate: it would cover scan outcomes. */
export function MaintenanceNotice({ mode }: { mode: string }) {
  const message = useAppGate((s) => s.maintenance);
  const seen = useAppGate((s) => s.maintenanceSeen);
  const close = useAppGate((s) => s.closeMaintenance);
  const insets = useContext(SafeAreaInsetsContext);
  if (message === null || seen || mode === 'gate' || mode === 'loading') return null;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: (insets?.top ?? 0) + space.s3,
        left: space.s5,
        right: space.s5,
        // A floating layer: the one place a shadow is allowed (DESIGN_SYSTEM §5).
        borderRadius: radius.r3,
        ...elevation.e3,
      }}
    >
      <Banner tone="info" message={message} onDismiss={close} testID="maintenance-notice" />
    </View>
  );
}
