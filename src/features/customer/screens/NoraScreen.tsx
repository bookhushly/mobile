import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Platform, View } from 'react-native';

import type { ChatItem } from '@/features/customer/domain/nora';
import { useNora } from '@/features/customer/hooks/useNora';
import { NoraBubble } from '@/features/customer/ui/NoraBubble';
import { NoraComposer } from '@/features/customer/ui/NoraComposer';
import { NoraStatusBar } from '@/features/customer/ui/NoraStatusBar';
import {
  LIMIT_LINE,
  LOAD_FAILED_MESSAGE,
  LOAD_FAILED_TITLE,
  NORA_GREETING,
  NORA_TITLE,
  TYPING,
} from '@/features/customer/ui/noraWords';
import { space } from '@/shared/theme';
import { ErrorState, Header, IconButton, Screen, SkeletonRows, Text } from '@/shared/ui';

type Props = { userId: string; onBack: () => void };

const GREETING: ChatItem = {
  kind: 'message',
  key: 'nora-greeting',
  serverId: null,
  role: 'assistant',
  content: NORA_GREETING,
  delivery: 'sent',
  failNote: null,
};

// Nora, the support assistant: a full-screen chat for signed-in customers. Newest at the bottom
// (an inverted list), the composer in the footer above the keyboard.
export function NoraScreen({ userId, onBack }: Props) {
  const n = useNora(userId);
  const [draft, setDraft] = useState('');
  const header = (
    <Header
      title={NORA_TITLE}
      left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
    />
  );

  if (n.loading || n.loadFailed) {
    return (
      <Screen header={header}>
        {n.loadFailed ? (
          <ErrorState title={LOAD_FAILED_TITLE} message={LOAD_FAILED_MESSAGE} onRetry={n.reload} />
        ) : (
          <SkeletonRows count={4} />
        )}
      </Screen>
    );
  }

  // The greeting is shown, never stored or sent. Inverted: the newest item comes first.
  const data = [GREETING, ...n.thread.items].reverse();
  return (
    <Screen
      header={header}
      footer={
        <NoraComposer
          value={draft}
          onChange={setDraft}
          enabled={n.canSend}
          note={n.limited ? LIMIT_LINE : null}
          onSend={() => {
            if (n.send(draft)) setDraft('');
          }}
        />
      }
    >
      <NoraStatusBar
        phase={n.phase}
        busy={n.busy}
        handoffFailed={n.handoffFailed}
        livePaused={n.livePaused}
        onHandOff={n.handOff}
      />
      <FlatList
        testID="nora-list"
        style={{ flex: 1 }}
        inverted
        data={data}
        keyExtractor={(it) => it.key}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        contentContainerStyle={{ gap: space.s5, paddingVertical: space.s3 }}
        ListHeaderComponent={
          n.typing ? (
            <Text
              variant="bodySm"
              tone="textSecondary"
              accessibilityLiveRegion="polite"
              testID="nora-typing"
            >
              {TYPING}
            </Text>
          ) : null
        }
        renderItem={({ item }) =>
          item.kind === 'notice' ? (
            <View style={{ alignItems: 'center' }}>
              <Text variant="bodySm" tone="textSecondary" align="center" testID="nora-notice">
                {item.text}
              </Text>
            </View>
          ) : (
            <NoraBubble
              testID={`nora-message-${item.key}`}
              message={item}
              onRetry={
                item.delivery === 'failed' && n.canSend
                  ? () => {
                      n.retry(item.key);
                    }
                  : undefined
              }
            />
          )
        }
      />
    </Screen>
  );
}
