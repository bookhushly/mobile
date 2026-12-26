import {
  ArrowLeft,
  BookOpen,
  Building2,
  ChevronRight,
  CircleHelp,
  CreditCard,
  Search,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { searchHelp } from '@/features/customer/domain/helpSearch';
import { useHelp } from '@/features/customer/hooks/useContent';
import { AccountCover, COVER_CLOCK } from '@/features/customer/ui/AccountCover';
import { FaqRow } from '@/features/customer/ui/FaqRow';
import { LoadFailed } from '@/features/customer/ui/LoadFailed';
import { NoraCard } from '@/features/customer/ui/NoraCard';
import { HELP_URL } from '@/shared/config/store';
import { space } from '@/shared/theme';
import {
  Icon,
  IconButton,
  ListRow,
  Screen,
  SearchField,
  SectionHeader,
  SkeletonRows,
  Stack,
  Text,
  useAnnounce,
} from '@/shared/ui';

// The names `lib/content/help.js` uses.
const ICON: Partial<Record<string, LucideIcon>> = {
  book: BookOpen,
  search: Search,
  building: Building2,
  'credit-card': CreditCard,
  shield: ShieldCheck,
};

/** How far the page rises into the cover's white foot. */
const RISE = space.s10;

type Props = {
  onBack: () => void;
  onOpenTopic: (id: string) => void;
  onChatWithNora: () => void;
};

const questions = (n: number) => `${String(n)} ${n === 1 ? 'question' : 'questions'}`;

// Owner, 2026-12-25 (H2): a photo cover with the search on it, then the topics, each opening its
// own page. Typing swaps the topics for the questions that match.
export function HelpScreen({ onBack, onOpenTopic, onChatWithNora }: Props) {
  const help = useHelp();
  const [query, setQuery] = useState('');
  const topics = help.data?.categories ?? [];
  const typed = query.trim();
  const found = searchHelp(topics, typed);
  const failed = help.failed && help.data === null;
  const searching = typed !== '' && help.data !== null;
  useAnnounce(searching ? (found.length === 0 ? 'No matches' : questions(found.length)) : null);

  return (
    <Screen scroll overlayHeader overlayUntil={COVER_CLOCK} gap="section">
      <AccountCover
        title="How can we help?"
        image={null}
        nextLine={null}
        top={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
      >
        {/* Nothing to search when the questions didn't load. */}
        {failed ? null : (
          <SearchField
            label="Search questions"
            value={query}
            onChangeText={setQuery}
            testID="help-search"
          />
        )}
      </AccountCover>
      <View style={{ marginTop: -(RISE + space.s8) }}>
        {help.data === null ? (
          help.failed ? (
            <LoadFailed
              title="Couldn’t load the Help centre"
              url={HELP_URL}
              error={help.error}
              onRetry={() => {
                void help.refetch();
              }}
            />
          ) : (
            <SkeletonRows count={5} />
          )
        ) : searching ? (
          <Stack gap="s2">
            {/* Android reads the new count from here; iOS from useAnnounce above. */}
            <View accessibilityLiveRegion="polite" testID="help-count">
              <SectionHeader label={found.length === 0 ? 'No matches' : questions(found.length)} />
            </View>
            {found.length === 0 ? (
              <Text variant="body" tone="textSecondary">
                {`Nothing here mentions “${typed}”. Try another word, or ask Nora.`}
              </Text>
            ) : (
              found.map((f) => <FaqRow key={f.question} faq={f} />)
            )}
          </Stack>
        ) : (
          <Stack gap="s2">
            <SectionHeader label="Topics" />
            {topics.map((t) => (
              <ListRow
                key={t.id}
                title={t.title}
                numberOfLines={2}
                subtitle={questions(t.faqs.length)}
                leading={<Icon as={ICON[t.icon] ?? CircleHelp} size="md" />}
                trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
                onPress={() => {
                  onOpenTopic(t.id);
                }}
              />
            ))}
          </Stack>
        )}
      </View>
      <NoraCard onChat={onChatWithNora} quiet={failed} />
    </Screen>
  );
}
