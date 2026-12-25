import { ArrowLeft } from 'lucide-react-native';
import { View } from 'react-native';

import { useHelp } from '@/features/customer/hooks/useContent';
import { FaqRow } from '@/features/customer/ui/FaqRow';
import { LoadFailed } from '@/features/customer/ui/LoadFailed';
import { NoraCard } from '@/features/customer/ui/NoraCard';
import { HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { HELP_URL } from '@/shared/config/store';
import { EmptyState, Header, IconButton, Screen, SkeletonRows } from '@/shared/ui';

type Props = {
  /** From the route, untrusted: only an id the Help centre has is shown. */
  topicId: string;
  onBack: () => void;
  onChatWithNora: () => void;
};

/** One topic of the Help centre: its questions, answers opening in place. */
export function HelpTopicScreen({ topicId, onBack, onChatWithNora }: Props) {
  const help = useHelp();
  const topic = help.data?.categories.find((t) => t.id === topicId);
  return (
    <Screen
      scroll
      gap="section"
      header={
        <Header
          title={topic?.title ?? HELP_CENTRE}
          left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
        />
      }
    >
      {topic !== undefined ? (
        <View>
          {topic.faqs.map((f) => (
            <FaqRow key={f.question} faq={f} />
          ))}
        </View>
      ) : help.data !== null ? (
        <EmptyState title="This topic has moved" message="Go back to see all the topics." />
      ) : help.failed ? (
        <LoadFailed
          title="Couldn’t load these questions"
          url={HELP_URL}
          error={help.error}
          onRetry={() => {
            void help.refetch();
          }}
        />
      ) : (
        <SkeletonRows count={4} />
      )}
      <NoraCard onChat={onChatWithNora} quiet={help.failed && help.data === null} />
    </Screen>
  );
}
