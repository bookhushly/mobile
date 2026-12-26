import { ExternalLink } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { CardPrice } from '@/features/customer/domain/listingCard';
import { FooterNotice } from '@/features/customer/ui/FooterNotice';
import { PriceTag } from '@/features/customer/ui/PriceTag';
import { useStacked } from '@/features/customer/ui/useStacked';
import { space } from '@/shared/theme';
import { Button, Text } from '@/shared/ui';

type Props = {
  price: CardPrice;
  /** Events: "Tickets from", over the price. */
  priceLabel?: string | null;
  label: string;
  /** Why the button is off ("Sold out"); it then reads the reason (D12). */
  blocked: string | null;
  onBook: () => void;
  /** The button leaves the app (4b hand-off): it carries the external-link icon. */
  external?: boolean;
  /** Floats above the row (Undo, the sign-in note); never part of it. */
  notice?: ReactNode;
  /** A sold-out event's waitlist: takes the button's place, under the summary. */
  waitlist?: ReactNode;
};

export const WEB_NOTE = 'You may need to sign in on the website.';

// Spec §3, D11, final UX review U1: one row, the price summary on the left and the action on the
// right (the button takes the row only when there is no summary). A hand-off label never promises
// booking in the app (P2: in-app checkout drops the link icon). No urgency copy.
export function ListingFooter({
  price,
  priceLabel = null,
  label,
  blocked,
  onBook,
  external = true,
  notice,
  waitlist,
}: Props) {
  const summary = price !== null;
  // "Book on bookhushly.com" is too long to share the row: squeezed, it wraps to two lines and cuts
  // the price short. The hand-off stacks instead (Booking.com's footer): the summary on one line,
  // the button across the full width under it. In-app labels are short and keep the row.
  const hasWaitlist = waitlist !== undefined && waitlist !== null;
  // The waitlist always stacks: it is several lines, never a button beside the price.
  // Large text or a narrow phone: the price gets the whole width, or it is cut short.
  const narrow = useStacked();
  const stacked = hasWaitlist || ((external || narrow) && summary);
  return (
    <View>
      {notice !== undefined && notice !== null ? <FooterNotice>{notice}</FooterNotice> : null}
      <View
        style={
          stacked
            ? { gap: space.s3 }
            : { flexDirection: 'row', alignItems: 'center', gap: space.s5 }
        }
        testID="listing-footer"
      >
        {summary ? (
          // The label in a small line on top, the price large under it, the button beside (owner,
          // 2026-12-26, event page F: the date is on the page). A hand-off keeps them on one line
          // above a full-width button.
          <View
            style={
              stacked
                ? { flexDirection: 'row', alignItems: 'baseline', gap: space.s3, flexWrap: 'wrap' }
                : { flex: 1 }
            }
            testID="footer-summary"
          >
            {priceLabel !== null ? (
              <Text variant="bodySm" tone="textSecondary">
                {priceLabel}
              </Text>
            ) : null}
            <PriceTag price={price} lead={!stacked} testID="footer-price" />
          </View>
        ) : null}
        {hasWaitlist ? (
          waitlist
        ) : (
          <View style={summary && !stacked ? { flexShrink: 0, maxWidth: '60%' } : null}>
            <Button
              label={blocked ?? label}
              icon={blocked === null && external ? ExternalLink : undefined}
              disabled={blocked !== null}
              onPress={onBook}
              testID="listing-book"
            />
          </View>
        )}
      </View>
    </View>
  );
}
