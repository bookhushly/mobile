import { router, useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { HelpTopicScreen } from '@/features/customer/screens/HelpTopicScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function HelpTopicRoute() {
  const { topic } = useLocalSearchParams<{ topic: string }>();
  const signedIn = useAuth((s) => s.state.status === 'signedIn');
  return (
    <HelpTopicScreen
      topicId={topic}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
      onChatWithNora={() => {
        if (signedIn) router.push('/help/chat');
        else useSignInPrompt.getState().ask('help');
      }}
    />
  );
}
