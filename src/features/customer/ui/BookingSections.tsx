import {
  BedDouble,
  CircleCheck,
  Clock,
  CreditCard,
  Undo2,
  type LucideIcon,
} from 'lucide-react-native';
import { useWindowDimensions, View } from 'react-native';

import { guestsInWords } from '@/features/customer/domain/bookingMoment';
import { guestsLine, paymentLine, paymentWord } from '@/features/customer/domain/detailText';
import { httpsImages } from '@/features/customer/domain/listingDetail';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { useAvatar } from '@/features/customer/hooks/useAvatar';
import type { HotelBookingRow } from '@/features/customer/schemas/bookings';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { CustomerAvatar } from '@/features/customer/ui/CustomerAvatar';
import { FactRow } from '@/features/customer/ui/FactRow';
import { initials } from '@/features/customer/ui/initials';
import { RoomPhotos } from '@/features/customer/ui/RoomPhotos';
import { lagosToday, shortDate } from '@/shared/lib/lagosDay';
import { color, space, type StatusTone } from '@/shared/theme';
import { formatNaira, Icon, Inline, SectionHeader, Text } from '@/shared/ui';

const AVATAR = 48;
const LARGE_TEXT = 1.3;

type WhoProps = {
  userId: string;
  profile: ProfileRow | null;
  /** Everyone, in one number (apartments), or adults and children apart (hotels). */
  total: number | null;
  adults?: number | null;
  numChildren?: number | null;
};

/** "Who's going": their own picture, the party in words, and who is a child when there are any. */
export function WhoSection({
  userId,
  profile,
  total,
  adults = null,
  numChildren = null,
}: WhoProps) {
  const { avatar } = useAvatar(userId);
  const words = guestsInWords(total);
  if (words === null) return null;
  const split = (numChildren ?? 0) > 0 ? guestsLine(adults, numChildren) : null;
  const letters = initials(profile?.name ?? null, profile?.email ?? '');
  return (
    <View>
      <SectionHeader label="Who’s going" />
      <FactRow
        leading={
          // Nothing to draw yet (no picture, no name read): no blank circle.
          avatar === null && letters === '' ? null : (
            <CustomerAvatar avatar={avatar} initials={letters} size={AVATAR} />
          )
        }
        title={words}
        sub={split}
      />
    </View>
  );
}

/** "Your room": its own photos when it has any (never the hotel's as a stand-in), and its name. */
export function RoomSection({ room }: { room: HotelBookingRow['room_type'] }) {
  const name = room?.name?.trim() ?? '';
  const images = httpsImages(room?.image_urls ?? null);
  if (name === '' && images.length === 0) return null;
  return (
    <View>
      <SectionHeader label="Your room" />
      <View style={{ gap: space.s3 }}>
        {images.length === 0 ? null : (
          <RoomPhotos images={images} room={name === '' ? 'Your room' : name} />
        )}
        {name === '' ? null : <FactRow icon={BedDouble} title={name} />}
      </View>
    </View>
  );
}

const MONEY_MARK: Record<ReturnType<typeof paymentWord>, { icon: LucideIcon; tone: StatusTone }> = {
  Paid: { icon: CircleCheck, tone: 'success' },
  Refunded: { icon: Undo2, tone: 'neutral' },
  'Partly refunded': { icon: Undo2, tone: 'neutral' },
  'Not paid': { icon: Clock, tone: 'warning' },
};

type PaidProps = {
  kind: BookingKind;
  row: Parameters<typeof paymentLine>[1] & { created_at: string | null };
  /** What it was for (an event's packages). */
  bought?: string | null;
};

/** "What you paid": the total, when it was booked, and where the money stands (icon and word). */
export function PaidSection({ kind, row, bought = null }: PaidProps) {
  const { fontScale } = useWindowDimensions();
  const word = paymentWord(kind, row.payment_status);
  const line = paymentLine(kind, row);
  const mark = MONEY_MARK[word];
  const total = row.total_amount;
  const at = row.created_at === null ? NaN : Date.parse(row.created_at);
  const booked = Number.isFinite(at) ? `Booked on ${shortDate(lagosToday(at))}` : null;
  const sub = [bought, booked].filter((s) => s !== null).join(' · ');
  // An amount is never squeezed: "₦250,000 refunded" and large text go under it.
  const long = line.length > 'Refunded'.length || fontScale > LARGE_TEXT;
  const state =
    total === null ? null : (
      <Inline gap="s3" style={{ flexShrink: 1 }}>
        <Icon as={mark.icon} size="md" color={color.status[mark.tone].solid} />
        <Text variant="bodyStrong" style={{ flexShrink: 1, color: color.status[mark.tone].solid }}>
          {line}
        </Text>
      </Inline>
    );
  return (
    <View>
      <SectionHeader label={word === 'Not paid' ? 'Payment' : 'What you paid'} />
      <FactRow
        icon={CreditCard}
        title={total === null ? line : formatNaira(total)}
        sub={sub === '' ? null : sub}
        spoken={['Payment', total === null ? null : formatNaira(total), line, sub]
          .filter((s) => s !== null && s !== '')
          .join(', ')}
        {...(state === null ? {} : long ? { below: state } : { right: state })}
      />
    </View>
  );
}
