import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { HelpScreen } from '@/features/customer/screens/HelpScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function HelpRoute() {
  const signedIn = useAuth((s) => s.state.status === 'signedIn');
  return (
    <HelpScreen
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
      onOpenTopic={(topic) => {
        router.push({ pathname: '/help/[topic]', params: { topic } });
      }}
      onChatWithNora={() => {
        if (signedIn) router.push('/help/chat');
        else useSignInPrompt.getState().ask('help');
      }}
    />
  );
}
