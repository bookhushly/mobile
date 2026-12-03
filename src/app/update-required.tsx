import { Linking, Platform } from 'react-native';

import { UpdateRequiredScreen } from '@/features/mode/screens/StatusScreens';
import { useAppGate } from '@/shared/api/appGate';
import { storeUrl } from '@/shared/config/store';

export default function UpdateRequired() {
  // The server's store link wins; the built-in one is the fallback.
  const remote = useAppGate((s) => s.storeUrl);
  return (
    <UpdateRequiredScreen
      storeUrl={remote ?? storeUrl()}
      platform={Platform.OS === 'ios' ? 'ios' : 'android'}
      onOpen={(url) => {
        void Linking.openURL(url);
      }}
    />
  );
}
