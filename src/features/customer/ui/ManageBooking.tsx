import {
  ChevronRight,
  CircleCheck,
  CircleX,
  Send,
  Star,
  Undo2,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import type { BookingAction } from '@/features/customer/domain/bookingActions';
import type { RefundLine } from '@/features/customer/hooks/useRefundNote';
import { FactRow } from '@/features/customer/ui/FactRow';
import { borderWidth, color, space, type ColorRole } from '@/shared/theme';
import { Icon, SectionHeader, Text, useDensity, Skeleton } from '@/shared/ui';

type Props = {
  /** Already filtered and ordered (transfer, refund, review, cancel). */
  actions: readonly BookingAction[];
  /** A refund request was sent from this device (or the server said one exists). */
  refundRequested: boolean;
  reviewed: boolean;
  onOpen: (action: BookingAction) => void;
  /** Why changes are gone (tickets sent to friends): a static line where they were. */
  lockNote?: string | null;
  /** What a cancel gives back, as far as the server has said (never guessed). */
  refundNote?: RefundLine;
};

const ROW: Record<BookingAction, { label: string; icon: LucideIcon; tone: ColorRole }> = {
  transfer: { label: 'Transfer tickets', icon: Send, tone: 'textPrimary' },
  refund: { label: 'Ask for a refund', icon: Undo2, tone: 'textPrimary' },
  review: { label: 'Write a review', icon: Star, tone: 'textPrimary' },
  cancel: { label: 'Cancel booking', icon: CircleX, tone: 'dangerFg' },
};

/** Two lines and their padding: the most the refund line usually takes. */
const NOTE_HEIGHT = 72;

const DONE: Partial<Record<BookingAction, string>> = {
  refund: 'Refund requested',
  review: 'Reviewed',
};

// Spec E9: one place to act — only the available actions, Cancel last in the danger tone.
export function ManageBooking({
  actions,
  refundRequested,
  reviewed,
  onOpen,
  lockNote = null,
  refundNote = null,
}: Props) {
  const d = useDensity();
  if (actions.length === 0 && lockNote === null) return null;
  const plans = lockNote !== null || actions.some((a) => a !== 'review');
  const line = {
    minHeight: d.rowMin,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s5,
    paddingVertical: space.s3,
  };
  // A line between rows, none after the last.
  const rule = (i: number) =>
    i < actions.length - 1
      ? { borderBottomWidth: borderWidth.hairline, borderBottomColor: color.border }
      : null;
  return (
    <View testID="manage-booking">
      <SectionHeader label={plans ? 'If your plans change' : 'Your review'} />
      {lockNote === null ? null : (
        <Text variant="body" tone="textSecondary" testID="manage-locked">
          {lockNote}
        </Text>
      )}
      {actions.map((a, i) => {
        const done =
          (a === 'refund' && refundRequested) || (a === 'review' && reviewed) ? DONE[a] : null;
        if (done !== null && done !== undefined)
          return (
            <View key={a} accessible accessibilityLabel={done} style={[line, rule(i)]}>
              <Icon as={CircleCheck} size="md" tone="successFg" />
              <Text variant="body" tone="textSecondary" style={{ flex: 1 }}>
                {done}
              </Text>
            </View>
          );
        const r = ROW[a];
        return (
          <Pressable
            key={a}
            accessibilityRole="button"
            accessibilityLabel={r.label}
            onPress={() => {
              onOpen(a);
            }}
            style={({ pressed }) => [
              line,
              rule(i),
              { backgroundColor: pressed ? color.wash : undefined },
            ]}
          >
            <Icon as={r.icon} size="md" tone={r.tone} />
            <Text variant="bodyStrong" tone={r.tone} style={{ flex: 1 }}>
              {r.label}
            </Text>
            <Icon as={ChevronRight} size="sm" tone="textSecondary" />
          </Pressable>
        );
      })}
      {refundNote !== null && actions.includes('cancel') ? (
        // Under the actions: however long it is, or if it goes, Cancel never moves under a thumb.
        <View style={{ minHeight: NOTE_HEIGHT, justifyContent: 'center' }}>
          {refundNote === 'loading' ? (
            <Skeleton testID="refund-note-loading" width="80%" height={space.s7} />
          ) : (
            <FactRow icon={Undo2} title={refundNote.title} sub={refundNote.after} />
          )}
        </View>
      ) : null}
    </View>
  );
}
