import { router, useLocalSearchParams } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { NoraScreen } from '@/features/customer/screens/NoraScreen';
import { NoticeScreen } from '@/features/customer/screens/NoticeScreen';
import { conversationId as conversationIdSchema } from '@/features/customer/schemas/nora';
import { NORA_TITLE, SIGNED_OUT_HEADING } from '@/features/customer/ui/noraWords';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

const back = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

// Nora is for signed-in customers only; the entry points ask a signed-out person to sign in
// first, so this notice is only a fallback (a stale link). `conversation`: a support reply
// notification's conversation (untrusted: only a UUID is opened, else the newest open one).
export default function NoraRoute() {
  const state = useAuth((s) => s.state);
  const { conversation } = useLocalSearchParams<{ conversation?: string }>();
  const parsed = conversationIdSchema.safeParse(conversation);
  const open = parsed.success ? parsed.data : null;
  if (state.status !== 'signedIn') {
    return (
      <NoticeScreen
        title={NORA_TITLE}
        icon={MessageCircle}
        heading={SIGNED_OUT_HEADING}
        onBack={back}
      />
    );
  }
  return (
    <NoraScreen key={state.userId} userId={state.userId} conversationId={open} onBack={back} />
  );
}
