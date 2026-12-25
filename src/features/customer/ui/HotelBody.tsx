import { Clock } from 'lucide-react-native';
import { View } from 'react-native';

import type { HotelListing } from '@/features/customer/api/listingDetailDb';
import { roomTypeFrom } from '@/features/customer/domain/discover';
import { defaultBeds } from '@/features/customer/domain/listingDetail';
import { clockLabel } from '@/features/customer/domain/myBookings';
import { policyText } from '@/features/customer/domain/plainText';
import { refundPolicyText } from '@/features/customer/domain/refundPolicy';
import { AmenityList } from '@/features/customer/ui/AmenityList';
import { DetailSection } from '@/features/customer/ui/DetailSection';
import { IconRow } from '@/features/customer/ui/IconRow';
import { ReadMoreText } from '@/features/customer/ui/ReadMoreText';
import { RoomTypeCard, roomFacts } from '@/features/customer/ui/RoomTypeCard';
import { space } from '@/shared/theme';

type Props = {
  listing: HotelListing;
  onShowAmenities: () => void;
  /** Where the Rooms section starts in the scroll content (the footer's "See rooms"). */
  onRoomsAt?: (y: number) => void;
  /** With stays checkout on (P2): a room type's Select. Absent → the rooms are display only. */
  onSelectRoom?: (roomTypeId: string) => void;
};

const at = (word: string, t: string | null) => {
  const c = clockLabel(t);
  return c === null ? '' : `${word} ${c}`;
};

// Spec §3 hotel: amenities (the facts — breakfast, power, transfer — are chips in the overview), room types, times, policies.
export function HotelBody({ listing, onShowAmenities, onRoomsAt, onSelectRoom }: Props) {
  const { hotel: h, roomTypes, rates } = listing;
  // "Lowest price" marks the room at the lowest *bookable* price, the same figure as the footer's
  // "From" and the cards (min_room_price), and only when no cheaper room type is shown: a cheaper
  // type the hotel can't sell would make the tag look wrong, and customers can't see which types
  // have rooms left (hotel_rooms is staff-only). No bookable room (null or 0) → no tag.
  const bookable = h.min_room_price !== null && h.min_room_price > 0 ? h.min_room_price : null;
  const shown = roomTypes
    .map((t) => roomTypeFrom(t, rates))
    .filter((p): p is number => p !== null && p > 0);
  const lowest = bookable !== null && shown.every((p) => p >= bookable) ? bookable : null;
  const checkIn = at('from', h.check_in_time);
  const checkOut = at('by', h.check_out_time);
  const policies = [policyText(h.policies), policyText(h.checkout_policy)]
    .filter((s): s is string => s !== null)
    .join('\n\n');
  const cancellation = refundPolicyText(h.refund_policy, 'hotel');
  return (
    <>
      {h.amenities.length > 0 ? (
        <DetailSection label="Amenities">
          <AmenityList amenities={h.amenities} onShowAll={onShowAmenities} testID="amenities" />
        </DetailSection>
      ) : null}
      {roomTypes.length > 0 ? (
        <View
          onLayout={(e) => {
            onRoomsAt?.(e.nativeEvent.layout.y);
          }}
        >
          <DetailSection label="Rooms" testID="rooms">
            <View style={{ gap: space.s3 }}>
              {roomTypes.map((t) => {
                const from = roomTypeFrom(t, rates);
                return (
                  <RoomTypeCard
                    key={t.id}
                    onSelect={
                      onSelectRoom === undefined
                        ? undefined
                        : () => {
                            onSelectRoom(t.id);
                          }
                    }
                    room={{
                      id: t.id,
                      name: t.name?.trim() || 'Room',
                      facts: roomFacts(t.max_occupancy, defaultBeds(t.id, rates), t.size_sqm),
                      from,
                      image: t.image_urls?.[0] ?? null,
                      lowest: from !== null && from === lowest && roomTypes.length > 1,
                    }}
                  />
                );
              })}
            </View>
          </DetailSection>
        </View>
      ) : null}
      {checkIn !== '' || checkOut !== '' ? (
        <IconRow
          icon={Clock}
          title={checkIn !== '' ? `Check-in ${checkIn}` : `Check-out ${checkOut}`}
          subtitle={checkIn !== '' && checkOut !== '' ? `Check-out ${checkOut}` : null}
          testID="hotel-times"
        />
      ) : null}
      {cancellation !== null ? (
        <DetailSection label="Cancellation">
          <ReadMoreText text={cancellation} />
        </DetailSection>
      ) : null}
      {policies !== '' ? (
        <DetailSection label="Policies">
          <ReadMoreText text={policies} />
        </DetailSection>
      ) : null}
    </>
  );
}
