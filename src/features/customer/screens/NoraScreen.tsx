import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Linking, Platform, View } from 'react-native';

import type { ChatItem } from '@/features/customer/domain/nora';
import { useNora } from '@/features/customer/hooks/useNora';
import { useNoraConsent } from '@/features/customer/hooks/useNoraConsent';
import { NoraConsent } from '@/features/customer/ui/NoraConsent';
import { NoraBubble } from '@/features/customer/ui/NoraBubble';
import { NoraComposer } from '@/features/customer/ui/NoraComposer';
import { NoraStatusBar } from '@/features/customer/ui/NoraStatusBar';
import {
  AI_NOTICE,
  EMAIL_SUPPORT,
  LIMIT_LINE,
  LOAD_FAILED_MESSAGE,
  LOAD_FAILED_TITLE,
  NORA_GREETING,
  NORA_TITLE,
  noraSaid,
  OFF_LINE,
  SUPPORT_EMAIL,
  supportSaid,
  TYPING,
  TYPING_SPOKEN,
} from '@/features/customer/ui/noraWords';
import { space } from '@/shared/theme';
import {
  announce,
  ErrorState,
  Header,
  IconButton,
  Screen,
  SkeletonRows,
  Text,
  useAnnounce,
} from '@/shared/ui';

type Props = {
  userId: string;
  onBack: () => void;
  /** A conversation to open (a support reply notification); else the newest open one. */
  conversationId?: string | null;
};

const EMAIL_LINK = {
  label: EMAIL_SUPPORT,
  accessibilityLabel: `${EMAIL_SUPPORT}, opens your email app`,
  onPress: () => {
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => undefined);
  },
};

const GREETING: ChatItem = {
  kind: 'message',
  key: 'nora-greeting',
  serverId: null,
  role: 'assistant',
  content: `${NORA_GREETING}\n${AI_NOTICE}`,
  delivery: 'sent',
  failNote: null,
};

/** The newest reply from Nora or a person, as VoiceOver should say it. */
function lastReply(items: readonly ChatItem[]): string | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it?.kind !== 'message' || it.role === 'user') continue;
    return it.role === 'agent' ? supportSaid(it.content) : noraSaid(it.content);
  }
  return null;
}

/** Announces `text` when it changes after the first value seen while `ready` (iOS). */
function useAnnounceNew(text: string | null, ready: boolean): void {
  const seen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ready) return;
    if (seen.current !== undefined && text !== null && text !== seen.current) announce(text);
    seen.current = text;
  }, [text, ready]);
}

/** The chat, once they've agreed to an AI answering: nothing is read or sent before that. */
export function NoraScreen(p: Props) {
  const { agreed, agree } = useNoraConsent(p.userId);
  if (agreed === true) return <NoraChat {...p} />;
  const header = (
    <Header
      title={NORA_TITLE}
      left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={p.onBack} />}
    />
  );
  if (agreed === null)
    return (
      <Screen header={header}>
        <SkeletonRows count={4} />
      </Screen>
    );
  return <NoraConsent header={header} onAgree={agree} />;
}

// Nora, the support assistant: a full-screen chat for signed-in customers. Newest at the bottom
// (an inverted list), the composer in the footer above the keyboard.
function NoraChat({ userId, onBack, conversationId = null }: Props) {
  const n = useNora(userId, undefined, conversationId);
  const [draft, setDraft] = useState('');
  const items = n.thread.items;
  // iOS has no live regions: new replies and the typing line are announced (not on opening).
  useAnnounceNew(lastReply(items), !n.loading);
  useAnnounce(n.typing ? TYPING_SPOKEN : null);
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

  // The greeting (shown, never stored or sent) only opens a new chat. Inverted: newest first.
  const fresh = n.thread.conversationId === null && items.length === 0;
  const data = (fresh ? [GREETING, ...items] : [...items]).reverse();
  const asked = items.some((it) => it.kind === 'message' && it.role === 'user');
  // A closed chat is continued from the composer, never by resending into it.
  const canRetry = n.canSend && n.phase !== 'closed';
  return (
    <Screen
      header={header}
      footer={
        <NoraComposer
          value={draft}
          onChange={setDraft}
          enabled={n.canSend}
          note={n.off ? OFF_LINE : n.limited ? LIMIT_LINE : null}
          // Nora is switched off: the way to reach us without her, as on the signed-out path.
          noteLink={n.off ? EMAIL_LINK : null}
          hint={asked ? null : AI_NOTICE}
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
        assignedName={n.assignedName}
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
              testID={item === GREETING ? 'nora-greeting' : `nora-message-${item.key}`}
              message={item}
              onRetry={
                item.delivery === 'failed' && canRetry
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
