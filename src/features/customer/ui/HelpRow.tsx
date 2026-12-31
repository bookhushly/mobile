import { MessageCircle, Phone } from 'lucide-react-native';

import { FactRow } from '@/features/customer/ui/FactRow';
import { callSupport } from '@/features/customer/ui/links';
import { CALL_SUPPORT, CHAT_WITH_NORA } from '@/features/customer/ui/noraWords';
import { useOffline } from '@/features/customer/ui/useOffline';

type Props = {
  sub: string;
  /** In place of `sub` when only a call will do. */
  offlineSub?: string;
  onChat: () => void;
  testID: string;
};

/** Who can help (the states rule): the chat, or a phone call while the phone is offline. */
export function HelpRow({ sub, offlineSub = sub, onChat, testID }: Props) {
  if (useOffline())
    return (
      <FactRow
        icon={Phone}
        title={CALL_SUPPORT}
        sub={offlineSub}
        onPress={callSupport}
        testID={testID}
      />
    );
  return (
    <FactRow
      icon={MessageCircle}
      title={CHAT_WITH_NORA}
      sub={sub}
      onPress={onChat}
      testID={testID}
    />
  );
}
