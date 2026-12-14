import { ArrowLeft, type LucideIcon } from 'lucide-react-native';

import { Button, EmptyState, Header, IconButton, Screen } from '@/shared/ui';

type Props = {
  /** Header title. */
  title: string;
  icon: LucideIcon;
  heading: string;
  message?: string;
  /** Omitted on a tab (nothing to go back to). */
  onBack?: () => void;
  /** The one next step, when there is one. */
  action?: { label: string; onPress: () => void };
};

// A whole-screen notice with a way back: a booking that isn't on this account (bad or foreign
// params), or a screen whose content arrives in a later task.
export function NoticeScreen({ title, icon, heading, message, onBack, action }: Props) {
  return (
    <Screen
      header={
        <Header
          title={title}
          left={
            onBack === undefined ? undefined : (
              <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />
            )
          }
        />
      }
    >
      <EmptyState icon={icon} title={heading} message={message} />
      {action === undefined ? null : <Button label={action.label} onPress={action.onPress} />}
    </Screen>
  );
}
