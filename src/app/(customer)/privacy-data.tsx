import { router } from 'expo-router';
import { Linking } from 'react-native';

import { PrivacyDataScreen } from '@/features/customer/screens/PrivacyDataScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function PrivacyDataRoute() {
  return (
    <PrivacyDataScreen
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
      onPrivacyPolicy={() => {
        router.push('/legal/privacy');
      }}
      onNotificationSettings={() => {
        void Linking.openSettings().catch(() => undefined);
      }}
      onDeleteAccount={() => {
        router.push('/before-you-go');
      }}
    />
  );
}
