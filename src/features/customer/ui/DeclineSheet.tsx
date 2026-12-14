import { declineQuestion } from '@/features/customer/ui/actionText';
import { Button, Sheet, Stack, Text } from '@/shared/ui';

type Props = {
  visible: boolean;
  /** Who sent the ticket (the server's name; empty reads "a friend"). */
  fromName: string | null;
  onDecline: () => void;
  onKeep: () => void;
};

// Declining hands the ticket back to the sender: asked once, with a way to keep it.
export function DeclineSheet({ visible, fromName, onDecline, onKeep }: Props) {
  return (
    <Sheet
      visible={visible}
      title="Decline ticket"
      onClose={onKeep}
      footer={
        <Stack gap="s3">
          <Button label="Decline" onPress={onDecline} testID="decline-confirm" />
          <Button variant="secondary" label="Keep it" onPress={onKeep} />
        </Stack>
      }
      testID="decline-sheet"
    >
      <Text variant="body">{declineQuestion(fromName)}</Text>
    </Sheet>
  );
}
